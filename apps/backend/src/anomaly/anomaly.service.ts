import { Injectable, Logger } from "@nestjs/common";
import { ConnectionManager } from "../gateway/connection.manager";

@Injectable()
export class AnomalyService {
  private readonly logger = new Logger(AnomalyService.name);
  private history: Map<string, number[]> = new Map();

  constructor(private readonly connectionManager: ConnectionManager) {}

  analyze(serviceId: string, metricType: string, value: number, tenantId: string): void {
    const key = `${serviceId}:${metricType}`;
    const prev = this.history.get(key) ?? [];
    const updated = [...prev, value].slice(-20);
    this.history.set(key, updated);

    if (updated.length < 5) return;

    const mean = updated.reduce((a, b) => a + b, 0) / updated.length;
    const std = Math.sqrt(updated.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / updated.length);
    const z = std === 0 ? 0 : Math.abs(value - mean) / std;

    if (z < 2.5) return;

    const severity = z > 4 ? "critical" : z > 3 ? "high" : "medium";
    this.logger.warn(`Anomaly: ${key} = ${value.toFixed(1)} (z=${z.toFixed(2)}, ${severity})`);

    const actions: Record<string, string[]> = {
      cpu_percent: ["Profile processes", "Scale horizontally", "Check for runaway threads"],
      memory_percent: ["Analyze heap", "Check for leaks", "Increase memory limits"],
      request_latency_ms: ["Check downstream", "Review slow queries", "Enable APM"],
      error_count: ["Check logs", "Review deployments", "Enable circuit breaker"],
    };

    this.connectionManager.broadcastToTenant(tenantId, {
      type: "incident",
      payload: {
        id: `anm-${Date.now()}`,
        serviceId,
        serviceName: serviceId,
        severity,
        title: `Anomaly: ${metricType} spike on ${serviceId}`,
        description: `Value ${value.toFixed(2)} is ${z.toFixed(1)}σ from mean (${mean.toFixed(2)}). Possible degradation.`,
        triggeredAt: new Date(),
        suggestedActions: actions[metricType] ?? ["Check service logs"],
      },
    });
  }
}
