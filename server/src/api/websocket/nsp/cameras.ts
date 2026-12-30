import * as zod from 'zod';

import { addsCamera } from '../../../access/visible.js';
import { inject } from '../../../container.js';
import { NamespaceManager } from '../../../rpc/namespaces.js';
import { createCameraSchema } from '../../schemas/cameras.schema.js';
import { UsersService } from '../../services/users.service.js';
import { newCameraRefusal } from '../../utils/new-camera.js';
import { recordOfSocket, socketAccess } from '../audience.js';
import { onClientEvent } from '../client-events.js';

import type { Namespace, Server, Socket } from 'socket.io';
import type { Access } from '../../../access/access.js';
import type { ProxyServer } from '../../../rpc/index.js';
import type { DeviceListItem, DiscoveryManagerProxyEvents, DiscoveryManagerProxyGenericEvent } from '../../../rpc/interfaces/discovery.js';
import type { LoggerService } from '../../../services/logger/index.js';
import type { DBCamera, DBHiddenDevice } from '../../database/types.js';
import type { JwtTokenDecoded } from '../../types/index.js';
import type { SocketNsp } from '../types.js';

interface CamerasSocket extends Socket {
  camerasSubscribed?: boolean;
  shownCameras?: Set<string>;
  prepared?: { cameraId: string; urls: Set<string> };
}

export class CamerasNamespace {
  public nsp: Namespace;
  public nspName: SocketNsp = '/cameras';

  private logger: LoggerService;
  private proxyServer: ProxyServer;
  private usersService: UsersService;
  private closeSubscription?: () => void;

  constructor(io: Server) {
    this.logger = inject('logger');
    this.proxyServer = inject('proxy');
    this.usersService = new UsersService();

    this.nsp = io.of(this.nspName);
    this.nsp.on('connection', this.onConnection.bind(this));

    this.subscribeToDiscoveryEvents();
  }

  public destroy(): void {
    this.closeSubscription?.();
  }

  private onConnection(socket: Socket): void {
    onClientEvent(socket, 'cameras:subscribe', (_payload: unknown, callback?: (data: { success: boolean; devices?: DeviceListItem[] }) => void) =>
      this.handleSubscribe(socket, callback),
    );

    onClientEvent(socket, 'cameras:unsubscribe', (_payload: unknown, callback?: (data: { success: boolean }) => void) => this.handleUnsubscribe(socket, callback));

    onClientEvent(socket, 'cameras:rescan', (_payload: unknown, callback?: (data: { success: boolean; error?: string }) => void) => this.handleRescan(socket, callback));

    onClientEvent(
      socket,
      'cameras:get-schema',
      (payload: { discoveredId: string }, callback?: (data: { success: boolean; schema?: unknown[]; error?: string }) => void) =>
        this.handleGetSchema(socket, payload, callback),
    );

    onClientEvent(
      socket,
      'cameras:connect',
      (
        payload: { discoveredId: string; credentials: Record<string, unknown> },
        callback?: (data: { success: boolean; cameraId?: string; cameraName?: string; error?: string }) => void,
      ) => this.handleConnect(socket, payload, callback),
    );

    onClientEvent(
      socket,
      'cameras:prepare',
      (payload: { discoveredId: string; credentials: Record<string, unknown> }, callback?: (data: { success: boolean; draft?: DBCamera; error?: string }) => void) =>
        this.handlePrepare(socket, payload, callback),
    );

    onClientEvent(
      socket,
      'cameras:confirm',
      (payload: { draft: DBCamera; discoveredId?: string }, callback?: (data: { success: boolean; cameraId?: string; cameraName?: string; error?: string }) => void) =>
        this.handleConfirm(socket, payload, callback),
    );

    onClientEvent(
      socket,
      'cameras:hide-device',
      (payload: { device: DBHiddenDevice }, callback?: (data: { success: boolean; hiddenDevices?: DBHiddenDevice[]; error?: string }) => void) =>
        this.handleHideDevice(socket, payload, callback),
    );

    onClientEvent(
      socket,
      'cameras:unhide-device',
      (payload: { deviceId: string }, callback?: (data: { success: boolean; hiddenDevices?: DBHiddenDevice[]; error?: string }) => void) =>
        this.handleUnhideDevice(socket, payload, callback),
    );

    socket.on('disconnect', () => {
      if ((socket as CamerasSocket).camerasSubscribed) {
        this.proxyServer.discoveryManager.unsubscribe();
      }
    });
  }

  private async subscribeToDiscoveryEvents(): Promise<void> {
    const namespaces = NamespaceManager.discoveryManagerNamespaces();

    this.closeSubscription = await this.proxyServer.proxy.subscribe<DiscoveryManagerProxyGenericEvent<keyof DiscoveryManagerProxyEvents>>(
      namespaces.discoveryManagerSubject,
      (event) => {
        this.broadcastEvent(event.type, event.data);
      },
    );
  }

  private broadcastEvent<K extends keyof DiscoveryManagerProxyEvents>(eventType: K, data: DiscoveryManagerProxyEvents[K]): void {
    for (const socket of this.nsp.sockets.values()) {
      const isSubscribed = (socket as CamerasSocket).camerasSubscribed;
      if (eventType === 'cameras:discovered' && !isSubscribed) continue;

      const shown = visibleEvent(eventType, data, socketAccess(socket), (socket as CamerasSocket).shownCameras);
      if (!shown) continue;
      if (eventType === 'cameras:discovered') rememberShown(socket, (shown as DiscoveryManagerProxyEvents['cameras:discovered']).devices);
      socket.emit(eventType, shown);
    }
  }

  private handleSubscribe(
    socket: Socket,
    callback?: (data: { success: boolean; devices?: DeviceListItem[]; isScanning?: boolean; hiddenDevices?: DBHiddenDevice[] }) => void,
  ): void {
    const socketWithSub = socket as CamerasSocket;
    const alreadySubscribed = socketWithSub.camerasSubscribed === true;
    socketWithSub.camerasSubscribed = true;

    const decodedToken = socket.decodedToken as JwtTokenDecoded | undefined;
    const hiddenDevices = decodedToken ? this.usersService.getHiddenDevices(decodedToken.username) : [];

    const listed = alreadySubscribed ? this.proxyServer.discoveryManager.list() : this.proxyServer.discoveryManager.subscribe();
    const devices = visibleDevices(listed, socketAccess(socket));
    rememberShown(socket, devices);
    const isScanning = this.proxyServer.discoveryManager.isScanningNow();
    callback?.({ success: true, devices, isScanning, hiddenDevices });
  }

  private handleUnsubscribe(socket: Socket, callback?: (data: { success: boolean }) => void): void {
    const socketWithSub = socket as CamerasSocket;

    if (socketWithSub.camerasSubscribed) {
      socketWithSub.camerasSubscribed = false;
      this.proxyServer.discoveryManager.unsubscribe();
    }

    callback?.({ success: true });
  }

  private assertAdds(socket: Socket): void {
    if (!socketAccess(socket).canSomewhere('cameras:write')) throw new Error('Forbidden');
  }

  private async handleRescan(_socket: Socket, callback?: (data: { success: boolean; error?: string }) => void): Promise<void> {
    try {
      await this.proxyServer.discoveryManager.forceRescan();
      callback?.({ success: true });
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      callback?.({ success: false, error: errorMessage });
    }
  }

  private async handleGetSchema(
    socket: Socket,
    payload: { discoveredId: string },
    callback?: (data: { success: boolean; schema?: unknown[]; error?: string }) => void,
  ): Promise<void> {
    try {
      this.assertAdds(socket);
      const schema = await this.proxyServer.discoveryManager.getConnectionSchema(payload.discoveredId);
      callback?.({ success: true, schema });
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      callback?.({ success: false, error: errorMessage });
    }
  }

  private async handleConnect(
    socket: Socket,
    payload: { discoveredId: string; credentials: Record<string, unknown> },
    callback?: (data: { success: boolean; cameraId?: string; cameraName?: string; error?: string }) => void,
  ): Promise<void> {
    try {
      if (!addsCamera(socketAccess(socket))) throw new Error('Choose one of your rooms for the camera');
      const result = await this.proxyServer.discoveryManager.connect(payload.discoveredId, payload.credentials);
      recordOfSocket(socket, { right: 'cameras:write', action: 'camera.adopt', result: 'done' }, [result.cameraId]);
      callback?.({ success: true, cameraId: result.cameraId, cameraName: result.cameraName });
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      callback?.({ success: false, error: errorMessage });
    }
  }

  private async handlePrepare(
    socket: Socket,
    payload: { discoveredId: string; credentials: Record<string, unknown> },
    callback?: (data: { success: boolean; draft?: DBCamera; error?: string }) => void,
  ): Promise<void> {
    try {
      this.assertAdds(socket);
      const draft = await this.proxyServer.discoveryManager.prepareCamera(payload.discoveredId, payload.credentials);
      (socket as CamerasSocket).prepared = { cameraId: draft._id, urls: new Set(draft.sources.flatMap((source) => source.urls)) };
      callback?.({ success: true, draft });
    } catch (error: unknown) {
      this.logger.error(`Failed to prepare discovered camera "${payload.discoveredId}":`, error);
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      callback?.({ success: false, error: errorMessage });
    }
  }

  private async handleConfirm(
    socket: Socket,
    payload: { draft: DBCamera; discoveredId?: string },
    callback?: (data: { success: boolean; cameraId?: string; cameraName?: string; error?: string }) => void,
  ): Promise<void> {
    try {
      const access = socketAccess(socket);
      const { prepared } = socket as CamerasSocket;
      const draft = createCameraSchema.parse(payload.draft);
      // footage of a deleted camera stays under its id, a limited account can't take one over
      if (access.full || payload.draft._id === prepared?.cameraId) draft._id = zod.uuid().parse(payload.draft._id);

      const refusal = newCameraRefusal(access, draft, prepared?.urls);
      if (refusal) throw new Error(refusal);

      const result = await this.proxyServer.discoveryManager.confirmCamera(draft, payload.discoveredId);
      callback?.({ success: true, cameraId: result.cameraId, cameraName: result.cameraName });
    } catch (error: unknown) {
      this.logger.error(`Failed to confirm discovered camera "${payload.discoveredId ?? 'unknown'}":`, error);
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      callback?.({ success: false, error: errorMessage });
    }
  }

  private async handleHideDevice(
    socket: Socket,
    payload: { device: DBHiddenDevice },
    callback?: (data: { success: boolean; hiddenDevices?: DBHiddenDevice[]; error?: string }) => void,
  ): Promise<void> {
    try {
      const decodedToken = socket.decodedToken as JwtTokenDecoded | undefined;
      if (!decodedToken) {
        callback?.({ success: false, error: 'Unauthorized' });
        return;
      }

      const hiddenDevices = await this.usersService.hideDevice(decodedToken.username, hiddenDevice(payload?.device));
      callback?.({ success: true, hiddenDevices });
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      callback?.({ success: false, error: errorMessage });
    }
  }

  private async handleUnhideDevice(
    socket: Socket,
    payload: { deviceId: string },
    callback?: (data: { success: boolean; hiddenDevices?: DBHiddenDevice[]; error?: string }) => void,
  ): Promise<void> {
    try {
      const decodedToken = socket.decodedToken as JwtTokenDecoded | undefined;
      if (!decodedToken) {
        callback?.({ success: false, error: 'Unauthorized' });
        return;
      }

      const hiddenDevices = await this.usersService.unhideDevice(decodedToken.username, payload.deviceId);
      callback?.({ success: true, hiddenDevices });
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      callback?.({ success: false, error: errorMessage });
    }
  }
}

function hiddenDevice(device: DBHiddenDevice | undefined): DBHiddenDevice {
  if (typeof device?.id !== 'string' || typeof device.name !== 'string') throw new Error('Invalid device');
  return { id: device.id, name: device.name, ...(typeof device.model === 'string' && { model: device.model }) };
}

function rememberShown(socket: CamerasSocket, devices: DeviceListItem[]): void {
  socket.shownCameras ??= new Set();
  for (const { cameraId } of devices) {
    if (cameraId) socket.shownCameras.add(cameraId);
  }
}

function visibleDevices(devices: DeviceListItem[], access: Access): DeviceListItem[] {
  return devices.filter((device) => device.type === 'discovered' || access.sees(device.cameraId ?? device.id));
}

function visibleEvent<K extends keyof DiscoveryManagerProxyEvents>(
  type: K,
  data: DiscoveryManagerProxyEvents[K],
  access: Access,
  shownCameras?: ReadonlySet<string>,
): DiscoveryManagerProxyEvents[K] | undefined {
  if (type === 'cameras:discovered') {
    const event = data as DiscoveryManagerProxyEvents['cameras:discovered'];
    return { ...event, devices: visibleDevices(event.devices, access) } as DiscoveryManagerProxyEvents[K];
  }
  if (type === 'cameras:camera-connected') {
    const { cameraId } = data as DiscoveryManagerProxyEvents['cameras:camera-connected'];
    return access.sees(cameraId) ? data : undefined;
  }
  if (type === 'cameras:deleted') {
    const { cameraId } = data as DiscoveryManagerProxyEvents['cameras:deleted'];
    return access.seesEverything || shownCameras?.has(cameraId) ? data : undefined;
  }
  return data;
}
