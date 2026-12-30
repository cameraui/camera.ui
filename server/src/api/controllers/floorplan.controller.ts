import { visibleFloorPlan, withHiddenPlacements } from '../../access/visible.js';
import { CatalogConflictError, FloorPlanService, PlanConflictError } from '../services/floorplan.service.js';

import type { FastifyReply, FastifyRequest } from 'fastify';
import type { PutFloorPlanInput } from '../schemas/floorplan.schema.js';
import type { AuthLoginRequest } from '../types/index.js';

export class FloorPlanController {
  private service: FloorPlanService;

  constructor() {
    this.service = new FloorPlanService();
  }

  public get(req: FastifyRequest<AuthLoginRequest>, reply: FastifyReply): FastifyReply {
    try {
      return reply.code(200).send(visibleFloorPlan(req.locals.access, this.service.get()));
    } catch (error: any) {
      return reply.code(500).send({ statusCode: 500, message: error.message });
    }
  }

  public async replace(
    req: FastifyRequest<AuthLoginRequest & { Body: PutFloorPlanInput; Querystring: { version?: number } }>,
    reply: FastifyReply,
  ): Promise<FastifyReply> {
    try {
      const { access } = req.locals;
      const plan = withHiddenPlacements(access, this.service.get(), req.body);
      if (!(await this.service.rearranges(access, plan))) {
        return reply.code(403).send({ statusCode: 403, message: 'Forbidden: the plan moves cameras of others' });
      }
      return reply.code(200).send(visibleFloorPlan(access, await this.service.replace(plan, req.query.version)));
    } catch (error: any) {
      if (error instanceof CatalogConflictError || error instanceof PlanConflictError) {
        return reply.code(409).send({ statusCode: 409, message: error.message });
      }
      return reply.code(500).send({ statusCode: 500, message: error.message });
    }
  }
}
