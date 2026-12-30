import type { AuditItem } from '@shared/types';
import type { AuditFilter } from '@/api/routes/audit.js';

export interface CuiAuditDetailProps {
  entry: AuditItem;
  closable?: boolean;
}

export interface CuiAuditDetailEmits {
  close: [];
  filter: [filter: Pick<AuditFilter, 'user' | 'camera'>];
}
