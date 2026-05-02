/**
 * WebSocket protocol types for agent communication
 */

import type { AgentHeartbeat, MetricValue, IncidentAlert } from './metrics';

// Client -> Server messages
export type ClientMessage =
  | { type: 'auth'; token: string }
  | { type: 'heartbeat'; payload: AgentHeartbeat }
  | { type: 'subscribe'; topic: string }
  | { type: 'unsubscribe'; topic: string }
  | { type: 'ping' };

// Server -> Client messages
export type ServerMessage =
  | { type: 'auth_success'; tenantId: string }
  | { type: 'auth_error'; reason: string }
  | { type: 'heartbeat_ack'; serviceId: string; timestamp: Date }
  | { type: 'metric'; payload: MetricValue; serviceId: string }
  | { type: 'incident'; payload: IncidentAlert }
  | { type: 'pong' }
  | { type: 'error'; message: string };

// WebSocket events
export interface WebSocketEvent {
  type: string;
  data: unknown;
  timestamp: Date;
}

// Connection state
export interface ConnectionState {
  isConnected: boolean;
  isAuthenticating: boolean;
  isAuthenticated: boolean;
  subscribedTopics: string[];
  lastHeartbeat?: Date;
  error?: string;
}
