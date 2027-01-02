import { managesUser } from '../../access/authority.js';
import { pluginSettingsRight } from '../../access/plugins.js';
import { CamerasService } from '../services/cameras.service.js';
import { UsersService } from '../services/users.service.js';
import { resolvePluginName } from '../utils/plugin.js';
import { notOnSharedAccount } from './authPermission.middleware.js';

import type { AccessRight } from '@camera.ui/sdk';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { AuthLoginRequest, PluginsParamsNameRequest } from '../types/index.js';

type Hook = (req: FastifyRequest<AuthLoginRequest>, reply: FastifyReply) => Promise<FastifyReply | undefined>;

export interface AccessHook extends Hook {
  rights: readonly AccessRight[];
}

export function needs(...rights: AccessRight[]): AccessHook {
  return withRights(rights, async (req, reply) => {
    const right = rights.find((candidate) => req.locals.access.canSomewhere(candidate));
    req.locals.right = right ?? rights[0];
    return right ? undefined : forbidden(reply);
  });
}

export function needsOnCamera(...rights: AccessRight[]): AccessHook {
  return withRights(rights, async (req, reply) => {
    const { access } = req.locals;
    const { cameraname, frameworkername } = req.params as Record<string, string | undefined>;
    const nameOrId = (cameraname ?? frameworkername)!;
    const cameras = new CamerasService();
    const camera = cameras.findByName(nameOrId) ?? cameras.findById(nameOrId);
    if (!camera || !access.sees(camera._id)) {
      return reply.code(404).send({ statusCode: 404, message: 'Camera not exists' });
    }

    const right = rights.find((candidate) => access.can(candidate, camera._id));
    req.locals.right = right ?? rights[0];
    req.locals.cameraIds = [camera._id];
    return right || !rights.length ? undefined : forbidden(reply);
  });
}

export function needsOnPluginSettings(level: 'read' | 'write'): AccessHook {
  return withRights([`plugins:${level}`, `recording_settings:${level}`], async (req, reply) => {
    const right = pluginSettingsRight(resolvePluginName(req.params as PluginsParamsNameRequest['Params']), level);
    req.locals.right = right;
    return req.locals.access.can(right) ? undefined : forbidden(reply);
  });
}

export function needsOnUser(right: 'users:read' | 'users:write'): AccessHook {
  return withRights([right], async (req, reply) => {
    const { access } = req.locals;
    const { username } = req.params as { username: string };

    req.locals.right = right;
    if (!access.can(right)) return forbidden(reply);

    const user = new UsersService().findByName(username);
    if (user && managesUser(access, user)) return undefined;
    return reply.code(404).send({ statusCode: 404, message: 'User not exists' });
  });
}

export function ownAccountOr(right: 'users:read' | 'users:write'): AccessHook {
  const onUser = needsOnUser(right);
  return withRights([right], async (req, reply) => {
    const own = (req.params as { username: string }).username === req.locals.user?.username;
    if (!own) return onUser(req, reply);
    return right === 'users:write' ? notOnSharedAccount(req, reply) : undefined;
  });
}

function withRights(rights: readonly AccessRight[], hook: Hook): AccessHook {
  return Object.assign(hook, { rights });
}

function forbidden(reply: FastifyReply): FastifyReply {
  return reply.code(403).send({ statusCode: 403, message: 'Forbidden' });
}
