import type { AssistantThreadGroupKey } from '@/common/assistantThreads.js';
import type { InterfaceKey } from '@camera.ui/locales/interface';
import type { AssistantThreadSummary } from '@shared/types';

export const ASSISTANT_SIDEBAR_WIDTH = 288;

export const THREAD_TIME: Intl.DateTimeFormatOptions = { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' };

export const THREAD_GROUP_LABELS: Record<AssistantThreadGroupKey, InterfaceKey> = {
  pinned: 'assistant.conversation.pinned',
  today: 'common.time.today',
  yesterday: 'common.time.yesterday',
  week: 'assistant.conversation.last_week',
  month: 'assistant.conversation.last_month',
  older: 'assistant.conversation.older',
};

export interface CuiAssistantSidebarProps {
  threads: AssistantThreadSummary[];
  activeId: string | null;
  isOpen: boolean;
  isOverlay: boolean;
  loading?: boolean;
  collapsible?: boolean;
}

export interface CuiAssistantSidebarEmits {
  (e: 'select', threadId: string): void;
  (e: 'create'): void;
  (e: 'delete', threadId: string): void;
  (e: 'deleteAll'): void;
  (e: 'close'): void;
}
