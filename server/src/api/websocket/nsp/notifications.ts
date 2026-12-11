import { inject } from '../../../container.js';
import { onClientEvent } from '../client-events.js';

import type { Namespace, Server, Socket } from 'socket.io';
import type { SocketNsp } from '../types.js';

export class NotificationsNamespace {
  public nsp: Namespace;
  public nspName: SocketNsp = '/notifications';

  constructor(io: Server) {
    this.nsp = io.of(this.nspName);
    this.nsp.on('connection', (socket: Socket) => {
      const userId = socket.data?.userId as string | undefined;
      if (!userId) return;
      socket.join(`user:${userId}`);

      const webPush = inject('proxy').notificationManager.webPush;
      onClientEvent(socket, 'webPush:foreground', (deviceId: unknown) => {
        webPush.setForeground(socket.id, userId, typeof deviceId === 'string' ? deviceId : null);
      });
      socket.on('disconnect', () => webPush.setForeground(socket.id, userId, null));
    });
  }
}
