import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { Logger } from '@nestjs/common';
import { FluxWsAdapter } from './gateway/gateway.adapter';
import { ConnectionManager } from './gateway/connection.manager';
import { WebSocket } from 'ws';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // Enable CORS for frontend
  app.enableCors({
    origin: process.env.FRONTEND_URL || 'http://localhost:5173',
    credentials: true,
  });

  // Global prefix for REST endpoints
  app.setGlobalPrefix('api');

  // Get WebSocket adapter and create server
  const wsAdapter = app.get(FluxWsAdapter);
  const connectionManager = app.get(ConnectionManager);
  const wsPort = parseInt(process.env.WS_PORT || '3001', 10);

  wsAdapter.create(wsPort);

  // Attach message handler to the WebSocket server
  const wsServer = wsAdapter['wsServer'];
  wsServer.on('connection', (ws: WebSocket) => {
    ws.on('message', (data: Buffer) => {
      wsAdapter.handleMessage(ws, data);
    });
  });

  const httpPort = parseInt(process.env.PORT || '3000', 10);
  await app.listen(httpPort);

  Logger.log(
    `🚀 Flux-Ops backend running on http://localhost:${httpPort}`,
    'Bootstrap',
  );
  Logger.log(
    `📡 WebSocket gateway available at ws://localhost:${wsPort}/ws`,
    'Bootstrap',
  );
}

bootstrap();
