import { Injectable, Logger } from '@nestjs/common';
import { WebSocket } from 'ws';
import { AgentHeartbeat } from '@flux-ops/shared';

export interface ConnectionInfo {
  ws: WebSocket;
  serviceId: string;
  tenantId: string;
  isAuthenticated: boolean;
  lastHeartbeat: Date;
  subscribedTopics: Set<string>;
}

@Injectable()
export class ConnectionManager {
  private readonly logger = new Logger(ConnectionManager.name);
  private connections: Map<string, ConnectionInfo> = new Map();
  private topicSubscribers: Map<string, Set<string>> = new Map();

  add(connectionId: string, ws: WebSocket): void {
    this.connections.set(connectionId, {
      ws,
      serviceId: '',
      tenantId: '',
      isAuthenticated: false,
      lastHeartbeat: new Date(),
      subscribedTopics: new Set(),
    });
    this.logger.debug(`Connection added: ${connectionId}`);
  }

  update(connectionId: string, updates: Partial<ConnectionInfo>): void {
    const conn = this.connections.get(connectionId);
    if (conn) {
      Object.assign(conn, updates);
    }
  }

  markAuthenticated(connectionId: string, serviceId: string, tenantId: string): void {
    this.update(connectionId, {
      isAuthenticated: true,
      serviceId,
      tenantId,
      lastHeartbeat: new Date(),
    });
    this.logger.log(`Service authenticated: ${serviceId} (tenant: ${tenantId})`);
  }

  recordHeartbeat(connectionId: string, heartbeat: AgentHeartbeat): void {
    this.update(connectionId, { lastHeartbeat: new Date() });
  }

  remove(connectionId: string): void {
    const conn = this.connections.get(connectionId);
    if (conn) {
      // Unsubscribe from all topics
      conn.subscribedTopics.forEach((topic) => {
        const subscribers = this.topicSubscribers.get(topic);
        subscribers?.delete(connectionId);
      });
      this.connections.delete(connectionId);
      this.logger.debug(`Connection removed: ${connectionId}`);
    }
  }

  get(connectionId: string): ConnectionInfo | undefined {
    return this.connections.get(connectionId);
  }

  getByServiceId(serviceId: string): ConnectionInfo | undefined {
    for (const conn of this.connections.values()) {
      if (conn.serviceId === serviceId) {
        return conn;
      }
    }
    return undefined;
  }

  subscribe(connectionId: string, topic: string): void {
    const conn = this.connections.get(connectionId);
    if (conn) {
      conn.subscribedTopics.add(topic);
      if (!this.topicSubscribers.has(topic)) {
        this.topicSubscribers.set(topic, new Set());
      }
      this.topicSubscribers.get(topic)!.add(connectionId);
    }
  }

  unsubscribe(connectionId: string, topic: string): void {
    const conn = this.connections.get(connectionId);
    conn?.subscribedTopics.delete(topic);
    this.topicSubscribers.get(topic)?.delete(connectionId);
  }

  broadcastToTopic(topic: string, data: unknown, excludeId?: string): void {
    const subscribers = this.topicSubscribers.get(topic) || new Set();
    const message = JSON.stringify(data);

    subscribers.forEach((connectionId) => {
      if (excludeId && connectionId === excludeId) return;
      const conn = this.connections.get(connectionId);
      if (conn?.ws.readyState === WebSocket.OPEN) {
        conn.ws.send(message);
      }
    });
  }

  broadcastToTenant(tenantId: string, data: unknown): void {
    const message = JSON.stringify(data);
    this.connections.forEach((conn) => {
      if (conn.tenantId === tenantId && conn.ws.readyState === WebSocket.OPEN) {
        conn.ws.send(message);
      }
    });
  }

  broadcastAll(data: unknown): void {
    const message = JSON.stringify(data);
    this.connections.forEach((conn) => {
      if (conn.ws.readyState === WebSocket.OPEN) {
        conn.ws.send(message);
      }
    });
  }

  getStats() {
    return {
      totalConnections: this.connections.size,
      authenticatedConnections: Array.from(this.connections.values()).filter(
        (c) => c.isAuthenticated,
      ).length,
      activeTopics: this.topicSubscribers.size,
    };
  }
}
