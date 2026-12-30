import type { AccessRight } from '@camera.ui/sdk';

export type AuditResult = 'done' | 'refused' | 'failed';

export interface AuditNamed {
  id: string;
  name?: string;
}

export interface AuditTarget extends Partial<AuditNamed> {
  type: string;
}

export interface AuditVia {
  kind: 'session' | 'token' | 'app' | 'assistant';
  name?: string;
}

export interface AuditEntry {
  time: number;
  until?: number;
  count?: number;
  user?: AuditNamed;
  via?: AuditVia;
  address?: string;
  right?: AccessRight;
  action: string;
  cameras?: AuditNamed[];
  targets?: AuditTarget[];
  fields?: string[];
  unread?: boolean;
  change?: { before?: unknown; after?: unknown };
  result?: AuditResult;
}

export type AuditRecord = Omit<AuditEntry, 'time' | 'until' | 'count'>;

export interface AuditItem extends AuditEntry {
  id: string;
  summary?: string;
}

export interface AuditPage {
  entries: AuditItem[];
  next?: string;
}
