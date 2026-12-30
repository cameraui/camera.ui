import { isEqual } from '@camera.ui/common/utils';
import { RPCMethod } from '@camera.ui/rpc';
import { canProvideSensorsToAnyCameras, hasInterface, MediaPlayerCapability, MediaPlayerProperty, PluginInterface, sensorMeta, SensorType } from '@camera.ui/sdk';
import { WRITE_CALL_TIMEOUT_MS } from '@camera.ui/sdk/internal';
import { randomUUID } from 'node:crypto';

import { callerAccess, requireOfCaller } from '../access/caller.js';
import { addedSensor, shownSensorEvent } from '../access/sensor-events.js';
import { SENSOR_REGISTRY_FEED, SENSOR_VALUE_FEED } from '../access/subjects.js';
import { configuresSensor, readsSensor, shownSensor, shownStates } from '../access/visible.js';
import { sensorNameSchema } from '../api/schemas/sensors.schema.js';
import { CamerasService } from '../api/services/cameras.service.js';
import { FloorPlanService } from '../api/services/floorplan.service.js';
import { PluginsService } from '../api/services/plugins.service.js';
import { inject, provide, tryInject } from '../container.js';
import { emitInternalEvent } from '../internal-bus.js';
import { NamespaceManager } from '../rpc/namespaces.js';
import { ServerSensor } from '../sensors/sensor.js';
import {
  DETECTION_SENSOR_TYPES,
  isKnownSensorType,
  SENSOR_PROPERTY_SPECS,
  SENSOR_TYPE_CONFIG,
  VIRTUAL_SENSOR_CAPABILITIES,
  VIRTUAL_SENSOR_OWNER_ID,
  VIRTUAL_SENSOR_OWNER_NAME,
  virtualSensorStartState,
} from '../sensors/types.js';
import { composeDeviceState, pickPrimary, sanitizeDeviceInfo } from './devices.js';
import { SensorNotifier } from './notify.js';
import { forgetPrivacySpans, forViewer, isDetectionProperty, privateSince } from './privacy.js';
import { sensorRoomId } from './room.js';
import { isSensorInUse, isSourceFor } from './slots.js';
import { resolvePropertySpecs, sanitizePropertySpecs } from './specs.js';
import { disposeVirtualSensorHost, registerVirtualSensorHost } from './virtual.js';

import type { Logger } from '@camera.ui/common/logger';
import type { Promisify, RPCClient } from '@camera.ui/rpc';
import type { DeviceInfo, DiscoveredSensor, ModelSpec, PluginContract, PropertySpecOverride, SensorLike, SensorSourceState } from '@camera.ui/sdk';
import type { SensorDeviceState, SensorJSON, SensorMembership, SensorSourcePatch, SensorUse } from '@camera.ui/sdk/internal';
import type { PlacedSensor } from '../access/visible.js';
import type { Database } from '../api/database/index.js';
import type { DBSensor, DBSensorDevice, DBSensorHistoryEntry } from '../api/database/types.js';
import type { CoordinatorSensorInfo, CoordinatorSensorRole, DetectionCoordinatorInterface } from '../rpc/interfaces/detection.js';
import type { RegisterSensorOptions, SensorEventMessage, SensorRefreshedState, SensorRegistration, StoredSensorData } from '../rpc/interfaces/sensor.js';
import type { SensorContext } from '../sensors/sensor.js';
import type { VirtualSensorType } from '../sensors/types.js';

const HISTORY_MAX_ENTRIES = 500;

function stamp(timestamp: number): string {
  return String(Math.max(timestamp, 0)).padStart(15, '0');
}

function virtualKindProperty(type: SensorType): string {
  const property = sensorMeta(type)?.semantics?.deviceClassProperty;
  if (!property) throw new Error(`A virtual ${type} sensor has no kind`);
  return property;
}
const HISTORY_COALESCE_MS = 1000;
const TICK_RATE_PROPERTIES: ReadonlySet<string> = new Set(['detections', 'staticDetections', 'decibels']);

export interface GetSensorsOptions {
  connectedOnly?: boolean;
  cameraId?: string;
  pluginId?: string;
}

interface SensorRuntime {
  capabilities: string[];
  requiresFrames?: boolean;
  modelSpec?: ModelSpec;
}

export class SensorRegistry {
  private readonly records = new Map<string, DBSensor>();
  private readonly devices = new Map<string, DBSensorDevice>();
  private readonly deviceStates = new Map<string, SensorDeviceState>();
  private readonly runtime = new Map<string, SensorRuntime>();
  private readonly uses = new Map<string, SensorUse>();
  private readonly useRun = randomUUID();
  private useSeq = 0;
  private readonly propertyValues = new Map<string, unknown>();
  private readonly spanLabels = new Map<string, Set<string>>();
  private readonly coordinators = new Map<string, Promisify<DetectionCoordinatorInterface>>();

  private readonly pluginsService: PluginsService;
  private readonly context: SensorContext;
  private readonly disposables: (() => void | Promise<void>)[] = [];
  private readonly operationQueues = new Map<string, Promise<void>>();
  private historyWrites = 0;
  private readonly historyLastEntry = new Map<string, { key: string; timestamp: number }>();

  constructor(
    private readonly proxy: RPCClient,
    private readonly logger: Logger,
  ) {
    provide('sensorRegistry', this);

    this.pluginsService = new PluginsService();

    this.context = {
      logger: this.logger,
      propertyValues: this.propertyValues,
      spanLabels: this.spanLabels,
      assignedCameraIds: (sensorId) => this.records.get(sensorId)?.assignedCameraIds ?? [],
      cameraDetectionSettings: (cameraId) => this.dbs.camerasDB.get(cameraId)?.detectionSettings.sensor,
      getCoordinator: (cameraId) => this.coordinatorFor(cameraId),
      publishSensorEvent: (sensorId, event) => this.publishSensorEvent(sensorId, event),
      emitBus: emitInternalEvent,
      createPluginSensorRpc: (pluginId, sensorId) => {
        const ns = NamespaceManager.sensorProviderNamespaces(pluginId, sensorId).sensorRpc;
        return this.proxy.createProxy<SensorLike>(ns, { timeout: WRITE_CALL_TIMEOUT_MS });
      },
      persistState: (sensorId, delta) => this.persistRecord(sensorId, (record) => (record.state = { ...record.state, ...delta })),
      appendHistory: (sensorId, delta) => this.appendHistory(sensorId, delta),
    };
  }

  private get dbs(): Database {
    return inject('dbs');
  }

  public async init(): Promise<void> {
    const ns = NamespaceManager.sensorRegistryNamespaces();
    const closeHandler = await this.proxy.registerHandler(ns.sensorsRpc, this, { isolatedConnection: true });
    this.disposables.push(closeHandler);

    const bus = inject('internalBus');
    const onCameraRemoved = (payload: unknown): void => {
      const { cameraId } = payload as { cameraId?: string };
      if (!cameraId) return;
      this.onCameraRemoved(cameraId);
      forgetPrivacySpans(cameraId).catch(() => {});
    };
    bus.onEvent('camera:removed', onCameraRemoved);
    this.disposables.push(() => bus.offEvent('camera:removed', onCameraRemoved));
    const onCameraChanged = (payload: unknown): void => {
      const { cameraId, property } = payload as { cameraId?: string; property?: string };
      if (cameraId && property === 'room') this.onCameraRoomChanged(cameraId);
      if (cameraId && property === 'privacy') this.republishDetections(cameraId);
    };
    bus.onEvent('camera:property:changed', onCameraChanged);
    this.disposables.push(() => bus.offEvent('camera:property:changed', onCameraChanged));
    for (const [event, online] of [
      ['camera:connected', true],
      ['camera:disconnected', false],
    ] as const) {
      const onConnection = (payload: unknown): void => {
        const { cameraId } = payload as { cameraId?: string };
        if (cameraId) this.onCameraConnectionChanged(cameraId, online);
      };
      bus.onEvent(event, onConnection);
      this.disposables.push(() => bus.offEvent(event, onConnection));
    }

    await this.loadRecords();
    await this.sweepOrphanedRecords();

    const notifier = new SensorNotifier();
    this.disposables.push(() => notifier.destroy());
  }

  public async destroy(): Promise<void> {
    for (const dispose of this.disposables.reverse()) {
      try {
        await dispose();
      } catch (error) {
        this.logger.warn('Sensor registry disposal failed:', error);
      }
    }
    this.disposables.length = 0;

    this.records.clear();
    this.devices.clear();
    this.deviceStates.clear();
    this.runtime.clear();
    this.propertyValues.clear();
    this.spanLabels.clear();
    this.coordinators.clear();
    this.historyLastEntry.clear();
  }

  @RPCMethod
  public registerSensor(sensor: SensorJSON, pluginId: string, options?: RegisterSensorOptions): SensorRegistration {
    this.validateContract(sensor, pluginId, options);
    this.deriveCameraNativeId(sensor, options);

    let record = this.reconcile(sensor, pluginId);
    const created = !record;

    if (!record) {
      this.assertMayCreate(sensor, pluginId, options);
      record = {
        _id: randomUUID(),
        nativeId: sensor.nativeId,
        pluginInfo: { id: pluginId, name: this.getPluginContract(pluginId)?.name ?? pluginId },
        type: sensor.type,
        name: sensor.name,
        assignedCameraIds: options?.assignCameraId ? [options.assignCameraId] : [],
        boundCameraId: options?.assignCameraId,
        exposed: true,
        origin: sensor.origin,
        state: {},
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      this.records.set(record._id, record);
    } else if (this.runtime.has(record._id)) {
      this.logger.debug(`Sensor "${sensor.name}" (${sensor.type}) of plugin "${pluginId}" re-registered, replacing runtime binding`);
      this.runtime.delete(record._id);
    }

    record.name = sensor.name;
    record.origin ??= sensor.origin;
    if (sensor.address !== undefined) record.address = sensor.address;
    if (sensor.sourceState !== undefined) record.sourceState = sensor.sourceState;

    // a camera.addSensor re-registration re-binds, also for migrated records
    let arrived = created && options?.assignCameraId !== undefined;
    let others: string[] = [];
    if (options?.assignCameraId) {
      const cameraId = options.assignCameraId;
      const sensorId = record._id;
      others = record.assignedCameraIds.filter((id) => id !== cameraId);
      const restored = !record.assignedCameraIds.includes(cameraId);
      arrived ||= restored;
      record.boundCameraId = cameraId;
      // camera-bound means assigned to its camera alone: restore an assignment a plugin toggle removed, drop the ones a same-named sensor of another camera picked up
      record.assignedCameraIds = [cameraId];
      if (restored) this.announceAssignment(record, cameraId, true);
      for (const other of others) {
        this.announceAssignment(record, other, false);
        this.enqueue(other, () => this.removeSensorFromCoordinator(sensorId, other));
      }
    }
    const deviceIds = sensor.membership ? this.applyMembership(record, sensor.membership) : [];
    const specsChanged = sensor.propertySpecs ? this.applyPropertySpecs(record, sensor.propertySpecs) : false;
    const capabilities = sensor.capabilities ? [...new Set(sensor.capabilities)] : [];
    record.capabilities = capabilities;
    record.updatedAt = Date.now();
    this.persistRecord(record._id, () => {});

    this.runtime.set(record._id, {
      capabilities,
      requiresFrames: sensor.requiresFrames,
      modelSpec: sensor.modelSpec,
    });

    // fresh plugin state wins over persisted last-known state
    this.seedPropertyValues(record._id, { ...record.state, ...sensor.properties });
    this.context.persistState(record._id, sensor.properties);

    this.logger.debug(`Sensor registered: "${record.displayName ?? record.name}" (${record.type}) by plugin "${pluginId}"${created ? ' [new]' : ''}`);
    if (created) {
      this.announceAdded(record);
      if (options?.assignCameraId) {
        this.autoEnableDoorbellTrigger(record, options.assignCameraId).catch((error: unknown) =>
          this.logger.warn('Failed to enable doorbell sensor as detection trigger:', error),
        );
      }
    }
    this.announceConnected(record, true);

    for (const cameraId of record.assignedCameraIds) {
      this.enqueue(cameraId, () => this.pushSensorToCoordinator(record, cameraId));
    }
    if (arrived && options?.assignCameraId) this.settleSlots(options.assignCameraId, [record], []);
    for (const other of others) this.settleSlots(other, [], [record]);
    this.settleDevices([record._id], deviceIds);
    if (specsChanged && !created) this.announcePropertySpecs(record);

    return {
      id: record._id,
      assignedCameraIds: [...record.assignedCameraIds],
      use: this.useOf(record),
      active: true,
      stateSubject: true,
      deviceState: this.deviceStateFor(record),
      propertySpecs: resolvePropertySpecs(record.type, record.propertySpecs),
    };
  }

  @RPCMethod
  public resolveSensor(sensor: SensorJSON, pluginId: string, options?: RegisterSensorOptions): string {
    this.validateContract(sensor, pluginId, options);
    this.deriveCameraNativeId(sensor, options);

    let record = this.reconcile(sensor, pluginId);
    if (!record) {
      this.assertMayCreate(sensor, pluginId, options);
      record = {
        _id: randomUUID(),
        nativeId: sensor.nativeId,
        pluginInfo: { id: pluginId, name: this.getPluginContract(pluginId)?.name ?? pluginId },
        type: sensor.type,
        name: sensor.name,
        assignedCameraIds: options?.assignCameraId ? [options.assignCameraId] : [],
        boundCameraId: options?.assignCameraId,
        exposed: true,
        origin: sensor.origin,
        state: {},
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      this.records.set(record._id, record);
      this.persistRecord(record._id, () => {});
      this.syncDeviceStates([record._id]);
      this.announceAdded(record);
      if (options?.assignCameraId) {
        this.autoEnableDoorbellTrigger(record, options.assignCameraId).catch((error: unknown) =>
          this.logger.warn('Failed to enable doorbell sensor as detection trigger:', error),
        );
        this.settleSlots(options.assignCameraId, [record], []);
      }
    }

    return record._id;
  }

  @RPCMethod
  public unregisterSensor(sensorId: string): void {
    const record = this.records.get(sensorId);
    if (!record || !this.runtime.has(sensorId)) return;

    this.logger.debug(`Sensor disconnected: "${record.displayName ?? record.name}" (${record.type})`);
    this.disconnectSensor(sensorId);
  }

  public removePluginSensors(pluginId: string): void {
    for (const record of this.records.values()) {
      if (record.pluginInfo.id === pluginId && this.runtime.has(record._id)) {
        this.disconnectSensor(record._id);
      }
    }
  }

  public async deletePluginSensors(pluginId: string): Promise<void> {
    for (const record of Array.from(this.records.values())) {
      if (record.pluginInfo.id === pluginId) await this.discardRecord(record, 'of a removed plugin');
    }
  }

  public createAdoptedSensor(pluginId: string, sensor: DiscoveredSensor, roomId?: string): DBSensor {
    const existing = this.findByNativeId(pluginId, sensor.id);
    if (existing) return existing;

    const record: DBSensor = {
      _id: randomUUID(),
      nativeId: sensor.id,
      pluginInfo: { id: pluginId, name: this.getPluginContract(pluginId)?.name ?? pluginId },
      type: sensor.type,
      name: sensor.name,
      address: sensor.address,
      roomId,
      assignedCameraIds: [],
      exposed: false,
      state: {},
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    const deviceIds = sensor.device ? this.applyMembership(record, { device: sensor.device, primary: sensor.primary ?? false }) : [];
    if (record.deviceId) record.exposed = this.getDeviceMembers(record.deviceId).some((member) => member.exposed);
    this.records.set(record._id, record);
    this.persistRecord(record._id, () => {});
    this.announceAdded(record);

    this.broadcast(record, { type: 'sensor:adopted', data: { sensor: this.toStoredData(record) } });
    this.settleDevices([record._id], deviceIds);
    this.logger.debug(`Sensor adopted: "${record.name}" (${record.type}) from plugin "${pluginId}"`);
    return record;
  }

  @RPCMethod
  public updateSource(sensorId: string, patch: SensorSourcePatch): void {
    const record = this.records.get(sensorId);
    if (!record) return;
    if (patch.membership) {
      const deviceIds = this.applyMembership(record, patch.membership);
      this.persistRecord(sensorId, () => {});
      this.settleDevices([sensorId], deviceIds);
    }
    if (patch.propertySpecs && this.applyPropertySpecs(record, patch.propertySpecs)) {
      this.persistRecord(sensorId, () => {});
      this.announcePropertySpecs(record);
    }
    const stateChanged = patch.sourceState !== undefined && patch.sourceState !== record.sourceState;
    const addressChanged = patch.address !== undefined && patch.address !== record.address;
    if (!stateChanged && !addressChanged) return;

    const previous = this.sourceStateOf(record);
    this.persistRecord(sensorId, (r) => {
      if (stateChanged) r.sourceState = patch.sourceState;
      if (addressChanged) r.address = patch.address;
    });
    if (addressChanged || this.sourceStateOf(record) !== previous) this.announceSource(record);
  }

  public onCameraConnectionChanged(cameraId: string, online: boolean): void {
    for (const record of this.records.values()) {
      if (record.boundCameraId !== cameraId || record.pluginInfo.id === VIRTUAL_SENSOR_OWNER_ID) continue;
      const sourceState = this.sourceStateOf(record, online);
      if (sourceState !== this.sourceStateOf(record, !online)) this.announceSource(record, sourceState);
    }
  }

  public sourceStateOf(record: DBSensor, cameraOnline = this.boundCameraOnline(record)): SensorSourceState | undefined {
    if (record.sourceState === 'removed' || cameraOnline) return record.sourceState;
    return 'unavailable';
  }

  public async deleteSensor(sensorId: string): Promise<void> {
    const record = this.records.get(sensorId);
    if (!record) return;

    // a camera's own sensor re-registers with its camera; adopted and virtual ones are the user's to delete
    if (this.runtime.has(sensorId) && record.boundCameraId && record.pluginInfo.id !== VIRTUAL_SENSOR_OWNER_ID) {
      throw new Error(`Sensor "${record.displayName ?? record.name}" is still provided by plugin "${record.pluginInfo.name}"`);
    }

    if (this.runtime.has(sensorId)) this.disconnectSensor(sensorId);
    if (record.pluginInfo.id === VIRTUAL_SENSOR_OWNER_ID) await disposeVirtualSensorHost(sensorId);
    this.records.delete(sensorId);
    this.deviceStates.delete(sensorId);
    await this.dbs.sensorsDB.remove(sensorId);
    this.pruneHistory(sensorId, 0);
    await new FloorPlanService().dropSensors([sensorId]);
    this.announceDeleted(record);
    for (const cameraId of record.assignedCameraIds) this.settleSlots(cameraId, [], [record]);
    if (record.deviceId) this.settleDevices([], [record.deviceId]);

    this.logger.debug(`Sensor deleted: "${record.displayName ?? record.name}" (${record.type})`);
  }

  public async createVirtualSensor(input: {
    type: VirtualSensorType;
    name: string;
    assignCameraId?: string;
    capabilities?: string[];
    sources?: string[];
    kind?: string;
    exposed?: boolean;
    deviceId?: string;
    roomId?: string;
  }): Promise<DBSensor> {
    const duplicate = this.getRecords().find((r) => r.pluginInfo.id === VIRTUAL_SENSOR_OWNER_ID && r.type === input.type && r.name === input.name);
    if (duplicate) {
      throw new Error(`A virtual ${input.type} sensor named "${input.name}" already exists`);
    }

    const capabilities = this.pickVirtualCapabilities(input.type, input.capabilities);
    const device = input.deviceId ? this.getVirtualDevice(input.deviceId) : undefined;
    const record: DBSensor = {
      _id: randomUUID(),
      pluginInfo: { id: VIRTUAL_SENSOR_OWNER_ID, name: VIRTUAL_SENSOR_OWNER_NAME },
      type: input.type,
      name: input.name,
      assignedCameraIds: input.assignCameraId ? [input.assignCameraId] : [],
      deviceId: device?._id,
      primary: device ? true : undefined,
      roomId: input.roomId,
      exposed: input.exposed ?? true,
      state: virtualSensorStartState(input.type, capabilities),
      capabilities,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    if (input.sources) {
      this.applyVirtualSources(record, input.sources);
      const first = this.virtualSources(record)[0];
      if (first && capabilities.includes(MediaPlayerCapability.Source)) record.state = { ...record.state, [MediaPlayerProperty.Source]: first };
    }
    if (input.kind) {
      this.applyVirtualKind(record, input.kind);
      record.state = { ...record.state, [virtualKindProperty(record.type)]: input.kind };
    }

    this.records.set(record._id, record);
    await this.dbs.sensorsDB.put(record._id, record);
    this.settleDevices([record._id], [record.deviceId]);

    this.runtime.set(record._id, { capabilities: [...capabilities] });
    this.seedPropertyValues(record._id, record.state ?? {});
    await registerVirtualSensorHost(this, record._id, record.type);

    this.logger.debug(`Virtual sensor created: ${record.name} (${record.type})`);
    this.announceAdded(record);
    if (input.assignCameraId) {
      this.autoEnableDoorbellTrigger(record, input.assignCameraId).catch((error: unknown) =>
        this.logger.warn('Failed to enable doorbell sensor as detection trigger:', error),
      );
      this.settleSlots(input.assignCameraId, [record], []);
    }
    for (const cameraId of record.assignedCameraIds) {
      this.enqueue(cameraId, () => this.pushSensorToCoordinator(record, cameraId));
    }

    return record;
  }

  public async assignCamera(sensorId: string, cameraId: string): Promise<void> {
    const record = this.records.get(sensorId);
    if (!record) throw new Error(`Sensor ${sensorId} not found`);
    if (record.assignedCameraIds.includes(cameraId)) return;

    record.assignedCameraIds.push(cameraId);
    this.persistRecord(sensorId, () => {});
    this.announceAssignment(record, cameraId, true);
    this.announceUse(record);
    this.autoEnableDoorbellTrigger(record, cameraId).catch((error: unknown) => this.logger.warn('Failed to enable doorbell sensor as detection trigger:', error));
    if (this.runtime.has(sensorId)) this.enqueue(cameraId, () => this.pushSensorToCoordinator(record, cameraId));
    this.resyncOtherCameras(record, cameraId);
    this.settleSlots(cameraId, [record], []);
  }

  public async unassignCamera(sensorId: string, cameraId: string): Promise<void> {
    const record = this.records.get(sensorId);
    if (!record?.assignedCameraIds.includes(cameraId)) return;

    record.assignedCameraIds = record.assignedCameraIds.filter((id) => id !== cameraId);
    this.persistRecord(sensorId, () => {});
    this.announceAssignment(record, cameraId, false);
    this.announceUse(record);
    this.enqueue(cameraId, () => this.removeSensorFromCoordinator(sensorId, cameraId));
    this.resyncOtherCameras(record, cameraId);
    this.settleSlots(cameraId, [], [record]);
  }

  public async setAssignedCameras(sensorId: string, cameraIds: string[]): Promise<void> {
    const record = this.records.get(sensorId);
    if (!record) throw new Error(`Sensor ${sensorId} not found`);

    const target = new Set(cameraIds);
    const current = new Set(record.assignedCameraIds);

    if (record.boundCameraId) {
      const unchanged = target.size === current.size && [...target].every((id) => current.has(id));
      if (unchanged) return;
      throw new Error(`Sensor "${record.displayName ?? record.name}" was registered on its camera by plugin "${record.pluginInfo.id}", its assignment cannot be changed`);
    }

    for (const cameraId of current) {
      if (!target.has(cameraId)) await this.unassignCamera(sensorId, cameraId);
    }
    for (const cameraId of target) {
      if (!current.has(cameraId)) await this.assignCamera(sensorId, cameraId);
    }
  }

  public setRoom(sensorId: string, roomId: string): void {
    const record = this.records.get(sensorId);
    if (!record) throw new Error(`Sensor ${sensorId} not found`);
    if (record.roomId === roomId) return;

    const before = { ...record };
    this.persistRecord(sensorId, (current) => {
      current.roomId = roomId;
    });
    this.announceRoom(record, before);
  }

  public onCameraRoomChanged(cameraId: string): void {
    for (const record of this.records.values()) {
      if (record.boundCameraId === cameraId) this.announceRoom(record);
    }
  }

  public async setExposed(sensorId: string, exposed: boolean): Promise<void> {
    const record = this.records.get(sensorId);
    if (!record) throw new Error(`Sensor ${sensorId} not found`);
    if (record.exposed === exposed) return;

    record.exposed = exposed;
    this.persistRecord(sensorId, () => {});

    this.broadcast(record, { type: 'sensor:exposed:changed', data: { sensorId: record._id, sensorType: record.type, exposed } });

    emitInternalEvent('sensor:exposed:changed', {
      sensorId: record._id,
      sensorType: String(record.type),
      sensorName: record.name,
      assignedCameraIds: [...record.assignedCameraIds],
      exposed,
    });
  }

  public async unassignPluginFromCamera(pluginId: string, cameraId: string): Promise<void> {
    for (const record of this.records.values()) {
      if (record.pluginInfo.id === pluginId && record.assignedCameraIds.includes(cameraId)) {
        await this.unassignCamera(record._id, cameraId);
      }
    }
  }

  public onCameraRemoved(cameraId: string): void {
    for (const record of Array.from(this.records.values())) {
      if (record.boundCameraId === cameraId) {
        if (this.runtime.has(record._id)) this.disconnectSensor(record._id);
        this.deleteSensor(record._id).catch((error: unknown) =>
          this.logger.warn(`Failed to delete sensor "${record.displayName ?? record.name}" of the removed camera:`, error),
        );
        continue;
      }
      if (record.assignedCameraIds.includes(cameraId)) {
        record.assignedCameraIds = record.assignedCameraIds.filter((id) => id !== cameraId);
        this.persistRecord(record._id, () => {});
        this.announceUse(record);
      }
    }
  }

  public getSensor(sensorId: string, options: { connectedOnly?: boolean } = {}): ServerSensor | undefined {
    const record = this.records.get(sensorId);
    if (!record) return undefined;
    if (options.connectedOnly && !this.runtime.has(sensorId)) return undefined;
    return new ServerSensor(this.toStoredData(record), this.context);
  }

  public getAllSensors(options: GetSensorsOptions = { connectedOnly: true }): ServerSensor[] {
    return Array.from(this.records.values())
      .filter((record) => !options.connectedOnly || this.runtime.has(record._id))
      .filter((record) => !options.cameraId || record.assignedCameraIds.includes(options.cameraId))
      .filter((record) => !options.pluginId || record.pluginInfo.id === options.pluginId)
      .map((record) => new ServerSensor(this.toStoredData(record), this.context));
  }

  public getRecord(sensorId: string): DBSensor | undefined {
    return this.records.get(sensorId);
  }

  public getRecords(): DBSensor[] {
    return Array.from(this.records.values());
  }

  public isConnected(sensorId: string): boolean {
    return this.runtime.has(sensorId);
  }

  public getCapabilities(sensorId: string): string[] {
    return this.runtime.get(sensorId)?.capabilities ?? [];
  }

  @RPCMethod
  public updatePropertyValues(sensorId: string, properties: Record<string, unknown>): void {
    this.getSensor(sensorId)?.applyPropertyWrites(properties);
  }

  @RPCMethod
  public updateModelSpec(sensorId: string, modelSpec: ModelSpec): void {
    const runtime = this.runtime.get(sensorId);
    const record = this.records.get(sensorId);
    if (!runtime || !record) return;

    runtime.modelSpec = modelSpec;

    for (const cameraId of record.assignedCameraIds) {
      this.enqueue(cameraId, () => this.pushSensorToCoordinator(record, cameraId));
    }
  }

  @RPCMethod
  public updateCapabilities(sensorId: string, capabilities: string[]): void {
    const runtime = this.runtime.get(sensorId);
    const sensor = this.getSensor(sensorId);
    if (!runtime || !sensor) return;

    runtime.capabilities = [...new Set(capabilities)];
    if (!isEqual(this.records.get(sensorId)?.capabilities, runtime.capabilities)) {
      this.persistRecord(sensorId, (record) => (record.capabilities = runtime.capabilities));
    }
    sensor.applyCapabilityUpdate(runtime.capabilities);
    this.pushCapabilitiesToCoordinators(sensorId, runtime.capabilities);
  }

  @RPCMethod
  public getPropertyValue(sensorId: string, property: string): unknown {
    return this.propertyValues.get(`${sensorId}:${property}`);
  }

  @RPCMethod
  public getAllPropertyValues(sensorId: string): Record<string, unknown> {
    const result: Record<string, unknown> = {};
    const prefix = `${sensorId}:`;
    for (const [key, value] of this.propertyValues) {
      if (key.startsWith(prefix)) result[key.substring(prefix.length)] = value;
    }
    return result;
  }

  @RPCMethod
  public getSensorState(sensorId: string): SensorRefreshedState | undefined {
    return this.getSensor(sensorId, { connectedOnly: true })?.getState();
  }

  @RPCMethod
  public getSensorStates(): Record<string, SensorRefreshedState> {
    return shownStates(callerAccess(), this.getAllSensors());
  }

  @RPCMethod
  public getSensors(pluginId?: string): StoredSensorData[] {
    const access = callerAccess();
    return this.getAllSensors({ connectedOnly: false })
      .filter((s) => this.canPluginAccessSensor(s.data, pluginId) && readsSensor(access, s.data))
      .map((s) => shownSensor(access, s.data));
  }

  @RPCMethod
  public readsPrivateDetections(): boolean {
    return callerAccess().full;
  }

  @RPCMethod
  public getSensorRpc(sensorId: string, pluginId?: string): StoredSensorData | undefined {
    const sensor = this.getSensor(sensorId);
    if (!sensor || !this.canPluginAccessSensor(sensor.data, pluginId)) return undefined;
    return sensor.data;
  }

  @RPCMethod
  public getSensorByType(sensorType: SensorType, pluginId?: string): StoredSensorData | undefined {
    return this.getAllSensors().find((s) => s.type === sensorType && this.canPluginAccessSensor(s.data, pluginId))?.data;
  }

  @RPCMethod
  public getSensorsByTypeRpc(sensorType: SensorType, pluginId?: string): StoredSensorData[] {
    return this.getAllSensors()
      .filter((s) => s.type === sensorType && this.canPluginAccessSensor(s.data, pluginId))
      .map((s) => s.data);
  }

  @RPCMethod
  public setDisplayName(sensorId: string, displayName: string): void {
    const record = this.records.get(sensorId);
    requireOfCaller((access) => access.full || (!!record && readsSensor(access, record) && configuresSensor(access, record)));
    if (!record) throw new Error(`Sensor ${sensorId} not found`);
    const name = sensorNameSchema.parse(displayName);
    this.persistRecord(sensorId, (current) => (current.displayName = name));
    this.syncDeviceStates([sensorId]);
  }

  public getDevice(deviceId: string): DBSensorDevice | undefined {
    return this.devices.get(deviceId);
  }

  public findByNativeId(pluginId: string, nativeId: string): DBSensor | undefined {
    for (const record of this.records.values()) {
      if (record.pluginInfo.id === pluginId && record.nativeId === nativeId) return record;
    }
    return undefined;
  }

  public findDevice(pluginId: string, nativeId: string): DBSensorDevice | undefined {
    return Array.from(this.devices.values()).find((device) => device.pluginInfo?.id === pluginId && device.nativeId === nativeId);
  }

  public getDeviceMembers(deviceId: string): DBSensor[] {
    return Array.from(this.records.values()).filter((record) => record.deviceId === deviceId);
  }

  public setDeviceDisplayName(deviceId: string, displayName: string): void {
    const device = this.devices.get(deviceId);
    if (!device) throw new Error(`Sensor device ${deviceId} not found`);
    // the source name again means no rename, a later rename at the source shows then
    device.displayName = displayName === device.name ? undefined : displayName;
    this.persistDevice(device);
    this.settleDevices([], [deviceId]);
  }

  public async setDeviceExposed(deviceId: string, exposed: boolean): Promise<void> {
    for (const member of this.getDeviceMembers(deviceId)) await this.setExposed(member._id, exposed);
  }

  public createVirtualDevice(name: string, sensorIds: string[]): DBSensorDevice {
    const records = sensorIds.map((sensorId) => this.getVirtualRecord(sensorId));
    const now = Date.now();
    const device: DBSensorDevice = {
      _id: randomUUID(),
      pluginInfo: { id: VIRTUAL_SENSOR_OWNER_ID, name: VIRTUAL_SENSOR_OWNER_NAME },
      name,
      createdAt: now,
      updatedAt: now,
    };
    this.devices.set(device._id, device);
    this.persistDevice(device);
    this.moveToVirtualDevice(records, device._id);
    this.logger.debug(`Virtual sensor device created: "${name}"`);
    return device;
  }

  public setVirtualCapabilities(sensorId: string, capabilities: string[]): void {
    const record = this.getVirtualRecord(sensorId);
    const picked = this.pickVirtualCapabilities(record.type as VirtualSensorType, capabilities);
    const added = picked.filter((capability) => !this.getCapabilities(sensorId).includes(capability));
    this.updateCapabilities(sensorId, picked);

    // a capability turned on again keeps the value it had
    const start = virtualSensorStartState(record.type as VirtualSensorType, added);
    const missing = Object.fromEntries(Object.entries(start).filter(([property]) => this.getPropertyValue(sensorId, property) === undefined));
    if (Object.keys(missing).length > 0) this.updatePropertyValues(sensorId, missing);
  }

  public setVirtualKind(sensorId: string, kind: string): void {
    const record = this.getVirtualRecord(sensorId);
    if (!this.applyVirtualKind(record, kind)) return;
    this.persistRecord(sensorId, () => {});
    this.announcePropertySpecs(record);
    this.updatePropertyValues(sensorId, { [virtualKindProperty(record.type)]: kind });
  }

  public setVirtualSources(sensorId: string, sources: string[]): void {
    const record = this.getVirtualRecord(sensorId);
    if (!this.applyVirtualSources(record, sources)) return;
    this.persistRecord(sensorId, () => {});
    this.announcePropertySpecs(record);

    const names = this.virtualSources(record);
    if (names.length > 0 && !names.includes(String(this.getPropertyValue(sensorId, MediaPlayerProperty.Source)))) {
      this.updatePropertyValues(sensorId, { [MediaPlayerProperty.Source]: names[0] });
    }
  }

  public setVirtualDevice(sensorId: string, deviceId: string | null): void {
    const record = this.getVirtualRecord(sensorId);
    this.moveToVirtualDevice([record], deviceId ? this.getVirtualDevice(deviceId)._id : undefined);
  }

  public async deleteDevice(deviceId: string): Promise<void> {
    for (const member of this.getDeviceMembers(deviceId)) await this.deleteSensor(member._id);
  }

  public toStoredData(record: DBSensor): StoredSensorData {
    const runtime = this.runtime.get(record._id);
    const deviceState = this.deviceStateFor(record);
    return {
      id: record._id,
      type: record.type,
      name: record.name,
      displayName: deviceState.displayName,
      shortName: deviceState.shortName,
      device: deviceState.device,
      primary: deviceState.primary,
      nativeId: record.nativeId,
      pluginId: record.pluginInfo.id,
      assignedCameraIds: [...record.assignedCameraIds],
      use: this.uses.get(record._id),
      boundCameraId: record.boundCameraId,
      roomId: sensorRoomId(record),
      exposed: record.exposed,
      address: record.address,
      sourceState: this.sourceStateOf(record),
      connected: this.runtime.has(record._id),
      properties: this.getAllPropertyValues(record._id),
      capabilities: runtime?.capabilities ?? record.capabilities ?? [],
      propertySpecs: resolvePropertySpecs(record.type, record.propertySpecs),
      propertySpecOverrides: record.propertySpecs,
      requiresFrames: runtime?.requiresFrames ?? false,
      modelSpec: runtime?.modelSpec,
    };
  }

  public displayNameOf(record: DBSensor): string {
    return this.deviceStateFor(record).displayName;
  }

  public coordinatorFor(cameraId: string): Promisify<DetectionCoordinatorInterface> {
    let coordinator = this.coordinators.get(cameraId);
    if (!coordinator) {
      const ns = NamespaceManager.frameWorkerDetectionNamespaces(cameraId);
      coordinator = this.proxy.createProxy<DetectionCoordinatorInterface>(ns.detectionRpc);
      this.coordinators.set(cameraId, coordinator);
    }
    return coordinator;
  }

  private deriveCameraNativeId(sensor: SensorJSON, options?: RegisterSensorOptions): void {
    // a Go plugin on sdk 1.4.4 or older re-registers camera sensors without the nativeId the sdk derived on add
    if (options?.assignCameraId) sensor.nativeId ??= `${options.assignCameraId}:${sensor.type}:${sensor.name}`;
  }

  private validateContract(sensor: SensorJSON, pluginId: string, options?: RegisterSensorOptions): void {
    if (!isKnownSensorType(sensor.type)) throw new Error(`Sensor type "${sensor.type}" needs a newer camera.ui`);
    if (pluginId === VIRTUAL_SENSOR_OWNER_ID) return;

    const contract = this.getPluginContract(pluginId);
    if (!contract) return;

    if (!contract.provides.includes(sensor.type)) {
      throw new Error(`Plugin "${pluginId}" cannot provide sensor type "${sensor.type}" - not declared in contract.provides`);
    }

    if (options?.assignCameraId) {
      const camera = this.dbs.camerasDB.get(options.assignCameraId);
      const isOwnCamera = camera?.pluginInfo?.id === pluginId;
      if (!isOwnCamera && !canProvideSensorsToAnyCameras(contract)) {
        throw new Error(`Plugin "${pluginId}" cannot provide sensors to cameras it didn't create. Role "${contract.role}" only allows providing sensors to own cameras.`);
      }
    } else if (!canProvideSensorsToAnyCameras(contract) && !hasInterface(contract, PluginInterface.SensorDiscovery)) {
      throw new Error(`Plugin "${pluginId}" cannot register standalone sensors. Role "${contract.role}" only allows sensors on own cameras.`);
    }
  }

  private applyMembership(record: DBSensor, membership: SensorMembership): (string | undefined)[] {
    if (record.boundCameraId) {
      this.logger.debug(`Sensor "${record.name}" belongs to its camera, the device it reports is ignored`);
      return [];
    }
    const previous = record.deviceId;
    const device = membership.device ? this.resolveDevice(record.pluginInfo, sanitizeDeviceInfo(membership.device)) : undefined;
    record.deviceId = device?._id;
    record.primary = device ? membership.primary : undefined;
    return [previous, device?._id];
  }

  private resolveDevice(pluginInfo: DBSensor['pluginInfo'], info: DeviceInfo): DBSensorDevice {
    const device = this.findDevice(pluginInfo.id, info.id);
    if (!device) {
      const now = Date.now();
      const created: DBSensorDevice = {
        _id: randomUUID(),
        pluginInfo: { ...pluginInfo },
        nativeId: info.id,
        // a go plugin sends an unset name as an empty string
        name: info.name || info.id,
        manufacturer: info.manufacturer,
        model: info.model,
        firmware: info.firmware,
        serialNumber: info.serialNumber,
        createdAt: now,
        updatedAt: now,
      };
      this.devices.set(created._id, created);
      this.persistDevice(created);
      this.logger.debug(`Sensor device created: "${created.name}" of plugin "${pluginInfo.id}"`);
      return created;
    }

    // sensors of one device report different subsets, a field one leaves out keeps what another reported
    const reported: DBSensorDevice = {
      ...device,
      name: info.name || device.name,
      manufacturer: info.manufacturer ?? device.manufacturer,
      model: info.model ?? device.model,
      firmware: info.firmware ?? device.firmware,
      serialNumber: info.serialNumber ?? device.serialNumber,
    };
    if (!isEqual(reported, device)) {
      Object.assign(device, reported);
      this.persistDevice(device);
    }
    return device;
  }

  private applyPropertySpecs(record: DBSensor, overrides: Record<string, PropertySpecOverride>): boolean {
    const sanitized = sanitizePropertySpecs(record.type, overrides, (message) => this.logger.warn(`Sensor "${record.displayName ?? record.name}": ${message}`));
    const next = Object.keys(sanitized).length > 0 ? sanitized : undefined;
    if (isEqual(record.propertySpecs, next)) return false;
    record.propertySpecs = next;
    return true;
  }

  private deviceStateFor(record: DBSensor): SensorDeviceState {
    const device = record.deviceId ? this.devices.get(record.deviceId) : undefined;
    return composeDeviceState(record, device, device && pickPrimary(this.getDeviceMembers(device._id))?._id);
  }

  private settleDevices(sensorIds: string[], deviceIds: (string | undefined)[]): void {
    const affected = new Set(sensorIds);
    for (const deviceId of new Set(deviceIds)) {
      if (!deviceId) continue;
      const members = this.getDeviceMembers(deviceId);
      if (members.length === 0) this.removeDevice(deviceId);
      for (const member of members) affected.add(member._id);
    }
    this.syncDeviceStates(affected);
  }

  private syncDeviceStates(sensorIds: Iterable<string>): void {
    for (const sensorId of sensorIds) {
      const record = this.records.get(sensorId);
      if (!record) continue;
      const state = this.deviceStateFor(record);
      const previous = this.deviceStates.get(sensorId);
      this.deviceStates.set(sensorId, state);
      if (previous && !isEqual(previous, state)) this.announceDeviceState(record, state, previous);
    }
  }

  private removeDevice(deviceId: string): void {
    const device = this.devices.get(deviceId);
    if (!device) return;
    this.devices.delete(deviceId);
    this.dbs.sensorDevicesDB.remove(deviceId).catch((error: unknown) => this.logger.warn(`Failed to remove sensor device ${deviceId}:`, error));
    this.logger.debug(`Sensor device removed: "${device.displayName ?? device.name}"`);
  }

  private persistDevice(device: DBSensorDevice): void {
    device.updatedAt = Date.now();
    this.dbs.sensorDevicesDB.put(device._id, device).catch((error: unknown) => this.logger.warn(`Failed to persist sensor device ${device._id}:`, error));
  }

  private assertMayCreate(sensor: SensorJSON, pluginId: string, options?: RegisterSensorOptions): void {
    if (options?.assignCameraId || pluginId === VIRTUAL_SENSOR_OWNER_ID) return;
    throw new Error(`Standalone sensor "${sensor.name}" of plugin "${pluginId}" has no record, it has to be adopted first`);
  }

  private reconcile(sensor: SensorJSON, pluginId: string): DBSensor | undefined {
    for (const record of this.records.values()) {
      if (record.pluginInfo.id !== pluginId) continue;
      if (sensor.nativeId && record.nativeId) {
        if (record.nativeId === sensor.nativeId) return record;
        continue;
      }
      // eslint-disable-next-line @typescript-eslint/no-unsafe-enum-comparison
      if (record.type === sensor.type && record.name === sensor.name) return record;
    }
    return this.adoptFromFormerPlugin(sensor, pluginId);
  }

  private adoptFromFormerPlugin(sensor: SensorJSON, pluginId: string): DBSensor | undefined {
    const owner = this.getPluginContract(pluginId)?.name;
    if (!owner || !sensor.nativeId) return undefined;

    for (const record of this.records.values()) {
      if (record.nativeId !== sensor.nativeId || record.pluginInfo.name !== owner || this.pluginRecordExists(record.pluginInfo.id)) continue;
      this.logger.debug(`Sensor "${record.displayName ?? record.name}" moves from the removed plugin id "${record.pluginInfo.id}" to "${pluginId}"`);
      record.pluginInfo = { id: pluginId, name: owner };
      return record;
    }
    return undefined;
  }

  private pluginRecordExists(pluginId: string): boolean {
    return pluginId === VIRTUAL_SENSOR_OWNER_ID || this.dbs.pluginsDB.get(pluginId) !== undefined;
  }

  private disconnectSensor(sensorId: string): void {
    const record = this.records.get(sensorId);
    this.runtime.delete(sensorId);
    this.uses.delete(sensorId);

    // propertyValues stay as last-known state, the entity outlives the plugin
    if (record) {
      this.announceConnected(record, false);
      for (const cameraId of record.assignedCameraIds) {
        this.enqueue(cameraId, () => this.removeSensorFromCoordinator(sensorId, cameraId));
      }
    }
  }

  public async syncCameraProviders(cameraId: string): Promise<void> {
    for (const record of this.records.values()) {
      if (!record.assignedCameraIds.includes(cameraId) || !this.runtime.has(record._id)) continue;
      this.announceUse(record);
      await this.enqueue(cameraId, () => this.pushSensorToCoordinator(record, cameraId));
      this.resyncOtherCameras(record, cameraId);
    }
  }

  public async reconcileCamera(cameraId: string, maxRetries = 1): Promise<void> {
    for (const record of this.records.values()) {
      if (!record.assignedCameraIds.includes(cameraId) || !this.runtime.has(record._id)) continue;

      const role = this.coordinatorRole(record, cameraId);
      if (!role) continue;

      for (let attempt = 1; attempt <= maxRetries; attempt++) {
        try {
          await this.coordinatorFor(cameraId).onSensorAdded(this.coordinatorInfoFor(record, cameraId, role));
          break;
        } catch (error) {
          if (attempt < maxRetries) {
            this.logger.debug(`Re-sync sensor ${record._id} failed (attempt ${attempt}/${maxRetries}), retrying...`);
            await new Promise((resolve) => setTimeout(resolve, 2000));
          } else {
            this.logger.warn(`Failed to re-sync sensor ${record._id} to coordinator:`, error);
          }
        }
      }
    }

    // replay triggers still in trigger state, a contact open during the crash would be lost
    const settings = this.context.cameraDetectionSettings(cameraId);
    for (const sensorId of settings?.triggers ?? []) {
      const record = this.records.get(sensorId);
      if (!record || !this.runtime.has(sensorId)) continue;

      // a ring is a moment, replaying it would ring again on every restart
      const trigger = SENSOR_TYPE_CONFIG[record.type]?.cascadeTrigger;
      if (!trigger?.sustained) continue;

      const currentValue = this.propertyValues.get(`${sensorId}:${trigger.property}`);
      if (!trigger.values.includes(currentValue)) continue;

      try {
        await this.coordinatorFor(cameraId).reportSensorTrigger(sensorId, trigger.triggerType, 'activate', trigger.sustained, settings?.timeout ?? 0);
      } catch (error) {
        this.logger.warn(`Failed to re-sync cascade trigger for sensor ${sensorId}:`, error);
      }
    }
  }

  private async loadRecords(): Promise<void> {
    for (const { key, value } of this.dbs.sensorDevicesDB.getRange()) {
      this.devices.set(String(key), value);
    }

    for (const { key, value } of this.dbs.sensorsDB.getRange()) {
      const record = value;
      if (!isKnownSensorType(record.type)) {
        this.logger.warn(`Sensor "${record.displayName ?? record.name}" has the type "${record.type}", which needs a newer camera.ui; it stays saved but inactive`);
        continue;
      }
      this.records.set(String(key), record);
      this.seedPropertyValues(record._id, record.state ?? {});

      if (record.pluginInfo.id === VIRTUAL_SENSOR_OWNER_ID) {
        this.runtime.set(record._id, { capabilities: [...(record.capabilities ?? VIRTUAL_SENSOR_CAPABILITIES[record.type as VirtualSensorType]?.defaults ?? [])] });
        await registerVirtualSensorHost(this, record._id, record.type);
      }

      this.announceAdded(record);
    }
    this.syncDeviceStates(this.records.keys());
  }

  private async discardRecord(record: DBSensor, reason: string): Promise<void> {
    if (this.runtime.has(record._id)) this.disconnectSensor(record._id);
    await this.deleteSensor(record._id).catch((error: unknown) => this.logger.warn(`Failed to delete sensor "${record.displayName ?? record.name}" ${reason}:`, error));
  }

  private async sweepOrphanedRecords(): Promise<void> {
    for (const record of Array.from(this.records.values())) {
      if (!record.boundCameraId || this.dbs.camerasDB.get(record.boundCameraId)) continue;
      await this.discardRecord(record, 'of a removed camera');
    }

    for (const record of Array.from(this.records.values())) {
      if (!record.nativeId || this.pluginRecordExists(record.pluginInfo.id)) continue;
      const successor = Array.from(this.records.values()).some(
        (other) =>
          other !== record && other.nativeId === record.nativeId && other.pluginInfo.name === record.pluginInfo.name && this.pluginRecordExists(other.pluginInfo.id),
      );
      if (!successor) continue;
      await this.discardRecord(record, 'left behind by a reinstall');
    }

    for (const deviceId of Array.from(this.devices.keys())) {
      if (this.getDeviceMembers(deviceId).length === 0) this.removeDevice(deviceId);
    }
  }

  private async pushSensorToCoordinator(record: DBSensor, cameraId: string): Promise<void> {
    // no worker: the call would sit in no-responder retries, reconcileCamera replays on start
    if (!this.hasFrameWorker(cameraId)) return;

    try {
      const role = this.coordinatorRole(record, cameraId);
      if (!role) {
        await this.coordinatorFor(cameraId).onSensorRemoved(record._id);
        return;
      }
      await this.coordinatorFor(cameraId).onSensorAdded(this.coordinatorInfoFor(record, cameraId, role));
    } catch {
      // worker not running, reconcileCamera replays on start
    }
  }

  private async removeSensorFromCoordinator(sensorId: string, cameraId: string): Promise<void> {
    if (!this.hasFrameWorker(cameraId)) return;

    try {
      await this.coordinatorFor(cameraId).onSensorRemoved(sensorId);
    } catch {
      // worker not running
    }
  }

  private coordinatorInfoFor(record: DBSensor, cameraId: string, role: CoordinatorSensorRole): CoordinatorSensorInfo {
    const runtime = this.runtime.get(record._id);
    return {
      pluginId: record.pluginInfo.id,
      sensorId: record._id,
      sensorType: this.coordinatorSensorType(record, cameraId),
      capabilities: [...(runtime?.capabilities ?? [])],
      requiresFrames: runtime?.requiresFrames ?? false,
      modelSpec: runtime?.modelSpec,
      role,
    };
  }

  private coordinatorRole(record: DBSensor, cameraId: string): CoordinatorSensorRole | undefined {
    if (this.feedsCamera(record, cameraId)) return 'feeding';
    if (!DETECTION_SENSOR_TYPES.has(record.type) || this.runtime.get(record._id)?.requiresFrames !== false) return undefined;
    // a detector no camera takes as source keeps its own state, otherwise that camera writes it
    if (!record.assignedCameraIds.some((id) => this.feedsCamera(record, id))) return 'bystander';
    return record.type === SensorType.Object ? 'witness' : undefined;
  }

  private resyncOtherCameras(record: DBSensor, cameraId: string): void {
    if (!DETECTION_SENSOR_TYPES.has(record.type) || !this.runtime.has(record._id)) return;
    // the role of a detector depends on all of its cameras
    for (const otherId of record.assignedCameraIds) {
      if (otherId !== cameraId) this.enqueue(otherId, () => this.pushSensorToCoordinator(record, otherId));
    }
  }

  private coordinatorSensorType(record: DBSensor, cameraId: string): SensorType {
    const assignments = this.dbs.camerasDB.get(cameraId)?.assignments;
    if (record.type !== SensorType.Object || isSensorInUse(assignments, record.type, record._id)) return record.type;
    return assignments?.objectAssist?.id === record.pluginInfo.id ? SensorType.ObjectAssist : record.type;
  }

  private useOf(record: DBSensor): SensorUse {
    const used = record.assignedCameraIds.some((cameraId) => this.feedsCamera(record, cameraId));
    const current = this.uses.get(record._id);
    if (current?.used === used) return current;
    const use = { used, run: this.useRun, seq: ++this.useSeq };
    this.uses.set(record._id, use);
    return use;
  }

  private announceUse(record: DBSensor): void {
    if (!this.runtime.has(record._id)) return;
    const current = this.uses.get(record._id);
    const use = this.useOf(record);
    if (use === current) return;
    this.broadcast(record, { type: 'sensor:use:changed', data: { sensorId: record._id, pluginId: record.pluginInfo.id, use } });
  }

  private feedsCamera(record: DBSensor, cameraId: string): boolean {
    const assignments = this.dbs.camerasDB.get(cameraId)?.assignments;
    return isSourceFor(assignments, { id: record._id, type: record.type, pluginId: record.pluginInfo.id });
  }

  private boundCameraOnline(record: DBSensor): boolean {
    if (!record.boundCameraId || record.pluginInfo.id === VIRTUAL_SENSOR_OWNER_ID) return true;
    return inject('api').getCamera(record.boundCameraId)?.connected === true;
  }

  private announceSource(record: DBSensor, sourceState = this.sourceStateOf(record)): void {
    this.broadcast(record, { type: 'sensor:source:changed', data: { sensorId: record._id, sensorType: record.type, sourceState, address: record.address } });
    emitInternalEvent('sensor:source:changed', {
      sensorId: record._id,
      sensorType: String(record.type),
      sensorName: record.name,
      assignedCameraIds: [...record.assignedCameraIds],
      sourceState,
    });
  }

  private hasFrameWorker(cameraId: string): boolean {
    return inject('api').getCamera(cameraId)?.frameWorkerConnected === true;
  }

  private enqueue<T>(cameraId: string, fn: () => Promise<T>): Promise<T> {
    const queue = this.operationQueues.get(cameraId) ?? Promise.resolve();
    const op = queue.then(fn, fn);
    this.operationQueues.set(
      cameraId,
      op.then(
        () => {},
        () => {},
      ),
    );
    return op;
  }

  private announceAdded(record: DBSensor): void {
    const data = this.toStoredData(record);
    this.broadcast(record, { type: 'sensor:added', data: addedSensor(data) });

    emitInternalEvent('sensor:added', {
      sensorId: record._id,
      sensorType: String(record.type),
      sensorName: record.name,
      assignedCameraIds: [...record.assignedCameraIds],
      connected: data.connected,
    });
  }

  private announceDeleted(record: DBSensor): void {
    this.broadcast(record, { type: 'sensor:deleted', data: { sensorId: record._id, sensorType: record.type } });

    emitInternalEvent('sensor:deleted', {
      sensorId: record._id,
      sensorType: String(record.type),
      sensorName: record.name,
      assignedCameraIds: [...record.assignedCameraIds],
    });
  }

  private announceConnected(record: DBSensor, connected: boolean): void {
    this.broadcast(record, {
      type: 'sensor:connected:changed',
      data: { sensorId: record._id, sensorType: record.type, connected, assignedCameraIds: [...record.assignedCameraIds] },
    });

    emitInternalEvent('sensor:connected:changed', {
      sensorId: record._id,
      sensorType: String(record.type),
      sensorName: record.name,
      assignedCameraIds: [...record.assignedCameraIds],
      connected,
    });
  }

  private announceAssignment(record: DBSensor, cameraId: string, assigned: boolean): void {
    const others = record.assignedCameraIds.filter((id) => id !== cameraId);
    const before = { ...record, assignedCameraIds: assigned ? others : [...others, cameraId] };
    this.broadcast(record, { type: 'sensor:assignment:changed', data: { sensorId: record._id, sensorType: record.type, cameraId, assigned } }, before);

    emitInternalEvent('sensor:assignment:changed', {
      sensorId: record._id,
      sensorType: String(record.type),
      sensorName: record.name,
      assignedCameraIds: [...record.assignedCameraIds],
    });
  }

  private announceDeviceState(record: DBSensor, state: SensorDeviceState, previous: SensorDeviceState): void {
    const assignedCameraIds = [...record.assignedCameraIds];
    this.broadcast(record, { type: 'sensor:device:changed', data: { sensorId: record._id, sensorType: record.type, deviceState: state } });
    emitInternalEvent('sensor:device:changed', { sensorId: record._id, sensorType: String(record.type), assignedCameraIds, deviceState: state });

    // consumers that know no devices follow the full name
    if (state.displayName === previous.displayName) return;
    this.publishSensorEvent(record._id, { type: 'sensor:displayName:changed', data: { sensorId: record._id, displayName: state.displayName } });
    emitInternalEvent('sensor:displayName:changed', { sensorId: record._id, sensorType: String(record.type), assignedCameraIds, displayName: state.displayName });
  }

  private announcePropertySpecs(record: DBSensor): void {
    const propertySpecs = resolvePropertySpecs(record.type, record.propertySpecs);
    this.broadcast(record, { type: 'sensor:specs:changed', data: { sensorId: record._id, sensorType: record.type, propertySpecs } });
    emitInternalEvent('sensor:specs:changed', { sensorId: record._id, sensorType: String(record.type), assignedCameraIds: [...record.assignedCameraIds], propertySpecs });
  }

  private async autoEnableDoorbellTrigger(record: DBSensor, cameraId: string): Promise<void> {
    if (record.type !== SensorType.Doorbell) return;
    const camera = this.dbs.camerasDB.get(cameraId);
    if (!camera || camera.detectionSettings.sensor.triggers.includes(record._id)) return;

    const camerasService = new CamerasService();
    await camerasService.patchCameraByName(camera.name, {
      detectionSettings: { sensor: { triggers: [...camera.detectionSettings.sensor.triggers, record._id] } },
    });
    this.logger.debug(`Doorbell sensor "${record.displayName ?? record.name}" enabled as detection trigger for camera "${camera.name}"`);
  }

  private settleSlots(cameraId: string, arrived: DBSensor[], removed: DBSensor[]): void {
    new CamerasService()
      .settleSensorSlots(cameraId, arrived, removed)
      .catch((error: unknown) => this.logger.warn('Failed to settle the sensor slots of a camera:', error));
  }

  private pushCapabilitiesToCoordinators(sensorId: string, capabilities: string[]): void {
    const record = this.records.get(sensorId);
    if (!record) return;
    for (const cameraId of record.assignedCameraIds) {
      this.coordinatorFor(cameraId)
        .onSensorCapabilitiesChanged(sensorId, capabilities)
        .catch(() => {});
    }
  }

  private seedPropertyValues(sensorId: string, properties: Record<string, unknown>): void {
    for (const [key, value] of Object.entries(properties)) {
      this.propertyValues.set(`${sensorId}:${key}`, value);
    }
  }

  private pickVirtualCapabilities(type: VirtualSensorType, picked: string[] | undefined): string[] {
    const offer = VIRTUAL_SENSOR_CAPABILITIES[type];
    if (!picked) return [...(offer?.defaults ?? [])];

    const unknown = picked.filter((capability) => !offer?.offered.includes(capability));
    if (unknown.length > 0) throw new Error(`A virtual ${type} sensor can't have ${unknown.join(', ')}`);
    return [...new Set(picked)];
  }

  private applyVirtualSources(record: DBSensor, sources: string[]): boolean {
    if (record.type !== SensorType.MediaPlayer) throw new Error(`A virtual ${record.type} sensor has no inputs`);
    const names = [...new Set(sources.map((source) => source.trim()).filter(Boolean))];
    const choices = names.map((name) => ({ value: name, label: name }));
    return this.applyVirtualSpec(record, MediaPlayerProperty.Source, choices.length > 0 ? { choices } : undefined);
  }

  private applyVirtualKind(record: DBSensor, kind: string): boolean {
    const property = virtualKindProperty(record.type);
    if (!Object.values(SENSOR_PROPERTY_SPECS[record.type]?.[property]?.values ?? {}).includes(kind)) {
      throw new Error(`A virtual ${record.type} sensor can't be a ${kind}`);
    }
    // the one value left is what Home Assistant and MQTT take as the device class
    return this.applyVirtualSpec(record, property, { values: [kind] });
  }

  private applyVirtualSpec(record: DBSensor, property: string, spec: PropertySpecOverride | undefined): boolean {
    const others = Object.entries(record.propertySpecs ?? {}).filter(([key]) => key !== property);
    return this.applyPropertySpecs(record, Object.fromEntries(spec ? [...others, [property, spec]] : others));
  }

  private virtualSources(record: DBSensor): string[] {
    return (record.propertySpecs?.[MediaPlayerProperty.Source]?.choices ?? []).map((choice) => String(choice.value));
  }

  private getVirtualRecord(sensorId: string): DBSensor {
    const record = this.records.get(sensorId);
    if (!record) throw new Error(`Sensor ${sensorId} not found`);
    if (record.pluginInfo.id !== VIRTUAL_SENSOR_OWNER_ID) throw new Error(`Sensor "${record.displayName ?? record.name}" is not virtual, its plugin sets its device`);
    return record;
  }

  private getVirtualDevice(deviceId: string): DBSensorDevice {
    const device = this.devices.get(deviceId);
    if (!device) throw new Error(`Sensor device ${deviceId} not found`);
    if (device.pluginInfo?.id !== VIRTUAL_SENSOR_OWNER_ID)
      throw new Error(`Sensor device "${device.displayName ?? device.name}" belongs to a plugin, only virtual sensors can join it`);
    return device;
  }

  private moveToVirtualDevice(records: DBSensor[], deviceId: string | undefined): void {
    const previous = records.map((record) => record.deviceId);
    for (const record of records) {
      this.persistRecord(record._id, (stored) => {
        stored.deviceId = deviceId;
        // every member is marked, so the lead goes by type and age as on plugin devices
        stored.primary = deviceId ? true : undefined;
      });
    }
    this.settleDevices(
      records.map((record) => record._id),
      [...previous, deviceId],
    );
  }

  private appendHistory(sensorId: string, delta: Record<string, unknown>): void {
    const now = Date.now();
    let appended = false;

    for (const [property, value] of Object.entries(delta)) {
      if (value !== null && typeof value !== 'string' && typeof value !== 'number' && typeof value !== 'boolean') continue;

      const coalesceKey = `${sensorId}:${property}`;
      const previous = this.historyLastEntry.get(coalesceKey);
      if (previous && now - previous.timestamp < HISTORY_COALESCE_MS) {
        this.dbs.sensorHistoryDB.remove(previous.key).catch(() => {});
      }

      const key = `${sensorId}:${String(now).padStart(15, '0')}:${property}`;
      this.dbs.sensorHistoryDB.put(key, { sensorId, property, value, timestamp: now }).catch(() => {});
      this.historyLastEntry.set(coalesceKey, { key, timestamp: now });
      appended = true;
    }

    if (appended && ++this.historyWrites % 50 === 0) {
      this.pruneHistory(sensorId, HISTORY_MAX_ENTRIES);
    }
  }

  public getHistory(sensorId: string, limit = 200): { property: string; value: unknown; timestamp: number }[] {
    const entries: { property: string; value: unknown; timestamp: number }[] = [];
    // a reverse range starts at `start`, so start is the high bound
    for (const { value } of this.dbs.sensorHistoryDB.getRange({ start: `${sensorId};`, end: `${sensorId}:`, reverse: true, limit })) {
      entries.push({ property: value.property, value: value.value, timestamp: value.timestamp });
    }
    return entries;
  }

  @RPCMethod
  public getSensorHistory(sensorIds: string[], from: number, to: number): DBSensorHistoryEntry[] {
    const entries: DBSensorHistoryEntry[] = [];

    for (const sensorId of sensorIds) {
      for (const { value } of this.dbs.sensorHistoryDB.getRange({ start: `${sensorId}:${stamp(from)}`, end: `${sensorId}:${stamp(to)};`, limit: 500 })) {
        entries.push(value);
      }

      const before: DBSensorHistoryEntry[] = [];
      for (const { value } of this.dbs.sensorHistoryDB.getRange({ start: `${sensorId}:${stamp(from)}`, end: `${sensorId}:`, reverse: true, limit: 200 })) {
        if (before.some((entry) => entry.property === value.property)) continue;
        before.push(value);
      }

      entries.push(...before);
    }

    return entries.sort((a, b) => a.timestamp - b.timestamp);
  }

  private pruneHistory(sensorId: string, keep: number): void {
    const keys: string[] = [];
    for (const { key } of this.dbs.sensorHistoryDB.getRange({ start: `${sensorId};`, end: `${sensorId}:`, reverse: true })) {
      keys.push(String(key));
    }
    for (const key of keys.slice(keep)) {
      this.dbs.sensorHistoryDB.remove(key).catch(() => {});
    }
  }

  private announceRoom(record: DBSensor, before?: PlacedSensor): void {
    this.broadcast(record, { type: 'sensor:room:changed', data: { sensorId: record._id, roomId: sensorRoomId(record) } }, before);
    emitInternalEvent('sensor:room:changed', { sensorId: record._id, sensorType: String(record.type), assignedCameraIds: [...record.assignedCameraIds] });
  }

  private persistRecord(sensorId: string, mutate: (record: DBSensor) => void): void {
    const record = this.records.get(sensorId);
    if (!record) return;

    mutate(record);
    record.updatedAt = Date.now();
    this.dbs.sensorsDB.put(record._id, record).catch((error) => {
      this.logger.warn(`Failed to persist sensor ${sensorId}:`, error);
    });
  }

  private canPluginAccessSensor(sensor: StoredSensorData, requestingPluginId?: string): boolean {
    if (!requestingPluginId) return true;
    if (sensor.pluginId === requestingPluginId) return true;
    const contract = this.getPluginContract(requestingPluginId);
    return contract?.consumes.includes(sensor.type) ?? false;
  }

  private getPluginContract(pluginId: string): PluginContract | undefined {
    return this.pluginsService.getPluginById(pluginId)?.contract;
  }

  private broadcast(record: DBSensor, event: SensorEventMessage, before?: PlacedSensor): void {
    this.safePublish(NamespaceManager.sensorRegistryNamespaces().sensorsSubject, event);

    const relays = tryInject('relayRegistry');
    const listeners = relays?.listeners(SENSOR_REGISTRY_FEED) ?? [];
    if (listeners.length) {
      const sensor = this.toStoredData(record);
      for (const { subject, access } of listeners) {
        const shown = shownSensorEvent(access, event, sensor, before);
        if (shown) this.safePublish(subject, shown);
      }
    }
    if (before) relays?.recheckSubscriptions();
  }

  private publishValue(record: DBSensor | undefined, subject: string, event: { type: string; data: unknown }): void {
    this.safePublish(subject, event);
    if (!record) return;
    for (const { subject: feed, access } of tryInject('relayRegistry')?.listeners(SENSOR_VALUE_FEED) ?? []) {
      if (readsSensor(access, record)) this.safePublish(feed, event);
    }
  }

  private publishSensorEvent(sensorId: string, event: { type: string; data: unknown }): void {
    const ns = NamespaceManager.sensorEventNamespaces(sensorId);
    const property = event.type === 'property:changed' ? (event.data as { property: string }).property : undefined;
    const tickRate = property !== undefined && TICK_RATE_PROPERTIES.has(property);
    if (tickRate && this.watchesPrivateCamera(sensorId)) return;
    const record = this.records.get(sensorId);
    const isPrivate = record && property !== undefined && isDetectionProperty(property) && privateSince(record) !== undefined;
    if (isPrivate) this.safePublish(ns.sensorPrivateSubject, event);
    else this.publishValue(record, ns.sensorSubject, event);
    if (tickRate) return;
    this.safePublish(ns.sensorStateSubject, event);
  }

  private republishDetections(cameraId: string): void {
    for (const record of this.records.values()) {
      if (!record.assignedCameraIds.includes(cameraId)) continue;
      const state = this.getSensor(record._id)?.getState();
      if (!state) continue;

      const ns = NamespaceManager.sensorEventNamespaces(record._id);
      const shown = forViewer(record, state).properties;
      const events = (properties: Record<string, unknown>) =>
        Object.entries(properties)
          .filter(([property]) => isDetectionProperty(property))
          .map(([property, value]) => ({ type: 'property:changed', data: { sensorId: record._id, sensorType: record.type, property, value, timestamp: Date.now() } }));
      for (const event of events(shown)) this.publishValue(record, ns.sensorSubject, event);
      if (shown === state.properties) continue;
      for (const event of events(state.properties)) this.safePublish(ns.sensorPrivateSubject, event);
    }
  }

  private watchesPrivateCamera(sensorId: string): boolean {
    const api = inject('api');
    return this.records.get(sensorId)?.assignedCameraIds.some((cameraId) => api.getCamera(cameraId)?.privacy.enabled) ?? false;
  }

  private safePublish<T>(subject: string, data: T): void {
    if (!this.proxy.isConnected) return;
    this.proxy.publish(subject, data).catch(() => {});
  }
}
