import { readsDetections, readsSensor } from '../../../access/visible.js';
import { NO_ACTIVITY } from '../../../camera/decoder/types.js';
import { inject } from '../../../container.js';
import { isDetectionProperty, privateSince } from '../../../sensors/privacy.js';
import { resolveSensorSemantics } from '../../../sensors/semantics.js';
import { LIMITED_ROOM, limitedSockets, socketAccess } from '../audience.js';
import { onClientEvent } from '../client-events.js';

import type { DetectionEvent, DetectionEventType, SensorDevice, SensorPropertySpec, SensorSemantics, SensorSourceState } from '@camera.ui/sdk';
import type { Namespace, Server, Socket } from 'socket.io';
import type { Access } from '../../../access/access.js';
import type { CameraUiAPI } from '../../../api.js';
import type { CameraController } from '../../../camera/controller.js';
import type {
  InternalEvent,
  InternalEventBus,
  InternalEventPayload,
  SensorCapabilitiesChangedPayload,
  SensorDeviceChangedPayload,
  SensorDisplayNameChangedPayload,
  SensorLifecyclePayload,
  SensorPropertyChangedPayload,
  SensorSpecsChangedPayload,
} from '../../../internal-bus.js';
import type { CameraActivity } from '../../../rpc/interfaces/device.js';
import type { SocketNsp } from '../types.js';

interface CameraEventPayload {
  cameraId: string;
}

interface DetectionAttributePayload {
  type: string;
  label: string;
  confidence?: number;
}

interface DetectionEventMessage {
  type: DetectionEventType;
  event: Pick<DetectionEvent, 'id' | 'cameraId' | 'state' | 'startTime' | 'endTime' | 'lastUpdate' | 'expectedEndTime' | 'types' | 'triggers'>;
  labels?: string[];
  attributes?: DetectionAttributePayload[];
}

interface ActiveDetection {
  message: DetectionEventMessage;
  labels: Set<string>;
  attributes: Map<string, DetectionAttributePayload>;
}

interface SensorMessage {
  type: 'added' | 'removed' | 'changed' | 'meta';
  sensorId: string;
  sensorType: string;
  assignedCameraIds: string[];
  property?: string;
  value?: unknown;
  sensorName?: string;
  displayName?: string;
  shortName?: string;
  primary?: boolean;
  device?: SensorDevice | null;
  capabilities?: string[];
  propertySpecs?: Record<string, SensorPropertySpec>;
  semantics?: SensorSemantics;
  connected?: boolean;
  sourceState?: SensorSourceState | null;
}

interface ActivityPayload extends CameraActivity {
  cameraId: string;
}

interface SubscribeReply {
  subscribed: string[] | 'all';
  active: string[];
  activity: Record<string, CameraActivity>;
}

const FORWARDED_TYPES: ReadonlySet<DetectionEventType> = new Set(['start', 'update', 'end', 'segment-start', 'segment-end']);

export function extractDetectionData(event: DetectionEvent): { labels: string[]; attributes: DetectionAttributePayload[] } {
  const labels: string[] = [];
  const attributes: DetectionAttributePayload[] = [];
  for (const segment of event.segments) {
    for (const detection of segment.detections) {
      if (!labels.includes(detection.label)) labels.push(detection.label);
    }
    for (const attribute of segment.attributes) {
      attributes.push({ type: attribute.type, label: attribute.label, confidence: attribute.confidence });
    }
  }
  return { labels, attributes };
}

export class EventsNamespace {
  public nsp: Namespace;
  public nspName: SocketNsp = '/events';

  private api: CameraUiAPI;
  private cameraSubscriptions = new Map<string, () => void>();
  private activeDetections = new Map<string, ActiveDetection>();
  private activities = new Map<string, CameraActivity>();

  constructor(io: Server) {
    this.api = inject('api');

    this.nsp = io.of(this.nspName);
    this.nsp.on('connection', (socket: Socket) => {
      onClientEvent(socket, 'subscribe', (payload?: { cameraIds?: unknown }, callback?: (reply: SubscribeReply) => void) => {
        this.handleSubscribe(socket, payload, callback);
      });

      onClientEvent(socket, 'unsubscribe', () => {
        for (const room of socket.rooms) {
          if (room.startsWith('camera:') || room === 'all') {
            socket.leave(room);
          }
        }
      });
    });

    for (const controller of this.api.getCameras()) {
      this.subscribeCamera(controller);
    }

    const bus = inject('internalBus');
    this.onBus(bus, 'camera:added', (payload) => {
      const { cameraId } = payload as CameraEventPayload;
      const controller = this.api.getCamera(cameraId);
      if (controller) this.subscribeCamera(controller);
    });

    this.onBus(bus, 'camera:removed', (payload) => {
      const { cameraId } = payload as CameraEventPayload;
      this.cameraSubscriptions.get(cameraId)?.();
      this.cameraSubscriptions.delete(cameraId);
      this.activeDetections.delete(cameraId);
      this.activities.delete(cameraId);
    });

    // a worker that goes away mid-event never sends the end
    this.onBus(bus, 'camera:frameworker:stopped', (payload) => {
      const { cameraId } = payload as CameraEventPayload;
      this.activeDetections.delete(cameraId);
    });

    this.onBus(bus, 'sensor:property:changed', (payload) => {
      const p = payload as SensorPropertyChangedPayload;
      if (this.nsp.sockets.size === 0 || !this.hasHaEntity(p.sensorId)) return;
      this.emitSensor({
        type: 'changed',
        sensorId: p.sensorId,
        sensorType: p.sensorType,
        assignedCameraIds: p.assignedCameraIds,
        property: p.property,
        value: p.value,
      });
    });

    this.onBus(bus, 'sensor:added', (payload) => {
      const p = payload as SensorLifecyclePayload;
      this.emitSensor({
        type: 'added',
        sensorId: p.sensorId,
        sensorType: p.sensorType,
        assignedCameraIds: p.assignedCameraIds,
        sensorName: p.sensorName,
      });
    });

    this.onBus(bus, 'sensor:deleted', (payload) => {
      const p = payload as SensorLifecyclePayload;
      this.emitSensor({ type: 'removed', sensorId: p.sensorId, sensorType: p.sensorType, assignedCameraIds: p.assignedCameraIds });
    });

    this.onBus(bus, 'sensor:connected:changed', (payload) => {
      const p = payload as SensorLifecyclePayload;
      this.emitSensor({ type: 'meta', sensorId: p.sensorId, sensorType: p.sensorType, assignedCameraIds: p.assignedCameraIds, connected: p.connected });
    });

    this.onBus(bus, 'sensor:source:changed', (payload) => {
      const p = payload as SensorLifecyclePayload;
      // null tells the client the source is fine again
      this.emitSensor({ type: 'meta', sensorId: p.sensorId, sensorType: p.sensorType, assignedCameraIds: p.assignedCameraIds, sourceState: p.sourceState ?? null });
    });

    this.onBus(bus, 'sensor:displayName:changed', (payload) => {
      const p = payload as SensorDisplayNameChangedPayload;
      this.emitSensor({
        type: 'meta',
        sensorId: p.sensorId,
        sensorType: p.sensorType,
        assignedCameraIds: p.assignedCameraIds,
        displayName: p.displayName,
      });
    });

    this.onBus(bus, 'sensor:device:changed', (payload) => {
      const p = payload as SensorDeviceChangedPayload;
      this.emitSensor({
        type: 'meta',
        sensorId: p.sensorId,
        sensorType: p.sensorType,
        assignedCameraIds: p.assignedCameraIds,
        displayName: p.deviceState.displayName,
        shortName: p.deviceState.shortName,
        primary: p.deviceState.primary,
        // JSON drops undefined, null tells the client the sensor left its device
        device: p.deviceState.device ?? null,
      });
    });

    this.onBus(bus, 'sensor:capabilities:changed', (payload) => {
      const p = payload as SensorCapabilitiesChangedPayload;
      this.emitSensor({
        type: 'meta',
        sensorId: p.sensorId,
        sensorType: p.sensorType,
        assignedCameraIds: p.assignedCameraIds,
        capabilities: p.capabilities,
        semantics: this.semanticsOf(p.sensorId),
      });
    });

    this.onBus(bus, 'sensor:specs:changed', (payload) => {
      const p = payload as SensorSpecsChangedPayload;
      this.emitSensor({
        type: 'meta',
        sensorId: p.sensorId,
        sensorType: p.sensorType,
        assignedCameraIds: p.assignedCameraIds,
        propertySpecs: p.propertySpecs,
        semantics: this.semanticsOf(p.sensorId),
      });
    });

    // this surface is the export view: un-exposing reads as removal, exposing as arrival
    this.onBus(bus, 'sensor:exposed:changed', (payload) => {
      const p = payload as SensorLifecyclePayload;
      this.emitSensor({
        type: p.exposed ? 'added' : 'removed',
        sensorId: p.sensorId,
        sensorType: p.sensorType,
        assignedCameraIds: p.assignedCameraIds,
        sensorName: p.sensorName,
      });
    });

    this.onBus(bus, 'sensor:assignment:changed', (payload) => {
      const { sensorId, sensorType, sensorName, assignedCameraIds } = payload as SensorLifecyclePayload;
      this.emitSensor({ type: 'meta', sensorId, sensorType, assignedCameraIds });
      // the sensor may have come into sight or left it
      this.emitSensorToLimited({ type: 'added', sensorId, sensorType, assignedCameraIds, sensorName }, { type: 'removed', sensorId, sensorType, assignedCameraIds: [] });
    });
  }

  public accessChanged(socket: Socket, before: Access): void {
    for (const controller of this.api.getCameras()) {
      const shown = showsDetections(socketAccess(socket), controller);
      if (shown !== showsDetections(before, controller) && this.watches(socket, controller.id)) this.sendDetections(socket, controller.id, shown);
    }
  }

  private hasHaEntity(sensorId: string): boolean {
    const record = inject('sensorRegistry').getRecord(sensorId);
    if (!record?.exposed || record.origin === 'homeassistant') return false;
    return resolveSensorSemantics({ type: record.type, capabilities: [] }) !== undefined;
  }

  private semanticsOf(sensorId: string): SensorSemantics | undefined {
    const registry = inject('sensorRegistry');
    const record = registry.getRecord(sensorId);
    return record ? resolveSensorSemantics(registry.toStoredData(record)) : undefined;
  }

  private emitSensor(message: SensorMessage): void {
    if (this.nsp.sockets.size === 0) return;
    // one broadcast over all rooms, a socket in several of them gets it once
    this.nsp
      .to(['all', ...message.assignedCameraIds.map((cameraId) => `camera:${cameraId}`)])
      .except(LIMITED_ROOM)
      .emit('sensor', message);
    this.emitSensorToLimited(message);
  }

  private emitSensorToLimited(message: SensorMessage, hidden?: SensorMessage): void {
    const sockets = limitedSockets(this.nsp).filter((socket) => socket.rooms.has('all') || message.assignedCameraIds.some((cameraId) => this.watches(socket, cameraId)));
    if (sockets.length === 0) return;

    const record = inject('sensorRegistry').getRecord(message.sensorId);
    if (record && message.property && isDetectionProperty(message.property) && privateSince(record) !== undefined) return;

    for (const socket of sockets) {
      const access = socketAccess(socket);
      // a deleted sensor has no record left, its id alone tells nothing
      const shown = message.type === 'removed' || (record && readsSensor(access, record)) ? message : hidden;
      if (shown) socket.emit('sensor', { ...shown, assignedCameraIds: shown.assignedCameraIds.filter((cameraId) => access.sees(cameraId)) });
    }
  }

  private onBus(bus: InternalEventBus, event: InternalEvent, handler: (payload: InternalEventPayload) => void): void {
    bus.onEvent(event, handler);
  }

  private handleSubscribe(socket: Socket, payload?: { cameraIds?: unknown }, callback?: (reply: SubscribeReply) => void): void {
    const access = socketAccess(socket);
    const cameraIds = payload?.cameraIds ?? 'all';
    let subscribed: string[] | 'all' = 'all';

    if (cameraIds === 'all') {
      socket.join('all');
    } else {
      subscribed = Array.isArray(cameraIds) ? cameraIds.filter((id): id is string => typeof id === 'string' && !!this.api.getCamera(id) && access.sees(id)) : [];
      for (const id of subscribed) {
        socket.join(`camera:${id}`);
      }
    }

    const covers = (cameraId: string) => {
      const controller = this.api.getCamera(cameraId);
      return (subscribed === 'all' || subscribed.includes(cameraId)) && !!controller && showsDetections(access, controller);
    };
    const active = [...this.activeDetections].filter(([id]) => covers(id));
    const activity = Object.fromEntries([...this.activities].filter(([id]) => covers(id)));
    callback?.({ subscribed, active: active.map(([id]) => id), activity });
    for (const [, held] of active) {
      socket.emit('detection', this.replayMessage(held));
    }
  }

  private subscribeCamera(controller: CameraController): void {
    if (this.cameraSubscriptions.has(controller.id)) return;

    const subscription = controller.onDetectionEvent.subscribe(({ type, event }) => {
      if (!FORWARDED_TYPES.has(type)) return;

      const message: DetectionEventMessage = {
        type,
        event: {
          id: event.id,
          cameraId: event.cameraId,
          state: event.state,
          startTime: event.startTime,
          endTime: event.endTime,
          lastUpdate: event.lastUpdate,
          expectedEndTime: event.expectedEndTime,
          types: event.types,
          triggers: event.triggers,
        },
      };

      const { labels, attributes } = extractDetectionData(event);
      if (labels.length) message.labels = labels;
      if (attributes.length) message.attributes = attributes;

      if (type === 'end') this.activeDetections.delete(controller.id);
      else this.holdDetection(controller.id, message);

      if (this.nsp.sockets.size === 0) return;
      this.emitToCamera(controller, 'detection', message);
    });

    const stopActivity = controller.onActivity((activity) => this.emitActivity(controller, activity));

    let wasPrivate = controller.privacy.enabled;
    const privacy = controller.cameraSubject.subscribe((camera) => {
      if (camera.privacy.enabled === wasPrivate) return;
      wasPrivate = camera.privacy.enabled;
      for (const socket of limitedSockets(this.nsp)) {
        if (this.watches(socket, controller.id) && readsDetections(socketAccess(socket), controller.id)) this.sendDetections(socket, controller.id, !wasPrivate);
      }
    });

    this.cameraSubscriptions.set(controller.id, () => {
      subscription.dispose();
      stopActivity();
      privacy.dispose();
    });
  }

  private sendDetections(socket: Socket, cameraId: string, shown: boolean): void {
    const held = this.activeDetections.get(cameraId);
    if (held) socket.emit('detection', shown ? this.replayMessage(held) : { type: 'end', event: { ...held.message.event, state: 'ended' } });
    const activity = this.activities.get(cameraId);
    if (activity) socket.emit('activity', { cameraId, ...(shown ? activity : NO_ACTIVITY) });
  }

  private watches(socket: Socket, cameraId: string): boolean {
    return socket.rooms.has('all') || socket.rooms.has(`camera:${cameraId}`);
  }

  private emitActivity(controller: CameraController, activity: CameraActivity): void {
    if (activity.motion || activity.objects.length || activity.attributes.length) this.activities.set(controller.id, activity);
    else this.activities.delete(controller.id);

    if (this.nsp.sockets.size === 0) return;
    const message: ActivityPayload = { cameraId: controller.id, ...activity };
    this.emitToCamera(controller, 'activity', message);
  }

  private emitToCamera(controller: CameraController, event: 'detection' | 'activity', message: DetectionEventMessage | ActivityPayload): void {
    this.nsp
      .to(['all', `camera:${controller.id}`])
      .except(LIMITED_ROOM)
      .emit(event, message);

    for (const socket of limitedSockets(this.nsp)) {
      if (this.watches(socket, controller.id) && showsDetections(socketAccess(socket), controller)) socket.emit(event, message);
    }
  }

  private holdDetection(cameraId: string, message: DetectionEventMessage): void {
    let held = this.activeDetections.get(cameraId);
    if (held?.message.event.id !== message.event.id) {
      held = { message, labels: new Set(), attributes: new Map() };
      this.activeDetections.set(cameraId, held);
    }

    held.message = message;
    for (const label of message.labels ?? []) held.labels.add(label);
    for (const attribute of message.attributes ?? []) {
      const key = `${attribute.type}\u0000${attribute.label}`;
      if (!held.attributes.has(key)) held.attributes.set(key, attribute);
    }
  }

  private replayMessage({ message, labels, attributes }: ActiveDetection): DetectionEventMessage {
    const replay: DetectionEventMessage = { type: message.type, event: message.event };
    if (labels.size) replay.labels = [...labels];
    if (attributes.size) replay.attributes = [...attributes.values()];
    return replay;
  }
}

function showsDetections(access: Access, controller: CameraController): boolean {
  return access.full || (!controller.privacy.enabled && readsDetections(access, controller.id));
}
