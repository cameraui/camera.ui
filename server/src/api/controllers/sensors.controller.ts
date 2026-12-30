import { sensorAccess } from '@camera.ui/sdk/internal';

import { configuresSensor, gainsSensor, readsSensor, seesRoom, shownSensor, switchesSensor } from '../../access/visible.js';
import { inject } from '../../container.js';
import { hiddenFromViewer } from '../../sensors/privacy.js';
import { RoomsService } from '../services/rooms.service.js';
import { SensorsService } from '../services/sensors.service.js';

import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { TransformedSensor } from '../services/sensors.service.js';
import type {
  AuthLoginRequest,
  SensorDevicesCreateRequest,
  SensorDevicesPatchRequest,
  SensorsBulkDeleteRequest,
  SensorsCommandRequest,
  SensorsCreateVirtualRequest,
  SensorsHistoryRequest,
  SensorsListRequest,
  SensorsParamsRequest,
  SensorsPatchRequest,
} from '../types/index.js';

export class SensorsController {
  private service: SensorsService;

  constructor(_app: FastifyInstance) {
    this.service = new SensorsService();
  }

  public list(req: FastifyRequest<AuthLoginRequest & SensorsListRequest>, reply: FastifyReply): FastifyReply {
    try {
      const { access } = req.locals;
      const sensors = this.service.list(req.query.camera).filter((sensor) => readsSensor(access, sensor));
      return reply.code(200).send({ sensors: sensors.map((sensor) => shownSensor(access, sensor)) });
    } catch (error: any) {
      return reply.code(500).send({ statusCode: 500, message: error.message });
    }
  }

  public getById(req: FastifyRequest<AuthLoginRequest & SensorsParamsRequest>, reply: FastifyReply): FastifyReply {
    try {
      const sensor = this.visibleSensor(req, req.params.id);
      if (!sensor) {
        return reply.code(404).send({ statusCode: 404, message: 'Sensor not found' });
      }
      return reply.code(200).send(shownSensor(req.locals.access, sensor));
    } catch (error: any) {
      return reply.code(500).send({ statusCode: 500, message: error.message });
    }
  }

  public async createVirtual(req: FastifyRequest<AuthLoginRequest & SensorsCreateVirtualRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const { access } = req.locals;
      const { cameraId, roomId, deviceId } = req.body;
      if (cameraId && !this.configuresCameras(req, [cameraId])) {
        return reply.code(403).send({ statusCode: 403, message: 'Forbidden' });
      }
      if (roomId && !seesRoom(access, roomId)) {
        return reply.code(400).send({ statusCode: 400, message: `Room "${roomId}" not found` });
      }
      if (deviceId && !this.configuresDevice(req, deviceId)) {
        return reply.code(403).send({ statusCode: 403, message: 'Forbidden' });
      }

      const sensor = await this.service.createVirtual(req.body);
      return reply.code(201).send(shownSensor(access, sensor));
    } catch (error: any) {
      return reply.code(400).send({ statusCode: 400, message: error.message });
    }
  }

  public async update(req: FastifyRequest<AuthLoginRequest & SensorsParamsRequest & SensorsPatchRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const { access } = req.locals;
      const current = this.visibleSensor(req, req.params.id);
      if (!current) {
        return reply.code(404).send({ statusCode: 404, message: 'Sensor not found' });
      }
      const { assignedCameraIds, deviceId, roomId } = req.body;
      if (
        !configuresSensor(access, current) ||
        (assignedCameraIds && !this.configuresCameras(req, assignedCameraIds)) ||
        (assignedCameraIds?.length === 0 && !access.can('sensors:write')) ||
        (deviceId && !this.configuresDevice(req, deviceId)) ||
        gainsSensor(access, current, { ...(assignedCameraIds && { assignedCameraIds }), ...(roomId !== undefined && { roomId: await this.roomIdFor(roomId) }) })
      ) {
        return reply.code(403).send({ statusCode: 403, message: 'Forbidden' });
      }
      if (roomId && !seesRoom(access, roomId)) {
        return reply.code(400).send({ statusCode: 400, message: `Room "${roomId}" not found` });
      }

      const sensor = (await this.service.patch(req.params.id, req.body))!;
      return reply.code(200).send(shownSensor(access, sensor));
    } catch (error: any) {
      return reply.code(400).send({ statusCode: 400, message: error.message });
    }
  }

  public createDevice(req: FastifyRequest<AuthLoginRequest & SensorDevicesCreateRequest>, reply: FastifyReply): FastifyReply {
    try {
      if (req.body.sensorIds.some((id) => !this.configures(req, id))) {
        return reply.code(403).send({ statusCode: 403, message: 'Forbidden' });
      }
      return reply.code(201).send({ sensors: this.service.createDevice(req.body).map((sensor) => shownSensor(req.locals.access, sensor)) });
    } catch (error: any) {
      return reply.code(400).send({ statusCode: 400, message: error.message });
    }
  }

  public async updateDevice(req: FastifyRequest<AuthLoginRequest & SensorsParamsRequest & SensorDevicesPatchRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const { access } = req.locals;
      if (!this.configuresDevice(req, req.params.id)) {
        return reply.code(404).send({ statusCode: 404, message: 'Sensor device not found' });
      }
      const { roomId } = req.body;
      if (roomId && !seesRoom(access, roomId)) {
        return reply.code(400).send({ statusCode: 400, message: `Room "${roomId}" not found` });
      }

      const members = this.service.list().filter((sensor) => sensor.device?.id === req.params.id);
      const target = roomId === undefined ? undefined : await this.roomIdFor(roomId);
      if (target && members.some((sensor) => gainsSensor(access, sensor, { roomId: target }))) {
        return reply.code(403).send({ statusCode: 403, message: 'Forbidden' });
      }

      const sensors = (await this.service.patchDevice(req.params.id, req.body)) ?? [];
      return reply.code(200).send({ sensors: sensors.map((sensor) => shownSensor(access, sensor)) });
    } catch (error: any) {
      return reply.code(400).send({ statusCode: 400, message: error.message });
    }
  }

  public async deleteDevice(req: FastifyRequest<AuthLoginRequest & SensorsParamsRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      if (!this.configuresDevice(req, req.params.id) || !(await this.service.deleteDevice(req.params.id))) {
        return reply.code(404).send({ statusCode: 404, message: 'Sensor device not found' });
      }
      return reply.code(204).send();
    } catch (error: any) {
      return reply.code(500).send({ statusCode: 500, message: error.message });
    }
  }

  public getHistory(req: FastifyRequest<AuthLoginRequest & SensorsParamsRequest & SensorsHistoryRequest>, reply: FastifyReply): FastifyReply {
    try {
      const sensor = this.visibleSensor(req, req.params.id);
      if (!sensor) {
        return reply.code(404).send({ statusCode: 404, message: 'Sensor not found' });
      }
      const history = this.service.getHistory(req.params.id, req.query.limit) ?? [];
      if (req.locals.access.full) return reply.code(200).send({ history });
      const hidden = hiddenFromViewer(sensor);
      return reply.code(200).send({ history: history.filter((entry) => !hidden(entry.timestamp)) });
    } catch (error: any) {
      return reply.code(500).send({ statusCode: 500, message: error.message });
    }
  }

  public async delete(req: FastifyRequest<AuthLoginRequest & SensorsParamsRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const sensor = this.visibleSensor(req, req.params.id);
      if (sensor && !configuresSensor(req.locals.access, sensor)) {
        return reply.code(403).send({ statusCode: 403, message: 'Forbidden' });
      }
      const result = sensor ? await this.service.delete(req.params.id) : 'not-found';
      if (result === 'not-found') {
        return reply.code(404).send({ statusCode: 404, message: 'Sensor not found' });
      }
      if (result === 'connected') {
        return reply.code(409).send({ statusCode: 409, message: 'Sensor is still provided by its plugin' });
      }
      return reply.code(204).send();
    } catch (error: any) {
      return reply.code(500).send({ statusCode: 500, message: error.message });
    }
  }

  public async deleteBulk(req: FastifyRequest<AuthLoginRequest & SensorsBulkDeleteRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      let deleted = 0;
      const skipped: string[] = [];
      for (const id of req.body.ids) {
        const result = this.configures(req, id) && (await this.service.delete(id));
        if (result === 'ok') deleted++;
        else skipped.push(id);
      }
      return reply.code(200).send({ deleted, skipped });
    } catch (error: any) {
      return reply.code(500).send({ statusCode: 500, message: error.message });
    }
  }

  public async command(req: FastifyRequest<AuthLoginRequest & SensorsParamsRequest & SensorsCommandRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const sensor = this.visibleSensor(req, req.params.id);
      if (sensor && !switchesSensor(req.locals.access, sensor)) {
        return reply.code(403).send({ statusCode: 403, message: 'Forbidden' });
      }
      req.locals.right = sensor && sensorAccess(sensor.type).write;
      const result = sensor ? await this.service.command(req.params.id, req.body.property, req.body.value) : 'not-found';
      if (typeof result === 'object') return reply.code(400).send({ statusCode: 400, message: result.rejected });

      switch (result) {
        case 'not-found':
          return reply.code(404).send({ statusCode: 404, message: 'Sensor not found' });
        case 'read-only':
          return reply.code(400).send({ statusCode: 400, message: 'Sensor is read-only' });
        case 'disconnected':
          return reply.code(409).send({ statusCode: 409, message: 'Sensor is not connected' });
        case 'ok':
          return reply.code(204).send();
      }
    } catch (error: any) {
      return reply.code(500).send({ statusCode: 500, message: error.message });
    }
  }

  private visibleSensor(req: FastifyRequest<AuthLoginRequest>, id: string): TransformedSensor | undefined {
    const sensor = this.service.getById(id);
    if (!sensor || !readsSensor(req.locals.access, sensor)) return undefined;
    req.locals.cameraIds = sensor.assignedCameraIds;
    return sensor;
  }

  private async roomIdFor(roomId: string | null): Promise<string> {
    return roomId ?? (await new RoomsService().fallback()).id;
  }

  private configures(req: FastifyRequest<AuthLoginRequest>, id: string): boolean {
    const sensor = this.service.getById(id);
    return !!sensor && configuresSensor(req.locals.access, sensor);
  }

  private configuresDevice(req: FastifyRequest<AuthLoginRequest>, deviceId: string): boolean {
    const registry = inject('sensorRegistry');
    return !!registry.getDevice(deviceId) && registry.getDeviceMembers(deviceId).every((record) => configuresSensor(req.locals.access, record));
  }

  private configuresCameras({ locals: { access } }: FastifyRequest<AuthLoginRequest>, cameraIds: string[]): boolean {
    return cameraIds.every((cameraId) => access.can('settings:write', cameraId));
  }
}
