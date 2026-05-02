import { Injectable, Logger } from '@nestjs/common';
import { AnomalyService } from '../anomaly/anomaly.service';
import { WebSocket, WebSocketServer } from 'ws';
import { ConnectionManager } from './connection.manager';
import {
  WS_HEARTBEAT_INTERVAL_MS,
  WS_HEARTBEAT_TIMEOUT_MS,
  AgentHeartbeat,
} from '@flux-ops/shared';

@Injectable()
export class FluxWsAdapter {
  private readonly logger = new Logger(FluxWsAdapter.name);
  private wsServer: WebSocketServer;

  constructor(
    private readonly connectionManager: ConnectionManager,
    private readonly anomalyService: AnomalyService,
  ) {}

  create(port: number): WebSocketServer {
    this.wsServer = new WebSocketServer({
      port,
      verifyClient: (info, done) => {
        // Allow all connections initially; auth happens via message
        done(true);
      },
    });

    this.wsServer.on('connection', (ws: WebSocket, req) => {
      const connectionId = this.generateConnectionId(req);
      this.handleConnection(ws, connectionId);
    });

    this.wsServer.on('error', (error) => {
      this.logger.error(`WebSocket server error: ${error.message}`);
    });

    this.logger.log(`WebSocket server started on port ${port}`);
    return this.wsServer;
  }

  private generateConnectionId(req: { url?: string; headers: Record<string, string | string[] | undefined> }): string {
    const ip = (req.headers['x-forwarded-for'] as string) || 'unknown';
    const random = Math.random().toString(36).substring(2, 8);
    return `${ip}-${random}`;
  }

  private handleConnection(ws: WebSocket, connectionId: string): void {
    this.connectionManager.add(connectionId, ws);
    this.logger.debug(`New WebSocket connection: ${connectionId}`);

    // Start heartbeat monitoring
    this.startHeartbeatCheck(connectionId, ws);
  }

  handleMessage(ws: WebSocket, data: Buffer): void {
    try {
      const message = JSON.parse(data.toString());
      const conn = Array.from(
        this.connectionManager['connections'].entries(),
      ).find(([, c]) => c.ws === ws);

      if (!conn) return;
      const connectionId = conn[0];

      this.logger.debug(`Received message: ${message.type} from ${connectionId}`);

      // Route message to appropriate handler
      switch (message.type) {
        case 'auth':
          this.handleAuth(connectionId, message.token);
          break;
        case 'heartbeat':
          this.handleHeartbeat(connectionId, message.payload as AgentHeartbeat);
          break;
        case 'subscribe':
          this.connectionManager.subscribe(connectionId, message.topic);
          break;
        case 'unsubscribe':
          this.connectionManager.unsubscribe(connectionId, message.topic);
          break;
        case 'ping':
          ws.send(JSON.stringify({ type: 'pong' }));
          break;
        default:
          ws.send(
            JSON.stringify({ type: 'error', message: 'Unknown message type' }),
          );
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unknown error';
      this.logger.warn(`Invalid message format: ${msg}`);
      ws.send(
        JSON.stringify({ type: 'error', message: 'Invalid message format' }),
      );
    }
  }

  private handleAuth(connectionId: string, token: string): void {
    // TODO: Implement JWT validation
    // For now, accept all tokens in dev mode
    const mockTenantId = 'dev-tenant';
    const mockServiceId = `service-${Math.random().toString(36).substring(2, 8)}`;

    this.connectionManager.markAuthenticated(
      connectionId,
      mockServiceId,
      mockTenantId,
    );

    const conn = this.connectionManager.get(connectionId);
    if (conn) {
      conn.ws.send(
        JSON.stringify({
          type: 'auth_success',
          tenantId: mockTenantId,
          serviceId: mockServiceId,
        }),
      );
    }
  }

  private handleHeartbeat(connectionId: string, payload: AgentHeartbeat): void {
    this.connectionManager.recordHeartbeat(connectionId, payload);

    const conn = this.connectionManager.get(connectionId);
    if (conn) {
      conn.ws.send(
        JSON.stringify({
          type: 'heartbeat_ack',
          serviceId: payload.serviceId,
          timestamp: new Date(),
        }),
      );

      // Broadcast metrics + run anomaly detection
      payload.metrics.forEach((metric: { serviceId: string; metricType: string; value: number; unit: string; timestamp: Date; tags?: Record<string, string> }) => {
        this.anomalyService.analyze(metric.serviceId, metric.metricType, metric.value, conn.tenantId);
        this.connectionManager.broadcastToTenant(conn.tenantId, {
          type: 'metric',
          payload: metric,
          serviceId: payload.serviceId,
        });
      });
    }
  }

  private startHeartbeatCheck(connectionId: string, ws: WebSocket): void {
    const checkInterval = setInterval(() => {
      const conn = this.connectionManager.get(connectionId);
      if (!conn) {
        clearInterval(checkInterval);
        return;
      }

      const timeSinceLastHeartbeat =
        Date.now() - conn.lastHeartbeat.getTime();

      if (timeSinceLastHeartbeat > WS_HEARTBEAT_TIMEOUT_MS) {
        this.logger.warn(
          `Heartbeat timeout for ${connectionId}, closing connection`,
        );
        ws.terminate();
        this.connectionManager.remove(connectionId);
        clearInterval(checkInterval);
      } else {
        // Send ping
        ws.send(JSON.stringify({ type: 'ping' }));
      }
    }, WS_HEARTBEAT_INTERVAL_MS);

    // Clean up interval on close
    ws.on('close', () => clearInterval(checkInterval));
  }
}
