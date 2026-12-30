import { inject } from '../container.js';

import type { AccessScope } from './access.js';

export async function forgetInScopes(kind: 'rooms' | 'cameras', ids: readonly string[]): Promise<void> {
  const dbs = inject('dbs');
  const gone = new Set(ids);

  for (const { key } of dbs.usersDB.getRange()) {
    await dbs.commit(dbs.usersDB, key, (user) => (user && dropped(user.access?.map(({ scope }) => scope) ?? [], kind, gone) ? user : undefined));
  }
  for (const { key } of dbs.tokensDB.getRange()) {
    await dbs.commit(dbs.tokensDB, key, (token) => (token?.limit && dropped([token.limit.scope], kind, gone) ? token : undefined));
  }
}

function dropped(scopes: AccessScope[], kind: 'rooms' | 'cameras', gone: ReadonlySet<string>): boolean {
  let changed = false;
  for (const scope of scopes) {
    if (scope === 'all' || !scope[kind].some((id) => gone.has(id))) continue;
    scope[kind] = scope[kind].filter((id) => !gone.has(id));
    changed = true;
  }
  return changed;
}
