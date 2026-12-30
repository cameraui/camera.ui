import { inject, tryInject } from '../container.js';
import { accessOfToken } from './grants.js';

import type { Access } from './access.js';

export function accessPerToken(): (tokenId: string) => Access | undefined {
  const accesses = new Map<string, Access | undefined>();

  return (tokenId) => {
    if (!accesses.has(tokenId)) {
      const token = inject('dbs').tokensDB.get(tokenId);
      accesses.set(tokenId, token && accessOfToken(token));
    }
    return accesses.get(tokenId);
  };
}

export function accessChanged(): void {
  tryInject('socketService')?.refreshAccess();
  tryInject('relayRegistry')?.refreshAccess();
  tryInject('rtspAccess')?.recheck();
}
