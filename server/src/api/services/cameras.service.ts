import { isEqual, mergeWith } from '@camera.ui/common/utils';
import { canCreateCameras, isHub, PluginRole, SensorType } from '@camera.ui/sdk';

import { accessChanged } from '../../access/effective.js';
import { forgetInScopes } from '../../access/scopes.js';
import { forgetAllSourceStreams, forgetSourceStream, getSourceCodecInfo } from '../../camera/codecCache.js';
import { settlePauses } from '../../camera/pauses.js';
import { inject, tryInject } from '../../container.js';
import { applySensorUse, sensorSlot } from '../../sensors/slots.js';
import {
  DETECTION_SENSOR_TYPES,
  getMultiProviderTypes,
  getSingleProviderTypes,
  getValidSensorTypes,
  MULTI_PROVIDER_TYPES,
  SENSOR_TYPE_CONFIG,
  VIRTUAL_SENSOR_OWNER_ID,
} from '../../sensors/types.js';
import {
  activeSources,
  createSourceName,
  generatedSourceUrls,
  go2rtcStreamUrls,
  isActiveSource,
  isPluginServed,
  normalizeCameraName,
  onvifExportPort,
  sharesPairing,
  streamNames,
} from '../../utils/camera.js';
import { isMainSource } from '../schemas/cameras.schema.js';
import { validationText } from '../schemas/validation.js';
import { FloorPlanService } from './floorplan.service.js';
import { PluginsService } from './plugins.service.js';
import { RoomsService } from './rooms.service.js';
import { checkOnvifExportPort } from './settings.service.js';
import { UsersService } from './users.service.js';

import type {
  AssignedPlugin,
  Camera,
  CameraInput,
  CameraZones,
  Go2RtcRTSPSource,
  Go2RtcSnapshotSource,
  Go2RtcWSSource,
  PluginContract,
  ProbeConfig,
  StreamingRole,
} from '@camera.ui/sdk';
import type { CameraInputSettings } from '@camera.ui/sdk/internal';
import type { CameraUiAPI } from '../../api.js';
import type { Go2RtcApi } from '../../go2rtc/api/index.js';
import type { Go2RtcState } from '../../go2rtc/state.js';
import type { CreateStreamData, Go2RTCProbe } from '../../go2rtc/types.js';
import type { SlotEntry } from '../../sensors/slots.js';
import type { ConfigService } from '../../services/config/index.js';
import type { DeepPartial } from '../../types.js';
import type { Database } from '../database/index.js';
import type { DBCamera, DBSensor } from '../database/types.js';

const VALID_SENSOR_TYPES: (SensorType | 'cameraController' | 'hub')[] = [...getValidSensorTypes(), 'cameraController', 'hub'];
const MULTI_PROVIDER_ASSIGNMENT_TYPES = new Set<string>([...getMultiProviderTypes(), 'hub']);

const DEFAULT_EXTENSION_PLUGINS = ['@camera.ui/camera-ui-nvr'];

const PIP_ROLES: StreamingRole[] = ['low-resolution', 'mid-resolution', 'high-resolution'];

const pluginSourceTimeoutSeconds = 60;
const pluginSourceHandshakeTimeoutSeconds = 15;

const cameraTurns = new Map<string, Promise<void>>();

function withSourceTransportDefaults<T extends { urls: string[]; timeout?: number; handshakeTimeout?: number }>(source: T): T {
  if (!isPluginServed(source)) return source;
  return {
    ...source,
    timeout: source.timeout ?? pluginSourceTimeoutSeconds,
    handshakeTimeout: source.handshakeTimeout ?? pluginSourceHandshakeTimeoutSeconds,
  };
}

function inTurn<T>(cameraId: string, change: () => Promise<T>): Promise<T> {
  const turn = (cameraTurns.get(cameraId) ?? Promise.resolve()).then(change);
  const done = turn.then(
    () => undefined,
    () => undefined,
  );
  cameraTurns.set(cameraId, done);
  done.then(() => {
    if (cameraTurns.get(cameraId) === done) cameraTurns.delete(cameraId);
  });
  return turn;
}

function mergeSources(before: CameraInputSettings[], sources: CameraInputSettings[]): CameraInputSettings[] {
  return sources.map((source) => {
    const known = before.find((s) => s.name === source.name);
    const merged: CameraInputSettings = known ? { ...known, ...source, _id: known._id ?? source._id, name: known.name } : source;
    const offered = known ?? before.find((s) => s.role === source.role);
    const { unavailable: _unavailable, ...rest } = merged;
    return withSourceTransportDefaults(offered?.unavailable && isPluginServed(rest) ? { ...rest, unavailable: true } : rest);
  });
}

function hasPipChoice(source: CameraInputSettings): boolean {
  return !!source.childSourceId || !!source.childCameraId || !!source.pipDisabled;
}

function pipRole(camera: DBCamera): StreamingRole | undefined {
  if (camera.disabled) return undefined;
  const roles = activeSources(camera).map((source) => source.role);
  return PIP_ROLES.find((role) => roles.includes(role));
}

function pluginReferences(camera: DBCamera): AssignedPlugin[] {
  const references: AssignedPlugin[] = [...camera.plugins];
  if (camera.pluginInfo) references.push(camera.pluginInfo);
  for (const assignment of Object.values(camera.assignments ?? {})) {
    if (Array.isArray(assignment)) references.push(...assignment);
    else if (assignment && typeof assignment === 'object' && 'name' in assignment) references.push(assignment);
  }
  return references;
}

export class CamerasService {
  private configService: ConfigService;
  private api: CameraUiAPI;
  private dbs: Database;
  private go2rtcApi: Go2RtcApi;
  private usersService: UsersService;
  private pluginsService: PluginsService;
  private floorPlanService: FloorPlanService;
  private roomsService: RoomsService;

  constructor() {
    this.configService = inject('configService');
    this.api = inject('api');
    this.dbs = inject('dbs');
    this.go2rtcApi = inject('go2rtcApi');

    this.usersService = new UsersService();
    this.pluginsService = new PluginsService();
    this.floorPlanService = new FloorPlanService();
    this.roomsService = new RoomsService();
  }

  public async createCamera(cameraData: DBCamera): Promise<DBCamera> {
    await this.resolveRoom(cameraData);

    if (this.findByConflictingName(cameraData.name)) {
      throw new Error(`Camera name "${cameraData.name}" is already in use`);
    }
    if (this.findById(cameraData._id)) {
      throw new Error('Camera already exists');
    }
    this.assertStreamsFree(cameraData);
    await checkOnvifExportPort(cameraData, false);

    const plugin = this.pluginsService.getPluginById(cameraData.pluginInfo?.id ?? '');
    if (plugin) {
      if (!canCreateCameras(plugin.contract)) {
        throw new Error(`Plugin ${plugin.pluginName} is not allowed to create cameras.`);
      }

      const pluginExtension = { id: plugin.id, name: plugin.pluginName };

      if (!cameraData.plugins.some((p) => p.id === plugin.id)) {
        cameraData.plugins.push(pluginExtension);
      }

      // the camera's own detectors stay the source when other plugins join right away, the other slots fill as sensors register
      for (const assignmentType of this.getAssignmentTypesFromContract(plugin.contract)) {
        if (assignmentType === 'hub') {
          cameraData.assignments.hub = [...(cameraData.assignments.hub ?? []).filter((p) => p.id !== plugin.id), pluginExtension];
        } else if (assignmentType === 'cameraController' || (DETECTION_SENSOR_TYPES.has(assignmentType) && !MULTI_PROVIDER_TYPES.has(assignmentType))) {
          (cameraData.assignments as Record<string, unknown>)[assignmentType] = pluginExtension;
        }
      }
    }

    // the other plugins are activated after the camera exists, so they are told about it
    const requested = cameraData.plugins.filter((p) => p.id !== plugin?.id);
    cameraData.plugins = cameraData.plugins.filter((p) => p.id === plugin?.id);
    cameraData.sources = cameraData.sources.map(withSourceTransportDefaults);

    await this.addCameraSourcesToConfig(cameraData._id, cameraData.name, activeSources(cameraData));

    await this.dbs.camerasDB.put(cameraData._id, cameraData);
    accessChanged();
    await this.updateStreamExports();

    const transformedCamera = this.transformCamera(cameraData);
    await this.api.addCamera(transformedCamera);
    this.refreshPipOf(cameraData);

    let camera = cameraData;
    for (const { name } of requested) {
      try {
        camera = (await this.activatePluginByName(camera.name, name)) ?? camera;
      } catch (error) {
        inject('logger').warn(`${name} did not take over the new camera ${camera.name}:`, error);
      }
    }

    return (await this.activateDefaultExtensions(camera)) ?? camera;
  }

  public async patchZoneConfig(cameraname: string, zones: CameraZones): Promise<DBCamera | undefined> {
    const existing = this.findByName(cameraname);
    if (!existing) return undefined;

    const camera = await this.dbs.commit(this.dbs.camerasDB, existing._id, (current) => {
      if (!current) return undefined;

      current.zones = zones;

      return current;
    });
    if (!camera) return undefined;

    this.api.updateCamera(this.transformCamera(camera));

    return camera;
  }

  public list(): DBCamera[] {
    return [...this.dbs.camerasDB.getRange()].map(({ value }) => this.migrateAssignments(value));
  }

  public listTransformed(): Camera[] {
    return this.list().map((camera) => this.transformCamera(camera));
  }

  public async cleanupNonExistentPlugins(): Promise<void> {
    const plugins = this.pluginsService.listPlugins();
    const existingPluginNames = new Set<string>([...plugins.map((p) => p.pluginName), ...this.pluginsService.listPendingRestorePlugins()]);
    const idsByName = new Map(plugins.map((p) => [p.pluginName, p.id]));
    const cameraIds = [...this.dbs.camerasDB.getRange()].map(({ value }) => value._id);

    await Promise.all(
      cameraIds.map((cameraId) =>
        this.dbs.commit(this.dbs.camerasDB, cameraId, (current) => {
          if (!current) return undefined;

          let processedCamera = this.migrateAssignments(current);
          const relinked = this.relinkPluginIds(processedCamera, idsByName);

          const { camera: afterNonExistent, modified: mod1 } = this.cleanupPlugins(processedCamera, existingPluginNames);
          processedCamera = afterNonExistent;

          const { camera: afterDeselected, modified: mod2 } = this.cleanupDeselectedPluginAssignments(processedCamera);
          processedCamera = afterDeselected;

          return relinked || mod1 || mod2 ? processedCamera : undefined;
        }),
      ),
    );
  }

  public async relinkPlugin(pluginName: string, pluginId: string): Promise<void> {
    const idsByName = new Map([[pluginName, pluginId]]);
    const cameraIds = [...this.dbs.camerasDB.getRange()].map(({ value }) => value._id);

    for (const cameraId of cameraIds) {
      const camera = await this.dbs.commit(this.dbs.camerasDB, cameraId, (current) => (current && this.relinkPluginIds(current, idsByName) ? current : undefined));
      if (camera) this.api.updateCamera(this.transformCamera(camera));
    }
  }

  public formerPluginId(pluginName: string): string | undefined {
    for (const { value } of this.dbs.camerasDB.getRange()) {
      const reference = pluginReferences(value).find((ref) => ref.name === pluginName && ref.id !== VIRTUAL_SENSOR_OWNER_ID);
      if (reference) return reference.id;
    }
    return undefined;
  }

  public listByPluginId(pluginId: string): DBCamera[] {
    const result: DBCamera[] = [];
    for (const { value } of this.dbs.camerasDB.getRange()) {
      if (value.pluginInfo?.id === pluginId) result.push(value);
    }
    return result;
  }

  public listTransformedByPluginId(pluginId: string): Camera[] {
    return this.listByPluginId(pluginId).map((c) => this.transformCamera(c));
  }

  public listByPlugin(pluginName: string): DBCamera[] {
    const result: DBCamera[] = [];
    for (const { value } of this.dbs.camerasDB.getRange()) {
      if (value.plugins.some((p) => p.name === pluginName)) result.push(value);
    }
    return result;
  }

  public listTransformedByPlugin(pluginName: string): Camera[] {
    return this.listByPlugin(pluginName).map((c) => this.transformCamera(this.migrateAssignments(c)));
  }

  public listTransformedByAssignment(pluginName: string, assignmentTypes: (SensorType | 'cameraController' | 'hub')[]): Camera[] {
    const camerasMap = new Map<string, Camera>();

    for (const { value: camera } of this.dbs.camerasDB.getRange()) {
      for (const type of assignmentTypes) {
        const assignment = camera.assignments[type as keyof typeof camera.assignments];
        const matches = this.isMultiProviderType(type)
          ? Array.isArray(assignment) && assignment.some((p) => p.name === pluginName)
          : !!assignment && !Array.isArray(assignment) && assignment.name === pluginName;

        if (matches) {
          camerasMap.set(camera._id, this.transformCamera(this.migrateAssignments(camera)));
          break;
        }
      }
    }

    return [...camerasMap.values()];
  }

  public listTransformedByContract(pluginName: string, contract: PluginContract): Camera[] {
    const assignmentTypes = this.getAssignmentTypesFromContract(contract);
    return this.listTransformedByAssignment(pluginName, assignmentTypes);
  }

  public getRooms(shown: (roomId: string) => boolean): string[] {
    return [...this.roomsService.labels()]
      .filter(([roomId]) => shown(roomId))
      .map(([, label]) => label)
      .sort((a, b) => a.localeCompare(b));
  }

  public findById(id: string): DBCamera | undefined {
    return this.dbs.camerasDB.get(id);
  }

  public findTransformedById(id: string): Camera | undefined {
    const camera = this.findById(id);
    return camera ? this.transformCamera(camera) : undefined;
  }

  public findByName(cameraname: string): DBCamera | undefined {
    for (const { value } of this.dbs.camerasDB.getRange()) {
      if (value.name === cameraname) return value;
    }
    return undefined;
  }

  public findTransformedByName(cameraname: string): Camera | undefined {
    const camera = this.findByName(cameraname);
    return camera ? this.transformCamera(camera) : undefined;
  }

  public findByConflictingName(cameraname: string, excludeId?: string): DBCamera | undefined {
    const normalized = normalizeCameraName(cameraname);
    for (const { value } of this.dbs.camerasDB.getRange()) {
      if (value._id !== excludeId && normalizeCameraName(value.name) === normalized) return value;
    }
    return undefined;
  }

  public availableName(base: string): string {
    if (!this.findByConflictingName(base)) return base;

    for (let i = 2; ; i++) {
      const candidate = `${base} ${i}`;
      if (!this.findByConflictingName(candidate)) return candidate;
    }
  }

  public findByPluginAndName(cameraname: string, pluginId: string): DBCamera | undefined {
    for (const { value } of this.dbs.camerasDB.getRange()) {
      if (value.name === cameraname && value.pluginInfo?.id === pluginId) return value;
    }
    return undefined;
  }

  public findTransformedByPluginAndName(cameraname: string, pluginId: string): Camera | undefined {
    const camera = this.findByPluginAndName(cameraname, pluginId);
    return camera ? this.transformCamera(camera) : undefined;
  }

  public async patchCameraByName(cameraname: string, cameraData: DeepPartial<DBCamera>): Promise<DBCamera | undefined> {
    const camera = this.findByName(cameraname);
    return camera && inTurn(camera._id, () => this.patchCamera(camera._id, cameraData));
  }

  public async setSourceAvailable(cameraId: string, sourceId: string, available: boolean): Promise<void> {
    await inTurn(cameraId, async () => {
      const camera = this.findById(cameraId);
      const source = camera?.sources.find((s) => s._id === sourceId);
      if (!camera || !source) throw new Error('Source not exists');
      if (!isPluginServed(source)) throw new Error(`The plugin does not serve the source "${source.name}"`);
      if (!source.unavailable === available) return;

      await this.changeCamera(camera, (target) => {
        const reported = target.sources.find((s) => s._id === sourceId);
        if (reported) reported.unavailable = !available;
      });
    });
  }

  public async setPipCamera(cameraId: string, nativeId: string | undefined): Promise<void> {
    const camera = await this.dbs.commit(this.dbs.camerasDB, cameraId, (current) => {
      if (!current || current.pipNativeId === nativeId) return undefined;

      current.pipNativeId = nativeId;

      return current;
    });
    if (camera) this.api.updateCamera(this.transformCamera(camera));
  }

  public async enableAssignmentByName(cameraname: string, pluginNameOrId: string, assignmentType: SensorType | 'cameraController'): Promise<DBCamera | undefined> {
    const existing = this.findByName(cameraname);
    const plugin = this.pluginsService.getPluginByName(pluginNameOrId) ?? this.pluginsService.getPluginById(pluginNameOrId);

    if (!existing || !plugin || !VALID_SENSOR_TYPES.includes(assignmentType) || !existing.plugins.some((p) => p.name === plugin.pluginName)) {
      return existing;
    }

    const pluginInfo = { id: plugin.id, name: plugin.pluginName };

    const camera = await this.dbs.commit(this.dbs.camerasDB, existing._id, (current) => {
      if (!current) return undefined;

      let mutated = false;

      if (assignmentType === 'cameraController' || assignmentType === SensorType.ObjectAssist) {
        if (current.assignments[assignmentType]?.name !== plugin.pluginName) {
          current.assignments[assignmentType] = pluginInfo;
          mutated = true;
        }
      } else {
        const sensors = this.sensorsOnCamera(current._id, (record) => record.type === assignmentType && record.pluginInfo.id === plugin.id);
        const picked = this.isMultiProviderType(assignmentType) ? sensors : sensors.slice(0, 1);
        for (const sensor of picked) {
          mutated = applySensorUse(current.assignments, assignmentType, this.slotEntry(sensor), true) || mutated;
        }

        const slot = sensorSlot(current.assignments, assignmentType);
        // no sensor yet: the slot names the plugin until its sensor registers
        if (picked.length === 0 && !this.isMultiProviderType(assignmentType) && !Array.isArray(slot) && slot?.name !== plugin.pluginName) {
          (current.assignments as Record<string, unknown>)[assignmentType] = pluginInfo;
          mutated = true;
        }
      }

      if (this.clearInvalidObjectAssist(current)) {
        mutated = true;
      }

      return mutated ? current : undefined;
    });

    if (camera) {
      this.api.updateCamera(this.transformCamera(camera));
    }

    return camera ?? existing;
  }

  public async disableAssignmentByName(cameraname: string, pluginNameOrId: string, assignmentType: SensorType | 'cameraController'): Promise<DBCamera | undefined> {
    const existing = this.findByName(cameraname);
    const plugin = this.pluginsService.getPluginByName(pluginNameOrId) ?? this.pluginsService.getPluginById(pluginNameOrId);

    if (!existing || !plugin || !VALID_SENSOR_TYPES.includes(assignmentType) || !existing.plugins.some((p) => p.name === plugin.pluginName)) {
      return existing;
    }

    const camera = await this.dbs.commit(this.dbs.camerasDB, existing._id, (current) => {
      if (!current) return undefined;

      let mutated = false;

      if (this.isMultiProviderType(assignmentType)) {
        const key = assignmentType as keyof typeof current.assignments;
        const currentAssignments = current.assignments[key];
        if (Array.isArray(currentAssignments) && currentAssignments.some((p) => p.name === plugin.pluginName)) {
          (current.assignments as Record<string, unknown>)[assignmentType] = currentAssignments.filter((p) => p.name !== plugin.pluginName);
          mutated = true;
        }
      } else {
        const currentAssignment = current.assignments[assignmentType as keyof typeof current.assignments];
        const currentName = currentAssignment && !Array.isArray(currentAssignment) ? currentAssignment.name : undefined;

        if (currentName === plugin.pluginName) {
          (current.assignments as Record<string, unknown>)[assignmentType] = undefined;
          mutated = true;
        }
      }

      if (this.clearInvalidObjectAssist(current)) {
        mutated = true;
      }

      return mutated ? current : undefined;
    });

    if (camera) {
      this.api.updateCamera(this.transformCamera(camera));
    }

    return camera ?? existing;
  }

  public async activatePluginByName(cameraname: string, pluginNameOrId: string): Promise<DBCamera | undefined> {
    const existing = this.findByName(cameraname);
    const plugin = this.pluginsService.getPluginByName(pluginNameOrId) ?? this.pluginsService.getPluginById(pluginNameOrId);

    if (!existing || !plugin || plugin.contract.role === PluginRole.Service) return existing;

    const isNewPlugin = !existing.plugins.some((p) => p.name === plugin.pluginName);
    const pluginInfo = { id: plugin.id, name: plugin.pluginName };

    // the sensor slots fill as the plugin's sensors register on the camera
    const camera = await this.dbs.commit(this.dbs.camerasDB, existing._id, (current) => {
      if (!current) return undefined;

      if (!current.plugins.some((p) => p.name === plugin.pluginName)) {
        current.plugins.push(pluginInfo);
      }

      if (plugin.contract.role === PluginRole.Hub && !current.assignments.hub?.some((p) => p.name === plugin.pluginName)) {
        current.assignments.hub = [...(current.assignments.hub ?? []), pluginInfo];
      }

      return current;
    });
    if (!camera) return undefined;

    const transformedCamera = this.transformCamera(camera);
    this.api.updateCamera(transformedCamera);

    if (isNewPlugin) {
      await this.api.selectCamera(plugin.id, transformedCamera);
    }

    return camera;
  }

  public async addPluginByName(cameraname: string, pluginNameOrId: string, _assignmentType: SensorType | 'cameraController' | 'hub'): Promise<DBCamera | undefined> {
    const existing = this.findByName(cameraname);
    const plugin = this.pluginsService.getPluginByName(pluginNameOrId) ?? this.pluginsService.getPluginById(pluginNameOrId);

    if (!existing || !plugin || plugin.contract.role === PluginRole.Service || existing.plugins.some((p) => p.name === plugin.pluginName)) {
      return existing;
    }

    const camera = await this.dbs.commit(this.dbs.camerasDB, existing._id, (current) => {
      if (!current || current.plugins.some((p) => p.name === plugin.pluginName)) return undefined;

      current.plugins.push({
        id: plugin.id,
        name: plugin.pluginName,
      });

      return current;
    });
    if (!camera) return existing;

    const transformedCamera = this.transformCamera(camera);
    this.api.updateCamera(transformedCamera);

    await this.api.selectCamera(plugin.id, transformedCamera);

    return camera;
  }

  public async removePluginByName(cameraname: string, pluginNameOrId: string): Promise<DBCamera | undefined> {
    const existing = this.findByName(cameraname);
    const plugin = this.pluginsService.getPluginByName(pluginNameOrId) ?? this.pluginsService.getPluginById(pluginNameOrId);

    if (!existing || !plugin || !existing.plugins.some((p) => p.name === plugin.pluginName)) {
      return existing;
    }

    const camera = await this.dbs.commit(this.dbs.camerasDB, existing._id, (current) => {
      if (!current) return undefined;

      current.plugins = current.plugins.filter((p) => p.name !== plugin.pluginName);

      // the plugin's sensors leave first, so a slot they held goes to the one sensor left
      this.settleSlots(
        current,
        [],
        this.sensorsOnCamera(current._id, (record) => record.pluginInfo.id === plugin.id),
      );

      const singleProviderKeys = [...getSingleProviderTypes().map((type) => SENSOR_TYPE_CONFIG[type].assignmentKey), 'cameraController'];
      for (const key of singleProviderKeys) {
        const assignment = current.assignments[key as keyof typeof current.assignments];
        if (assignment && !Array.isArray(assignment) && assignment.name === plugin.pluginName) {
          (current.assignments as Record<string, unknown>)[key] = undefined;
        }
      }

      for (const sensorType of [...getMultiProviderTypes(), 'hub']) {
        const key = sensorType === 'hub' ? 'hub' : SENSOR_TYPE_CONFIG[sensorType as SensorType].assignmentKey;
        const assignments = current.assignments[key as keyof typeof current.assignments];
        if (Array.isArray(assignments)) {
          (current.assignments as Record<string, unknown>)[key] = assignments.filter((p) => p.name !== plugin.pluginName);
        }
      }

      this.clearInvalidObjectAssist(current);

      return current;
    });
    if (!camera) return undefined;

    const transformedCamera = this.transformCamera(camera);

    await this.api.deselectCamera(plugin.id, transformedCamera);

    this.api.updateCamera(transformedCamera);

    return camera;
  }

  public async setSensorInUse(cameraname: string, sensorId: string, inUse: boolean): Promise<DBCamera | undefined> {
    const existing = this.findByName(cameraname);
    const record = inject('sensorRegistry').getRecord(sensorId);
    if (!existing || !record) return undefined;

    if (!record.assignedCameraIds.includes(existing._id)) {
      throw new Error(`Sensor "${record.displayName ?? record.name}" is not assigned to camera "${existing.name}"`);
    }

    const camera = await this.dbs.commit(this.dbs.camerasDB, existing._id, (current) => {
      if (!current) return undefined;

      const changed = applySensorUse(current.assignments, record.type, this.slotEntry(record), inUse);
      const cleared = this.clearInvalidObjectAssist(current);

      return changed || cleared ? current : undefined;
    });

    if (camera) {
      this.api.updateCamera(this.transformCamera(camera));
    }

    return camera ?? existing;
  }

  public async settleSensorSlots(cameraId: string, arrived: DBSensor[], removed: DBSensor[]): Promise<void> {
    const camera = await this.dbs.commit(this.dbs.camerasDB, cameraId, (current) => {
      if (!current) return undefined;

      const changed = this.settleSlots(current, arrived, removed);
      const cleared = this.clearInvalidObjectAssist(current);

      return changed || cleared ? current : undefined;
    });

    if (camera) {
      this.api.updateCamera(this.transformCamera(camera));
    }
  }

  public async removePluginAssignments(pluginNameOrId: string, assignmentType: SensorType | 'cameraController' | 'hub'): Promise<void> {
    const plugin = this.pluginsService.getPluginByName(pluginNameOrId) ?? this.pluginsService.getPluginById(pluginNameOrId);
    if (!plugin) return;

    const affected = [...this.dbs.camerasDB.getRange()].filter(({ value }) => value.plugins.some((p) => p.name === plugin.pluginName)).map(({ value }) => value._id);

    for (const cameraId of affected) {
      const camera = await this.dbs.commit(this.dbs.camerasDB, cameraId, (current) => {
        if (!current) return undefined;

        current.plugins = current.plugins.filter((p) => p.name !== plugin.pluginName);

        if (this.isMultiProviderType(assignmentType)) {
          const key = assignmentType as keyof typeof current.assignments;
          const currentAssignments = current.assignments[key];
          if (Array.isArray(currentAssignments)) {
            (current.assignments as Record<string, unknown>)[assignmentType] = currentAssignments.filter((p) => p.name !== plugin.pluginName);
          }
        } else {
          const assignment = current.assignments[assignmentType as keyof typeof current.assignments];
          if (assignment && !Array.isArray(assignment) && assignment.name === plugin.pluginName) {
            (current.assignments as Record<string, unknown>)[assignmentType] = undefined;
          }
        }

        return current;
      });
      if (!camera) continue;

      const transformedCamera = this.transformCamera(camera);

      await this.api.deselectCamera(plugin.id, transformedCamera);

      this.api.updateCamera(transformedCamera);
    }
  }

  public async removeByName(cameraname: string): Promise<void> {
    const camera = this.findByName(cameraname);
    if (camera) await this.removeOne(camera);
  }

  public async removeById(id: string): Promise<void> {
    const camera = this.findById(id);
    if (camera) await this.removeOne(camera);
  }

  public async removeByPluginName(pluginName: string): Promise<void> {
    const plugin = this.pluginsService.getPluginDbByName(pluginName);
    if (plugin) {
      await this.removeByPluginId(plugin._id);
    }
  }

  public async removeByPluginId(pluginId: string): Promise<void> {
    for (const camera of this.listByPluginId(pluginId)) {
      await this.removeOne(camera);
    }
  }

  public async removeByPluginIdAndName(cameraname: string, pluginId: string): Promise<void> {
    const camera = this.findByPluginAndName(cameraname, pluginId);
    if (camera) await this.removeOne(camera);
  }

  public async removeAll(): Promise<void> {
    const camerasToRemove = [...this.dbs.camerasDB.getRange()].map(({ value }) => value);

    forgetAllSourceStreams();
    await this.usersService.resetAllPreferences();
    await this.floorPlanService.dropCameras(camerasToRemove.map((camera) => camera._id));
    await forgetInScopes(
      'cameras',
      camerasToRemove.map((camera) => camera._id),
    );
    await this.dbs.camerasDB.clearAsync();
    accessChanged();
    await Promise.all(camerasToRemove.map((camera) => this.removeCameraSourcesFromConfig(camera.name, camera.sources)));
    await this.updateStreamExports();
    await Promise.all(camerasToRemove.map((camera) => this.api.removeCamera(this.transformCamera(camera), camera.assignments)));
  }

  public listByAgentId(agentId: string): DBCamera[] {
    const result: DBCamera[] = [];
    for (const { value } of this.dbs.camerasDB.getRange()) {
      if (value.workerAgentId === agentId) result.push(value);
    }
    return result;
  }

  public async setWorkerAgentId(cameraId: string, agentId: string | undefined, workerOnly?: boolean): Promise<DBCamera | undefined> {
    return this.dbs.commit(this.dbs.camerasDB, cameraId, (current) => {
      if (!current) return undefined;

      current.workerAgentId = agentId;
      current.workerOnly = agentId && (workerOnly ?? current.workerOnly) ? true : undefined;

      return current;
    });
  }

  public async streamSourceInfo(camera: DBCamera, source: CameraInput): Promise<Go2RTCProbe | undefined> {
    const src = createSourceName(camera.name, source.name);
    return this.go2rtcApi.streamsRoute.getStreamInfo({ src });
  }

  public async probeCameraSource(camera: DBCamera, source: CameraInput, probeData?: ProbeConfig, force = false): Promise<Go2RTCProbe> {
    const src = createSourceName(camera.name, source.name);

    if (!force) {
      const live = await this.go2rtcApi.streamsRoute.getStreamInfo({ src }).catch(() => undefined);
      if (live && live.offers.state !== 'unknown') {
        return live;
      }
      const known = this.go2rtcState.offers(src);
      if (live && known) {
        return { ...live, offers: known };
      }
    }

    const probe = await this.go2rtcApi.streamsRoute.probeStreamSource({ src }, probeData);
    this.go2rtcState.rememberOffers(src, probe.offers);
    return probe;
  }

  public transformCamera(camera: DBCamera): Camera {
    const { roomId, pipNativeId: _pipNativeId, ...rest } = camera;
    const suggestedPip = this.suggestedPip(camera);

    const transformedCamera: Camera = {
      ...rest,
      room: this.roomsService.label(roomId) ?? camera.room,
      sources: activeSources(rest).map((source) => ({
        _id: source._id,
        name: source.name,
        role: source.role,
        useForSnapshot: source.useForSnapshot,
        hotMode: source.hotMode,
        preload: source.preload,
        muted: source.muted,
        backchannelDisabled: source.backchannelDisabled,
        timeout: source.timeout,
        handshakeTimeout: source.handshakeTimeout,
        ...getSourceCodecInfo(source._id),
        ...(hasPipChoice(source) ? { childSourceId: source.childSourceId, childCameraId: source.childCameraId, childCameraRole: source.childCameraRole } : suggestedPip),
        urls: {
          ws: this.generateWsUrls(camera, source),
          rtsp: this.generateRTSPUrls(camera, source),
          snapshot: this.generateSnapshotUrls(camera, source),
        },
      })),
      inactiveSources: rest.sources
        .filter((source) => !isActiveSource(source))
        .map(({ _id, name, role, disabled, unavailable }) => ({ _id, name, role, disabled: !!disabled, unavailable: !!unavailable })),
    };

    return transformedCamera;
  }

  public async assignRoom(cameraId: string, roomId: string): Promise<void> {
    const label = this.roomsService.label(roomId);
    if (!label) return;

    const camera = await this.dbs.commit(this.dbs.camerasDB, cameraId, (current) => {
      if (!current || (current.roomId === roomId && current.room === label)) return undefined;

      current.roomId = roomId;
      current.room = label;

      return current;
    });
    if (!camera) return;

    accessChanged();
    this.api.updateCamera(this.transformCamera(camera));
  }

  public async resolveRoom(camera: { room?: string; roomId?: string | null }): Promise<void> {
    if (camera.roomId === undefined && camera.room === undefined) return;

    const room = (await this.roomsService.destination(camera)) ?? (await this.roomsService.resolveByName(camera.room!));

    camera.roomId = room.id;
    camera.room = this.roomsService.label(room.id) ?? room.name;
  }

  private async patchCamera(cameraId: string, cameraData: DeepPartial<DBCamera>): Promise<DBCamera | undefined> {
    const existing = this.findById(cameraId);
    if (!existing) return undefined;

    const roomPatch = cameraData as { room?: string; roomId?: string | null };
    if (roomPatch.room !== undefined || roomPatch.roomId !== undefined) {
      await this.resolveRoom(roomPatch);
    }

    if (cameraData.name && this.findByConflictingName(cameraData.name, existing._id)) {
      throw new Error(`Camera name "${cameraData.name}" is already in use`);
    }

    const isInputSourceArray = (value: unknown) => Array.isArray(value) && value.every((item) => item && typeof item === 'object');

    return this.changeCamera(existing, (target) => {
      mergeWith(target, cameraData, (source: any[], mergeTarget: any, key) => {
        if (key === 'sources' && isInputSourceArray(source) && isInputSourceArray(mergeTarget)) {
          return mergeSources(source, mergeTarget);
        }

        if (key === 'plugins' || key === 'assignments') {
          return source;
        }

        if (Array.isArray(source)) {
          return mergeTarget;
        }
      });
      settlePauses(existing, target, cameraData);
    });
  }

  private async changeCamera(existing: DBCamera, apply: (target: DBCamera) => void): Promise<DBCamera | undefined> {
    const cameraOld = structuredClone(existing);
    const patched = structuredClone(existing);
    apply(patched);
    if (!isEqual(cameraOld.sources, patched.sources, true) && !activeSources(patched).some(isMainSource)) {
      throw new Error(validationText('source_main_on'));
    }
    this.assertStreamsFree(patched, existing);
    await checkOnvifExportPort(patched, onvifExportPort(patched) === onvifExportPort(existing));

    if (!isEqual(cameraOld, patched, true)) {
      if (cameraOld.name !== patched.name) {
        await this.removeCameraSourcesFromConfig(cameraOld.name, cameraOld.sources, patched.sources);
      }

      const running = activeSources(patched);
      const orphanedSources = activeSources(cameraOld).filter((source) => !running.some((s) => s.name === source.name));
      await this.removeCameraSourcesFromConfig(patched.name, orphanedSources, patched.sources);
    }

    await this.addCameraSourcesToConfig(patched._id, patched.name, activeSources(patched));

    const camera = await this.dbs.commit(this.dbs.camerasDB, existing._id, (current) => {
      if (!current) return undefined;

      apply(current);

      return current;
    });
    if (!camera) return undefined;

    if (cameraOld.disabled !== camera.disabled) {
      this.dbs.syncCamerasToGo2RtcConfig();
    }

    tryInject('relayRegistry')?.endLive(cameraOld, camera);
    if (cameraOld.roomId === camera.roomId) tryInject('rtspAccess')?.recheck();
    else accessChanged();

    await this.updateStreamExports();

    if (cameraOld.roomId !== camera.roomId) {
      await this.dropMisplacedFloorPlanCamera(camera);
    }

    const sources = activeSources(camera);
    for (const before of cameraOld.sources) {
      const source = sources.find((s) => s._id === before._id);
      if (!source || !isEqual(before.urls, source.urls, true)) {
        forgetSourceStream(before._id);
      }
    }

    this.api.updateCamera(this.transformCamera(camera));
    if (pipRole(cameraOld) !== pipRole(camera)) this.refreshPipOf(camera);

    return camera;
  }

  private async dropMisplacedFloorPlanCamera(camera: DBCamera): Promise<void> {
    const plan = this.floorPlanService.get();
    const placement = plan.cameras.find((entry) => entry.cameraId === camera._id);
    if (placement && placement.roomId !== camera.roomId) await this.floorPlanService.dropCameras([camera._id]);

    const records = inject('sensorRegistry').getRecords();
    const own = new Set(records.filter((record) => record.boundCameraId === camera._id).map((record) => record._id));
    const misplaced = plan.sensors.filter((entry) => own.has(entry.sensorId) && entry.roomId !== camera.roomId).map((entry) => entry.sensorId);
    if (misplaced.length) await this.floorPlanService.dropSensors(misplaced);
  }

  private get go2rtcState(): Go2RtcState {
    return inject('go2rtcState');
  }

  private async activateDefaultExtensions(camera: DBCamera): Promise<DBCamera | undefined> {
    let updated: DBCamera | undefined;
    for (const pluginName of DEFAULT_EXTENSION_PLUGINS) {
      const plugin = this.pluginsService.getPluginByName(pluginName);
      if (!plugin || plugin.disabled || camera.plugins.some((p) => p.id === plugin.id)) {
        continue;
      }
      updated = (await this.activatePluginByName(camera.name, pluginName).catch(() => undefined)) ?? updated;
    }
    return updated;
  }

  private async removeOne(camera: DBCamera): Promise<void> {
    for (const source of camera.sources) {
      forgetSourceStream(source._id);
    }

    await this.usersService.removeCameraFromPreferences(camera._id);
    await this.floorPlanService.dropCameras([camera._id]);
    await forgetInScopes('cameras', [camera._id]);
    await this.dbs.camerasDB.remove(camera._id);
    accessChanged();
    await this.removeCameraSourcesFromConfig(camera.name, camera.sources);
    await this.updateStreamExports();
    await this.api.removeCamera(this.transformCamera(camera), camera.assignments);
    this.refreshPipOf(camera);
  }

  private suggestedPip(camera: DBCamera): Pick<CameraInput, 'childCameraId' | 'childCameraRole'> | undefined {
    if (!camera.pipNativeId || !camera.pluginInfo) return undefined;

    const other = this.listByPluginId(camera.pluginInfo.id).find((c) => c.nativeId === camera.pipNativeId && c._id !== camera._id);
    const role = other && pipRole(other);
    return role && { childCameraId: other._id, childCameraRole: role };
  }

  private refreshPipOf(camera: DBCamera): void {
    if (!camera.nativeId || !camera.pluginInfo) return;

    for (const other of this.listByPluginId(camera.pluginInfo.id)) {
      if (other.pipNativeId === camera.nativeId) this.api.updateCamera(this.transformCamera(other));
    }
  }

  private async updateStreamExports(): Promise<void> {
    if (this.dbs.syncStreamExports()) {
      await this.configService.writeGo2RtcConfigApi();
    }
  }

  private assertStreamsFree(camera: DBCamera, before?: DBCamera): void {
    const known = new Set(before && streamNames(before));
    const added = new Set(streamNames(camera).filter((name) => !known.has(name)));
    if (!added.size) return;

    for (const { value: other } of this.dbs.camerasDB.getRange()) {
      if (other._id !== camera._id && streamNames(other).some((name) => added.has(name))) {
        throw new Error('This name belongs to a stream of another camera, choose a different name for the camera or the source');
      }
    }
  }

  private async addCameraSourcesToConfig(cameraId: string, cameraname: string, sources: CameraInputSettings[]): Promise<void> {
    for (const source of sources) {
      source.urls = generatedSourceUrls(cameraId, this.configService.config.port, source);

      const sourceName = createSourceName(cameraname, source.name);
      const baseUrls = go2rtcStreamUrls(sourceName, source, source.urls, this.configService.STREAM_URL_TOKEN);

      const cameraSource: CreateStreamData = {
        name: sourceName,
        src: baseUrls,
      };

      if (!this.sourcesAreEqual(sourceName, baseUrls)) {
        this.go2rtcState.forgetOffers(sourceName);
        this.configService.go2rtcConfig.streams ??= {};

        await this.go2rtcApi.streamsRoute.createStream({
          name: cameraSource.name,
          src: cameraSource.src,
        });

        this.configService.go2rtcConfig.streams[cameraSource.name] = cameraSource.src;
      }
    }
  }

  private async removeCameraSourcesFromConfig(cameraname: string, oldSources: CameraInputSettings[], kept: CameraInputSettings[] = []): Promise<void> {
    const keptUrls = kept.flatMap((source) => source.urls);
    for (const source of oldSources) {
      const sourceName = createSourceName(cameraname, source.name);
      this.go2rtcState.forgetOffers(sourceName);
      const sourcesToRemove: string[] = [];
      const preloadsToRemove: string[] = [];

      if (this.configService.go2rtcConfig.streams?.[sourceName]) {
        sourcesToRemove.push(sourceName);
      }

      if (this.configService.go2rtcConfig.preload?.[sourceName]) {
        preloadsToRemove.push(sourceName);
      }

      this.configService.go2rtcConfig.streams ??= {};
      this.configService.go2rtcConfig.preload ??= {};

      for (const src of preloadsToRemove) {
        await this.go2rtcApi.streamsRoute.deletePreloadStream({ src });
        delete this.configService.go2rtcConfig.preload?.[src];
      }

      for (const src of sourcesToRemove) {
        await this.go2rtcApi.streamsRoute.deleteStream({ src }, sharesPairing(source.urls, keptUrls));
        delete this.configService.go2rtcConfig.streams?.[src];
      }

      let rewriteConfig = false;

      if (Object.keys(this.configService.go2rtcConfig.preload).length === 0) {
        delete this.configService.go2rtcConfig.preload;
        rewriteConfig = true;
      }

      if (Object.keys(this.configService.go2rtcConfig.streams).length === 0) {
        delete this.configService.go2rtcConfig.streams;
        rewriteConfig = true;
      }

      if (rewriteConfig) {
        await this.configService.writeGo2RtcConfigApi();
      }
    }
  }

  private sourcesAreEqual(sourceName: string, source: string[]): boolean {
    if (this.configService.go2rtcConfig.streams?.[sourceName]) {
      let configSource = this.configService.go2rtcConfig.streams[sourceName];
      configSource = typeof configSource === 'string' ? [configSource] : configSource;
      return isEqual(configSource, source, true);
    }

    return false;
  }

  private generateWsUrls(camera: DBCamera, source: CameraInputSettings): Go2RtcWSSource {
    const sourceName = encodeURIComponent(createSourceName(camera.name, source.name));
    const go2rtcAddress = this.configService.go2rtcAddress('ws');
    const baseWebRtcUrl = `${go2rtcAddress}/api/ws?src=${sourceName}`;

    return {
      webrtc: baseWebRtcUrl,
      mse: baseWebRtcUrl,
    };
  }

  private generateRTSPUrls(camera: DBCamera, source: CameraInputSettings): Go2RtcRTSPSource {
    const sourceName = createSourceName(camera.name, source.name);
    const go2rtcAddress = this.configService.go2rtcAddress('rtsp');
    const onvifAddress = this.configService.go2rtcAddress('onvif');
    const baseRtspUrl = `${go2rtcAddress}/${sourceName}`;
    const baseOnvifUrl = onvifAddress && `${onvifAddress}?subtype=${encodeURIComponent(sourceName)}`;

    return {
      base: `${baseRtspUrl}?video&audio&timeout=15`,
      default: `${baseRtspUrl}?video&audio&backchannel=opus,pcma,pcmu&timeout=15`,
      muted: `${baseRtspUrl}?video&timeout=15`,
      audioOnly: `${baseRtspUrl}?audio&timeout=15`,
      aac: `${baseRtspUrl}?video&audio=aac&backchannel=opus,pcma,pcmu&timeout=15`,
      opus: `${baseRtspUrl}?video&audio=opus&backchannel=opus,pcma,pcmu&timeout=15`,
      pcma: `${baseRtspUrl}?video&audio=pcma&backchannel=opus,pcma,pcmu&timeout=15`,
      noGop: `${baseRtspUrl}?video&audio&timeout=15&gop=0`,
      onvif: baseOnvifUrl,
    };
  }

  private generateSnapshotUrls(camera: DBCamera, source: CameraInputSettings): Go2RtcSnapshotSource {
    const sourceName = encodeURIComponent(createSourceName(camera.name, source.name));
    const go2rtcAddress = this.configService.go2rtcAddress('api');
    const baseMjpegStreamUrl = `${go2rtcAddress}/api/stream.mjpeg?src=${sourceName}`;
    const baseFrameMp4StreamUrl = `${go2rtcAddress}/api/frame.mp4?src=${sourceName}`;
    const baseFrameJpegStreamUrl = `${go2rtcAddress}/api/frame.jpeg?src=${sourceName}`;

    return {
      mp4: baseFrameMp4StreamUrl,
      jpeg: baseFrameJpegStreamUrl,
      mjpeg: baseMjpegStreamUrl,
    };
  }

  private isMultiProviderType(type: string): boolean {
    return MULTI_PROVIDER_ASSIGNMENT_TYPES.has(type);
  }

  private slotEntry(record: DBSensor): SlotEntry {
    // a sensor carries its plugin's display name, slots name the package like camera.plugins
    const name = this.pluginsService.getPluginDbById(record.pluginInfo.id)?.pluginName ?? record.pluginInfo.name;
    return { id: record.pluginInfo.id, name, sensorId: record._id };
  }

  private sensorsOnCamera(cameraId: string, matches: (record: DBSensor) => boolean): DBSensor[] {
    return inject('sensorRegistry')
      .getRecords()
      .filter((record) => record.assignedCameraIds.includes(cameraId) && matches(record))
      .sort((a, b) => a.createdAt - b.createdAt);
  }

  private settleSlots(camera: DBCamera, arrived: DBSensor[], removed: DBSensor[]): boolean {
    const removedIds = new Set(removed.map((record) => record._id));
    const open = new Set<SensorType>();
    let changed = false;

    for (const record of removed) {
      if (!applySensorUse(camera.assignments, record.type, this.slotEntry(record), false)) continue;
      changed = true;
      if (!this.isMultiProviderType(record.type)) open.add(record.type);
    }

    for (const record of arrived) {
      const slot = sensorSlot(camera.assignments, record.type);
      if (this.isMultiProviderType(record.type)) {
        changed = applySensorUse(camera.assignments, record.type, this.slotEntry(record), true) || changed;
      } else if (!slot) {
        open.add(record.type);
      } else if (!Array.isArray(slot) && !slot.sensorId && slot.id === record.pluginInfo.id) {
        changed = applySensorUse(camera.assignments, record.type, this.slotEntry(record), true) || changed;
      }
    }

    // a free slot takes its only candidate, with several the user picks
    for (const type of open) {
      if (sensorSlot(camera.assignments, type)) continue;
      const candidates = this.sensorsOnCamera(camera._id, (record) => record.type === type && !removedIds.has(record._id));
      if (candidates.length !== 1) continue;
      changed = applySensorUse(camera.assignments, type, this.slotEntry(candidates[0]), true) || changed;
    }

    return changed;
  }

  private clearInvalidObjectAssist(camera: DBCamera): boolean {
    const assist = camera.assignments.objectAssist;
    const object = camera.assignments.object;

    if (!assist || Array.isArray(assist)) return false;

    if (object && !Array.isArray(object) && object.name !== assist.name) {
      const registry = inject('sensorRegistry');
      const sensor = object.sensorId
        ? registry.getSensor(object.sensorId, { connectedOnly: true })
        : registry.getAllSensors({ connectedOnly: true, cameraId: camera._id, pluginId: object.id }).find((s) => s.type === SensorType.Object);
      // provider not running, its frame need is unknown
      if (!sensor?.data.requiresFrames) return false;
    }

    camera.assignments.objectAssist = undefined;
    return true;
  }

  private migrateAssignments(camera: DBCamera): DBCamera {
    if (!camera.assignments) {
      camera.assignments = {};
      return camera;
    }

    const arrayTypes = getMultiProviderTypes().map((type) => SENSOR_TYPE_CONFIG[type].assignmentKey);

    for (const type of arrayTypes) {
      const assignment = camera.assignments[type as keyof typeof camera.assignments];
      if (assignment && !Array.isArray(assignment)) {
        (camera.assignments as Record<string, unknown>)[type] = [assignment];
      }
    }

    return camera;
  }

  private cleanupDeselectedPluginAssignments(camera: DBCamera): { camera: DBCamera; modified: boolean } {
    let modified = false;

    const selectedPluginNames = new Set(camera.plugins.map((p) => p.name));

    if (camera.assignments) {
      for (const key of Object.keys(camera.assignments)) {
        const assignment = camera.assignments[key as keyof typeof camera.assignments];

        // a chosen sensor stays while it is assigned to the camera, whichever plugins are on it
        if (Array.isArray(assignment)) {
          const originalLength = assignment.length;
          const filtered = assignment.filter((p) => p.sensorId !== undefined || selectedPluginNames.has(p.name) || p.id === VIRTUAL_SENSOR_OWNER_ID);
          if (filtered.length !== originalLength) {
            (camera.assignments as Record<string, unknown>)[key] = filtered;
            modified = true;
          }
        } else if (assignment && typeof assignment === 'object' && 'name' in assignment) {
          if (!assignment.sensorId && !selectedPluginNames.has(assignment.name)) {
            (camera.assignments as Record<string, unknown>)[key] = undefined;
            modified = true;
          }
        }
      }
    }

    return { camera, modified };
  }

  private relinkPluginIds(camera: DBCamera, idsByName: Map<string, string>): boolean {
    let modified = false;
    for (const reference of pluginReferences(camera)) {
      const id = idsByName.get(reference.name);
      if (id && reference.id !== id && reference.id !== VIRTUAL_SENSOR_OWNER_ID) {
        reference.id = id;
        modified = true;
      }
    }
    return modified;
  }

  private cleanupPlugins(camera: DBCamera, existingPluginNames: Set<string>): { camera: DBCamera; modified: boolean } {
    let modified = false;

    const originalPluginsLength = camera.plugins.length;
    camera.plugins = camera.plugins.filter((p) => existingPluginNames.has(p.name));
    if (camera.plugins.length !== originalPluginsLength) {
      modified = true;
    }

    if (camera.assignments) {
      for (const key of Object.keys(camera.assignments)) {
        const assignment = camera.assignments[key as keyof typeof camera.assignments];

        if (Array.isArray(assignment)) {
          const originalLength = assignment.length;
          const filtered = assignment.filter((p) => existingPluginNames.has(p.name) || p.id === VIRTUAL_SENSOR_OWNER_ID);
          if (filtered.length !== originalLength) {
            (camera.assignments as Record<string, unknown>)[key] = filtered;
            modified = true;
          }
        } else if (assignment && typeof assignment === 'object' && 'name' in assignment) {
          if (!existingPluginNames.has(assignment.name)) {
            (camera.assignments as Record<string, unknown>)[key] = undefined;
            modified = true;
          }
        }
      }
    }

    return { camera, modified };
  }

  private getAssignmentTypesFromContract(contract: PluginContract): (SensorType | 'cameraController' | 'hub')[] {
    const types: (SensorType | 'cameraController' | 'hub')[] = [];

    for (const sensorType of contract.provides) {
      types.push(sensorType);
    }

    if (isHub(contract)) {
      types.push('hub');
    }

    if (canCreateCameras(contract)) {
      types.push('cameraController');
    }

    return types;
  }
}
