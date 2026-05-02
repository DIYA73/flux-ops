/**
 * Core metric types for flux-ops observability platform
 */

export interface MetricValue {
  serviceId: string;
  metricType: MetricType;
  value: number;
  unit: string;
  timestamp: Date;
  tags?: Record<string, string>;
}

export type MetricType =
  | 'cpu_percent'
  | 'memory_percent'
  | 'memory_bytes'
  | 'disk_percent'
  | 'disk_bytes'
  | 'request_count'
  | 'request_latency_ms'
  | 'error_count'
  | 'active_connections'
  | 'queue_size'
  | 'custom';

export interface AgentHeartbeat {
  serviceId: string;
  serviceName: string;
  status: 'healthy' | 'degraded' | 'unhealthy';
  metrics: MetricValue[];
  timestamp: Date;
  version?: string;
}

export interface ServiceHealth {
  serviceId: string;
  serviceName: string;
  status: 'healthy' | 'degraded' | 'unhealthy';
  lastHeartbeat: Date;
  uptime: number;
  metrics: {
    cpu: number;
    memory: number;
    requests?: number;
    errors?: number;
  };
}

export interface IncidentAlert {
  id: string;
  serviceId: string;
  serviceName: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  title: string;
  description: string;
  triggeredAt: Date;
  resolvedAt?: Date;
  rootCause?: string;
  suggestedActions?: string[];
}
