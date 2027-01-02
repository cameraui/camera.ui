import { AutomationAccessError, automationRefusal } from '../../access/automations.js';
import { getPluginMethodsForClient } from '../../automations/pluginMethodRegistry.js';
import { inject } from '../../container.js';
import { getAutomationBlueprint, getAutomationCatalog, invalidateAutomationRegistry } from '../../utils/automation-registry/index.js';
import { AutomationsService, withoutRequestDetails, withoutRequestSecrets, withoutTriggerSecrets } from '../services/automations.service.js';
import { collectBulk } from '../utils/bulk.js';

import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { AutomationEditor } from '../../access/automations.js';
import type { DBAutomation, DBAutomationNode } from '../database/types.js';
import type {
  AuthLoginRequest,
  AutomationsBulkDeleteRequest,
  AutomationsBulkPatchRequest,
  AutomationsClearVariableRequest,
  AutomationsCreateRequest,
  AutomationsDraftRequest,
  AutomationsImportRequest,
  AutomationsParamsGeofenceRequest,
  AutomationsParamsRequest,
  AutomationsParamsWebhookRequest,
  AutomationsPatchRequest,
  AutomationsStoreParamsRequest,
  AutomationsStoreQueryRequest,
  ShownAutomation,
} from '../types/index.js';

function maskAutomation<T extends Pick<DBAutomation, 'nodes'>>(automation: T, masked: (node: DBAutomationNode) => DBAutomationNode['data']): T {
  return { ...automation, nodes: automation.nodes.map((node) => ({ ...node, data: withoutTriggerSecrets(masked(node)) })) };
}

function editorOf({ locals: { access, user } }: FastifyRequest<AuthLoginRequest>): AutomationEditor {
  return { access, userId: user!._id };
}

function shownAutomation(req: FastifyRequest<AuthLoginRequest>, automation: DBAutomation): ShownAutomation {
  const { access } = req.locals;
  if (access.can('automations:write')) {
    const lockedBy = automationRefusal(editorOf(req), automation.nodes);
    return lockedBy ? { ...maskAutomation(automation, withoutRequestDetails), lockedBy } : automation;
  }
  if (access.can('automations:read')) return maskAutomation(automation, withoutRequestDetails);
  const nodes = automation.nodes.filter((node) => node.type === 'trigger-manual').map((node) => ({ ...node, data: {} }));
  return { ...automation, nodes, edges: [] };
}

function sendError(req: FastifyRequest<AuthLoginRequest>, reply: FastifyReply, error: Error): FastifyReply {
  if (!(error instanceof AutomationAccessError)) return reply.code(500).send({ statusCode: 500, message: error.message });
  if (error.right) req.locals.right = error.right;
  return reply.code(403).send({ statusCode: 403, message: error.message, lockedBy: error.refusal });
}

export class AutomationsController {
  private service: AutomationsService;

  constructor(_app: FastifyInstance) {
    this.service = new AutomationsService();
  }

  public list(req: FastifyRequest<AuthLoginRequest>, reply: FastifyReply): FastifyReply {
    try {
      return reply.code(200).send(this.service.list().map((automation) => shownAutomation(req, automation)));
    } catch (error: any) {
      return reply.code(500).send({ statusCode: 500, message: error.message });
    }
  }

  public getById(req: FastifyRequest<AuthLoginRequest & AutomationsParamsRequest>, reply: FastifyReply): FastifyReply {
    try {
      const automation = this.service.getById(req.params.id);
      if (!automation) {
        return reply.code(404).send({ statusCode: 404, message: 'Automation not found' });
      }
      return reply.code(200).send(shownAutomation(req, automation));
    } catch (error: any) {
      return reply.code(500).send({ statusCode: 500, message: error.message });
    }
  }

  public async create(req: FastifyRequest<AuthLoginRequest & AutomationsCreateRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const automation = await this.service.create(req.body, editorOf(req));
      return reply.code(201).send(automation);
    } catch (error: any) {
      return sendError(req, reply, error);
    }
  }

  public async update(req: FastifyRequest<AuthLoginRequest & AutomationsParamsRequest & AutomationsPatchRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const automation = await this.service.update(req.params.id, req.body, editorOf(req));
      if (!automation) {
        return reply.code(404).send({ statusCode: 404, message: 'Automation not found' });
      }
      return reply.code(200).send(automation);
    } catch (error: any) {
      return sendError(req, reply, error);
    }
  }

  public async delete(req: FastifyRequest<AuthLoginRequest & AutomationsParamsRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const success = await this.service.delete(req.params.id, editorOf(req));
      if (!success) {
        return reply.code(404).send({ statusCode: 404, message: 'Automation not found' });
      }
      return reply.code(200).send({ statusCode: 200, message: 'Automation deleted' });
    } catch (error: any) {
      return sendError(req, reply, error);
    }
  }

  public async updateBulk(req: FastifyRequest<AuthLoginRequest & AutomationsBulkPatchRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const result = await collectBulk(req.body.ids, async (id) => {
        const automation = await this.service.update(id, req.body.data, editorOf(req));
        if (!automation) throw new Error('Automation not found');
      });
      return reply.code(200).send(result);
    } catch (error: any) {
      return reply.code(500).send({ statusCode: 500, message: error.message });
    }
  }

  public async deleteBulk(req: FastifyRequest<AuthLoginRequest & AutomationsBulkDeleteRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const result = await collectBulk(req.body.ids, async (id) => {
        const success = await this.service.delete(id, editorOf(req));
        if (!success) throw new Error('Automation not found');
      });
      return reply.code(200).send(result);
    } catch (error: any) {
      return reply.code(500).send({ statusCode: 500, message: error.message });
    }
  }

  public async importBlueprint(req: FastifyRequest<AuthLoginRequest & AutomationsImportRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const automation = await this.service.importBlueprint(req.body, editorOf(req));
      return reply.code(201).send(automation);
    } catch (error: any) {
      return sendError(req, reply, error);
    }
  }

  public exportBlueprint(req: FastifyRequest<AuthLoginRequest & AutomationsParamsRequest>, reply: FastifyReply): FastifyReply {
    try {
      const blueprint = this.service.exportBlueprint(req.params.id);
      if (!blueprint) {
        return reply.code(404).send({ statusCode: 404, message: 'Automation not found' });
      }
      // a blueprint gets shared, strip secrets for every role
      const editable = req.locals.access.can('automations:write') && !automationRefusal(editorOf(req), blueprint.nodes);
      return reply.code(200).send(maskAutomation(blueprint, editable ? withoutRequestSecrets : withoutRequestDetails));
    } catch (error: any) {
      return reply.code(500).send({ statusCode: 500, message: error.message });
    }
  }

  public async storeList(req: FastifyRequest<AuthLoginRequest & AutomationsStoreQueryRequest>, reply: FastifyReply): Promise<FastifyReply> {
    if (req.query.refresh) {
      invalidateAutomationRegistry();
    }

    const catalog = await getAutomationCatalog();
    const result = Object.entries(catalog).map(([id, entry]) => ({ id, ...entry }));
    return reply.code(200).send(result);
  }

  public async storeItem(req: FastifyRequest<AuthLoginRequest & AutomationsStoreParamsRequest>, reply: FastifyReply): Promise<FastifyReply> {
    const catalog = await getAutomationCatalog();
    const entry = catalog[req.params.id];
    if (!entry) {
      return reply.code(404).send({ statusCode: 404, message: 'Automation not found in store' });
    }

    const file = entry.blueprint.split('/').pop() ?? '';
    const blueprint = await getAutomationBlueprint(file);
    if (!blueprint) {
      return reply.code(404).send({ statusCode: 404, message: 'Blueprint not found in store' });
    }

    return reply.code(200).send({ id: req.params.id, ...entry, blueprint });
  }

  public async trigger(req: FastifyRequest<AuthLoginRequest & AutomationsParamsRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const engine = inject('automationEngine');
      const output = await engine.triggerManually(req.params.id);
      return reply.code(200).send({ statusCode: 200, message: 'Automation triggered', output });
    } catch (error: any) {
      return reply.code(500).send({ statusCode: 500, message: error.message });
    }
  }

  public listVariables(_req: FastifyRequest<AuthLoginRequest>, reply: FastifyReply): FastifyReply {
    return reply.code(200).send(inject('automationMemory').entries());
  }

  public clearVariable(req: FastifyRequest<AuthLoginRequest & AutomationsClearVariableRequest>, reply: FastifyReply): FastifyReply {
    const { scope, flowId, name } = req.body;
    const cleared = inject('automationMemory').clear(scope, flowId ?? '', name);
    return reply.code(cleared ? 204 : 404).send(cleared ? undefined : { statusCode: 404, message: 'Variable not found' });
  }

  public async draft(req: FastifyRequest<AuthLoginRequest & AutomationsDraftRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const draft = await inject('assistantManager').draftAutomation(req.locals.user!, req.locals.access, req.body.text, { language: req.body.language });
      return reply.code(200).send(draft);
    } catch (error: any) {
      const statusCode = error.statusCode ?? 400;
      return reply.code(statusCode).send({ statusCode, message: error.message });
    }
  }

  public pluginMethods(_req: FastifyRequest, reply: FastifyReply): FastifyReply {
    return reply.code(200).send(getPluginMethodsForClient());
  }

  public listRuns(req: FastifyRequest<AuthLoginRequest & AutomationsParamsRequest>, reply: FastifyReply): FastifyReply {
    try {
      const automation = this.service.getById(req.params.id);
      if (!automation) {
        return reply.code(404).send({ statusCode: 404, message: 'Automation not found' });
      }
      const live = inject('automationEngine').liveRun(req.params.id);
      return reply.code(200).send([...(live ? [live] : []), ...this.service.listRuns(req.params.id)]);
    } catch (error: any) {
      return reply.code(500).send({ statusCode: 500, message: error.message });
    }
  }

  public async webhook(req: FastifyRequest<AuthLoginRequest & AutomationsParamsRequest & AutomationsParamsWebhookRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const engine = inject('automationEngine');
      const result = await engine.triggerWebhook(req.params.webhookId, req.body, req.method, req.headers as Record<string, string>);

      if (result.error) {
        return reply.code(401).send({ statusCode: 401, message: result.error });
      }
      if (!result.triggered) {
        return reply.code(404).send({ statusCode: 404, message: 'Webhook not found' });
      }
      return reply.code(200).send({ statusCode: 200, message: 'Webhook processed' });
    } catch (error: any) {
      return reply.code(500).send({ statusCode: 500, message: error.message });
    }
  }

  public async location(req: FastifyRequest<AuthLoginRequest & AutomationsParamsRequest & AutomationsParamsGeofenceRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const engine = inject('automationEngine');
      const result = await engine.triggerGeofence(req.params.geofenceId, req.body, req.headers as Record<string, string>);

      if (result.error) {
        return reply.code(401).send({ statusCode: 401, message: result.error });
      }
      if (!result.triggered) {
        return reply.code(200).send({ statusCode: 200, message: 'Location received' });
      }
      return reply.code(200).send({ statusCode: 200, message: 'Geofence triggered' });
    } catch (error: any) {
      return reply.code(500).send({ statusCode: 500, message: error.message });
    }
  }
}
