import type { ScopedRights } from '@shared/types';

export interface CreateApiTokenProps {
  existingNames: string[];
}

export interface NewApiToken {
  name: string;
  limit?: ScopedRights;
}
