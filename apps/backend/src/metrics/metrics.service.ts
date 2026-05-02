import { Injectable, Logger } from '@nestjs/common';
import type { MetricValue } from '@flux-ops/shared';

export interface StoredMetric {
  id: string;
  tenantId: string;
  serviceId: string;
  metricType: string;
  value: number;
  unit: string;
  timestamp: Date;
  tags?: Record<string, string>;
}

@Injectable()
export class MetricsService {
  private readonly logger = new Logger(MetricsService.name);
  private metrics: StoredMetric[] = [];

  async store(metric: MetricValue, tenantId: string): Promise<StoredMetric> {
    const stored: StoredMetric = {
      id: this.generateId(),
      tenantId,
      serviceId: metric.serviceId,
      metricType: metric.metricType,
      value: metric.value,
      unit: metric.unit,
      timestamp: metric.timestamp,
      tags: metric.tags,
    };

    // In-memory storage for now (will be replaced with PostgreSQL)
    this.metrics.push(stored);

    // Keep only last 1000 metrics in memory for dev
    if (this.metrics.length > 1000) {
      this.metrics = this.metrics.slice(-1000);
    }

    this.logger.debug(`Stored metric: ${stored.metricType} for ${stored.serviceId}`);
    return stored;
  }

  async getByServiceId(serviceId: string, limit = 100): Promise<StoredMetric[]> {
    return this.metrics
      .filter((m) => m.serviceId === serviceId)
      .slice(-limit);
  }

  async getByTenant(tenantId: string, limit = 100): Promise<StoredMetric[]> {
    return this.metrics
      .filter((m) => m.tenantId === tenantId)
      .slice(-limit);
  }

  async getLatestByService(
    serviceId: string,
    metricType: string,
  ): Promise<StoredMetric | null> {
    const metrics = this.metrics.filter(
      (m) => m.serviceId === serviceId && m.metricType === metricType,
    );
    return metrics.length > 0 ? metrics[metrics.length - 1] : null;
  }

  private generateId(): string {
    return `${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
  }
}
