import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  MessageBody,
  ConnectedSocket,
  OnGatewayConnection,
  OnGatewayDisconnect,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { AuthService } from '../auth/auth.service';

export type PlayerPresence = {
  id: string;
  name: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
};

@WebSocketGateway({
  cors: { origin: '*' },
  namespace: '/game',
})
export class GameGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server!: Server;

  private players = new Map<string, PlayerPresence>();

  constructor(private readonly auth: AuthService) {}

  handleConnection(client: Socket): void {
    const token =
      (client.handshake.auth?.token as string | undefined) ??
      (client.handshake.query?.token as string | undefined);
    const queryName =
      (client.handshake.auth?.name as string | undefined) ??
      (client.handshake.query?.name as string | undefined);

    const user = this.auth.validateToken(token);
    const name =
      user?.displayName ||
      sanitizeName(queryName) ||
      `Player_${client.id.slice(0, 4)}`;

    const presence: PlayerPresence = {
      id: client.id,
      name,
      x: 0,
      y: 0,
      z: 0,
      yaw: 0,
    };
    this.players.set(client.id, presence);
    client.data.name = name;
    client.data.userId = user?.id ?? null;

    client.emit('world:snapshot', {
      selfId: client.id,
      selfName: name,
      players: [...this.players.values()].filter((p) => p.id !== client.id),
    });
    client.broadcast.emit('player:join', presence);
  }

  handleDisconnect(client: Socket): void {
    if (!this.players.has(client.id)) return;
    this.players.delete(client.id);
    this.server.emit('player:leave', { id: client.id });
  }

  @SubscribeMessage('player:move')
  onMove(
    @MessageBody()
    data: { x?: number; y?: number; z?: number; yaw?: number },
    @ConnectedSocket() client: Socket,
  ) {
    const p = this.players.get(client.id);
    if (!p) return;
    if (typeof data.x === 'number') p.x = data.x;
    if (typeof data.y === 'number') p.y = data.y;
    if (typeof data.z === 'number') p.z = data.z;
    if (typeof data.yaw === 'number') p.yaw = data.yaw;
    client.broadcast.emit('player:move', {
      id: client.id,
      name: p.name,
      x: p.x,
      y: p.y,
      z: p.z,
      yaw: p.yaw,
    });
  }

  @SubscribeMessage('chat:message')
  onChat(
    @MessageBody() data: { text?: string },
    @ConnectedSocket() client: Socket,
  ) {
    const text = sanitizeChat(data?.text);
    if (!text) return;
    const p = this.players.get(client.id);
    this.server.emit('chat:message', {
      id: client.id,
      name: p?.name ?? client.data.name ?? '???',
      text,
      at: Date.now(),
    });
  }
}

function sanitizeName(name: string | undefined): string {
  return (name ?? '').trim().slice(0, 20).replace(/[<>]/g, '');
}

function sanitizeChat(text: string | undefined): string {
  return (text ?? '').trim().slice(0, 140).replace(/[<>]/g, '');
}
