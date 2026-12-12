import TrashIcon from '~icons/mdi/delete-outline';
import RenameIcon from '~icons/mdi/pencil-outline';
import UnpinIcon from '~icons/mdi/pin-off-outline';
import PinIcon from '~icons/mdi/pin-outline';

import { AssistantQuery } from '@/api/routes/assistant.js';
import { asyncComponent } from '@/common/asyncComponent.js';
import CuiAssistantThreadPreview from '@/components/CuiAssistantThreadPreview/CuiAssistantThreadPreview.vue';

import type { AssistantProfileNameProps } from '@/components/CuiDialog/templates/AssistantProfileName/types.js';
import type { EntryMenuPreview } from '@/components/CuiEntryMenu/types.js';
import type { MenuItem } from '@/components/CuiMenu/types.js';
import type { AssistantThreadSummary } from '@shared/types';
import type { MaybeElementRef } from '@vueuse/core';

const AssistantProfileName = asyncComponent(() => import('@/components/CuiDialog/templates/AssistantProfileName/AssistantProfileName.vue'));

const PREVIEW_WIDTH = 340;

export function useAssistantThreadMenu(target: MaybeElementRef, options: { threads: () => AssistantThreadSummary[]; remove: (threadId: string) => void }) {
  const { t, locale } = useI18n();
  const dialog = useCuiDialog();
  const patchMutation = new AssistantQuery().patchThreadMutation();

  function threadOf(entry: HTMLElement): AssistantThreadSummary | undefined {
    return options.threads().find((thread) => thread.id === entry.dataset.threadId);
  }

  function rename(thread: AssistantThreadSummary): void {
    dialog.openComponentDialog<AssistantProfileNameProps>(AssistantProfileName, {
      data: {
        title: t('views.assistant.rename_conversation'),
        confirmText: t('components.form.button.save'),
        contentProps: { name: thread.title, placeholder: t('views.assistant.conversation_title'), hint: '' },
      },
      onConfirm: async (title: string | null) => {
        if (title && title !== thread.title) await patchMutation.mutateAsync({ threadId: thread.id, title });
      },
    });
  }

  function items(entry: HTMLElement): MenuItem[] {
    const thread = threadOf(entry);
    if (!thread) return [];
    return [
      {
        key: 'pin',
        label: thread.pinned ? t('views.assistant.unpin_conversation') : t('views.assistant.pin_conversation'),
        icon: thread.pinned ? UnpinIcon : PinIcon,
        onClick: () => patchMutation.mutate({ threadId: thread.id, pinned: !thread.pinned }),
      },
      { key: 'rename', label: t('views.assistant.rename_conversation'), icon: RenameIcon, onClick: () => rename(thread) },
      { key: 'delete', label: t('views.assistant.delete_conversation'), icon: TrashIcon, buttonProps: { severity: 'danger' }, onClick: () => options.remove(thread.id) },
    ];
  }

  function preview(entry: HTMLElement): EntryMenuPreview | undefined {
    const thread = threadOf(entry);
    if (!thread) return undefined;
    const subtitle = new Date(thread.updatedAt).toLocaleString(locale.value, { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
    return { width: PREVIEW_WIDTH, aspect: 4 / 3, title: thread.title, subtitle, content: { component: CuiAssistantThreadPreview, props: { threadId: thread.id } } };
  }

  return useEntryMenu(target, { selector: '[data-thread-id]', items, preview });
}
