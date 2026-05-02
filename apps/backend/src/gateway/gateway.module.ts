import { Module, Global } from '@nestjs/common';
import { FluxWsAdapter } from './gateway.adapter';
import { ConnectionManager } from './connection.manager';
import { AnomalyService } from '../anomaly/anomaly.service';

@Global()
@Module({
  providers: [FluxWsAdapter, ConnectionManager, AnomalyService],
  exports: [FluxWsAdapter, ConnectionManager, AnomalyService],
})
export class GatewayModule {}
