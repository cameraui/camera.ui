import { carriersOf, managesRole } from '../../access/authority.js';
import { BUILTIN_ROLES, builtinRole } from '../../access/roles.js';
import { RolesService } from '../services/roles.service.js';

import type { AccessRights } from '@camera.ui/sdk/internal';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { DBRole } from '../database/types.js';
import type { CreateRoleInput, PatchRoleInput } from '../schemas/roles.schema.js';
import type { AuthLoginRequest, RoleView } from '../types/index.js';

type RoleRequest = AuthLoginRequest & { Params: { roleid: string } };

export class RolesController {
  private service: RolesService;

  constructor() {
    this.service = new RolesService();
  }

  public list(_req: FastifyRequest<AuthLoginRequest>, reply: FastifyReply): FastifyReply {
    try {
      const builtin = Object.entries(BUILTIN_ROLES).map(([id, rights]) => view({ _id: id, name: id, rights }, true));
      return reply.code(200).send([...builtin, ...this.service.list().map((role) => view(role))]);
    } catch (error: any) {
      return reply.code(500).send({ statusCode: 500, message: error.message });
    }
  }

  public async insert(req: FastifyRequest<AuthLoginRequest & { Body: CreateRoleInput }>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const refusal = this.changeRefusal(req, '', [req.body.rights]) ?? this.nameRefusal(req.body.name);
      if (refusal) return reply.code(refusal.statusCode).send(refusal);

      return reply.code(201).send(view(await this.service.create(req.body)));
    } catch (error: any) {
      return reply.code(500).send({ statusCode: 500, message: error.message });
    }
  }

  public async patchById(req: FastifyRequest<RoleRequest & { Body: PatchRoleInput }>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const role = this.service.findById(req.params.roleid);
      if (!role) return this.missing(req, reply);

      const refusal = this.changeRefusal(req, role._id, [role.rights, req.body.rights ?? role.rights]) ?? this.nameRefusal(req.body.name, role._id);
      if (refusal) return reply.code(refusal.statusCode).send(refusal);

      return reply.code(200).send(view((await this.service.patch(role._id, req.body)) ?? role));
    } catch (error: any) {
      return reply.code(500).send({ statusCode: 500, message: error.message });
    }
  }

  public async removeById(req: FastifyRequest<RoleRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const role = this.service.findById(req.params.roleid);
      if (!role) return this.missing(req, reply);

      const refusal = this.changeRefusal(req, role._id, [role.rights]);
      if (refusal) return reply.code(refusal.statusCode).send(refusal);

      if (carriersOf(role._id).length > 0) return reply.code(409).send({ statusCode: 409, message: 'Role is still in use' });

      await this.service.remove(role._id);
      return reply.code(204).send();
    } catch (error: any) {
      return reply.code(500).send({ statusCode: 500, message: error.message });
    }
  }

  private missing(req: FastifyRequest<RoleRequest>, reply: FastifyReply): FastifyReply {
    if (builtinRole(req.params.roleid)) return reply.code(409).send({ statusCode: 409, message: 'Built-in roles can not be changed' });
    return reply.code(404).send({ statusCode: 404, message: 'Role not exists' });
  }

  private changeRefusal(req: FastifyRequest<AuthLoginRequest>, roleId: string, versions: AccessRights[]): { statusCode: number; message: string } | undefined {
    const { access, user } = req.locals;
    if (managesRole(access, user!._id, roleId, versions)) return undefined;
    return { statusCode: 403, message: 'Forbidden: nobody can grant more than their own access' };
  }

  private nameRefusal(name: string | undefined, ownId?: string): { statusCode: number; message: string } | undefined {
    const taken = name === undefined ? undefined : this.service.findByName(name);
    return taken && taken._id !== ownId ? { statusCode: 409, message: 'Role already exists' } : undefined;
  }
}

function view({ _id, name, rights }: DBRole, builtin = false): RoleView {
  return { id: _id, name, rights, builtin, users: carriersOf(_id).length };
}
