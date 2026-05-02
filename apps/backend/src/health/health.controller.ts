import { Controller, Get } from '@nestjs/common';
import { ConnectionManager } from '../gateway/connection.manager';

@Controller('health')
export class HealthController {
  constructor(private readonly connectionManager: ConnectionManager) {}

  @Get()
  check() {
    return {
      status: 'ok',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
    };
  }

  @Get('metrics')
  metrics() {
    const stats = this.connectionManager.getStats();
    return {
      status: 'ok',
      websocket: stats,
      timestamp: new Date().toISOString(),
    };
  }

  @Get('ready')
  ready() {
    // TODO: Add database connectivity check
    return { status: 'ready' };
  }
}
