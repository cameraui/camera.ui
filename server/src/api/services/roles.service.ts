import { randomUUID } from 'node:crypto';

import { accessChanged } from '../../access/effective.js';
import { inject } from '../../container.js';

import type { Database } from '../database/index.js';
import type { DBRole } from '../database/types.js';
import type { CreateRoleInput, PatchRoleInput } from '../schemas/roles.schema.js';

export class RolesService {
  private dbs: Database;

  constructor() {
    this.dbs = inject('dbs');
  }

  public list(): DBRole[] {
    return [...this.dbs.rolesDB.getRange()].map(({ value }) => value);
  }

  public findById(id: string): DBRole | undefined {
    return this.dbs.rolesDB.get(id);
  }

  public findByName(name: string): DBRole | undefined {
    const wanted = name.toLowerCase();
    return this.list().find((role) => role.name.toLowerCase() === wanted);
  }

  public async create({ name, rights }: CreateRoleInput): Promise<DBRole> {
    const role: DBRole = { _id: randomUUID(), name, rights };
    await this.dbs.rolesDB.put(role._id, role);
    return role;
  }

  public async patch(id: string, patch: PatchRoleInput): Promise<DBRole | undefined> {
    // the rights are replaced as a whole, a missing area is one without access
    const role = await this.dbs.commit(this.dbs.rolesDB, id, (current) => current && { ...current, ...patch });
    if (role && patch.rights) accessChanged();
    return role;
  }

  public async remove(id: string): Promise<void> {
    await this.dbs.rolesDB.remove(id);
  }
}
