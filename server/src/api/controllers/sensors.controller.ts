import { forViewer, hiddenFromViewer } from '../../sensors/privacy.js';
import { isAdminRequest } from '../middlewares/authPermission.middleware.js';
import { SensorsService } from '../services/sensors.service.js';

import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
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
      const sensors = this.service.list(req.query.camera);
      return reply.code(200).send({ sensors: isAdminRequest(req) ? sensors : sensors.map((sensor) => forViewer(sensor, sensor)) });
    } catch (error: any) {
      return reply.code(500).send({ statusCode: 500, message: error.message });
    }
  }

  public getById(req: FastifyRequest<AuthLoginRequest & SensorsParamsRequest>, reply: FastifyReply): FastifyReply {
    try {
      const sensor = this.service.getById(req.params.id);
      if (!sensor) {
        return reply.code(404).send({ statusCode: 404, message: 'Sensor not found' });
      }
      return reply.code(200).send(isAdminRequest(req) ? sensor : forViewer(sensor, sensor));
    } catch (error: any) {
      return reply.code(500).send({ statusCode: 500, message: error.message });
    }
  }

  public async createVirtual(req: FastifyRequest<AuthLoginRequest & SensorsCreateVirtualRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const sensor = await this.service.createVirtual(req.body);
      return reply.code(201).send(sensor);
    } catch (error: any) {
      return reply.code(400).send({ statusCode: 400, message: error.message });
    }
  }

  public async update(req: FastifyRequest<AuthLoginRequest & SensorsParamsRequest & SensorsPatchRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const sensor = await this.service.patch(req.params.id, req.body);
      if (!sensor) {
        return reply.code(404).send({ statusCode: 404, message: 'Sensor not found' });
      }
      return reply.code(200).send(sensor);
    } catch (error: any) {
      return reply.code(400).send({ statusCode: 400, message: error.message });
    }
  }

  public createDevice(req: FastifyRequest<AuthLoginRequest & SensorDevicesCreateRequest>, reply: FastifyReply): FastifyReply {
    try {
      return reply.code(201).send({ sensors: this.service.createDevice(req.body) });
    } catch (error: any) {
      return reply.code(400).send({ statusCode: 400, message: error.message });
    }
  }

  public async updateDevice(req: FastifyRequest<AuthLoginRequest & SensorsParamsRequest & SensorDevicesPatchRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const sensors = await this.service.patchDevice(req.params.id, req.body);
      if (!sensors) {
        return reply.code(404).send({ statusCode: 404, message: 'Sensor device not found' });
      }
      return reply.code(200).send({ sensors });
    } catch (error: any) {
      return reply.code(400).send({ statusCode: 400, message: error.message });
    }
  }

  public async deleteDevice(req: FastifyRequest<AuthLoginRequest & SensorsParamsRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      if (!(await this.service.deleteDevice(req.params.id))) {
        return reply.code(404).send({ statusCode: 404, message: 'Sensor device not found' });
      }
      return reply.code(204).send();
    } catch (error: any) {
      return reply.code(500).send({ statusCode: 500, message: error.message });
    }
  }

  public getHistory(req: FastifyRequest<AuthLoginRequest & SensorsParamsRequest & SensorsHistoryRequest>, reply: FastifyReply): FastifyReply {
    try {
      const history = this.service.getHistory(req.params.id, req.query.limit);
      if (!history) {
        return reply.code(404).send({ statusCode: 404, message: 'Sensor not found' });
      }
      if (isAdminRequest(req)) return reply.code(200).send({ history });
      const hidden = hiddenFromViewer(this.service.getById(req.params.id)!);
      return reply.code(200).send({ history: history.filter((entry) => !hidden(entry.timestamp)) });
    } catch (error: any) {
      return reply.code(500).send({ statusCode: 500, message: error.message });
    }
  }

  public async delete(req: FastifyRequest<AuthLoginRequest & SensorsParamsRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const result = await this.service.delete(req.params.id);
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
        const result = await this.service.delete(id);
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
      const result = await this.service.command(req.params.id, req.body.property, req.body.value);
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
}
