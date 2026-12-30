<template>
  <div class="flex flex-col gap-3">
    <CuiDataTable ref="tableRef" :value="shares" :loading="isLoading" striped-rows size="small" class="text-sm">
      <template #empty>
        <div class="text-center text-muted py-4">{{ $t('cameras.share.empty') }}</div>
      </template>
      <Column field="label" sortable :header="$t('cameras.share.label')">
        <template #body="{ data }">
          <span :data-row-id="data._id">{{ data.label || '—' }}</span>
        </template>
      </Column>
      <Column field="sourceName" sortable :header="$t('cameras.source.label')">
        <template #body="{ data }">{{ data.sourceName || '—' }}</template>
      </Column>
      <Column field="createdAt" sortable :header="$t('cameras.share.created')">
        <template #body="{ data }">{{ formatDateTime(data.createdAt) }}</template>
      </Column>
      <Column field="expiresAt" sortable :header="$t('cameras.share.expires')">
        <template #body="{ data }">{{ formatDateTime(data.expiresAt) }}</template>
      </Column>
      <Column field="currentViewers" sortable :header="$t('cameras.share.viewers')">
        <template #body="{ data }"> {{ data.currentViewers }}{{ data.maxViewers > 0 ? ` / ${data.maxViewers}` : '' }} </template>
      </Column>
      <Column header-class="p-0 pr-2" class="p-0 pr-2 cui-entry-cell">
        <template #body>
          <div class="cui-entry-tools justify-end">
            <CuiEntryMore @click="menu.openFrom" />
          </div>
        </template>
      </Column>
    </CuiDataTable>
  </div>
</template>

<script setup lang="ts">
import CopyIcon from '~icons/fluent/copy-16-filled';
import DeleteIcon from '~icons/mdi/delete-outline';

import { SharesQuery } from '@/api/routes/shares.js';
import { entryRowId } from '@/common/entryMenu.js';
import { SHARE_SERVICE_URL } from '@/common/constants.js';
import { formatDateTime } from '@/common/format.js';
import { copyToClipboard as copy } from '@/common/utils.js';

import type { MenuItem } from '../CuiMenu/types.js';
import type { CuiCameraSharesProps } from './types.js';

const sharesQuery = new SharesQuery();

const props = defineProps<CuiCameraSharesProps>();

const toast = useCuiToast();
const { t } = useI18n();

const { data: sharesData, isLoading } = sharesQuery.getSharesQuery(computed(() => props.cameraId));
const { mutateAsync: revokeShare } = sharesQuery.revokeShareQuery();

const tableRef = useTemplateRef('tableRef');

const menu = useEntryMenu(tableRef, { selector: '.p-datatable-tbody > tr', items: shareMenuItems });

const shares = computed(() => sharesData.value ?? []);

function shareMenuItems(entry: HTMLElement): MenuItem[] {
  const id = entryRowId(entry);
  if (!id) return [];
  return [
    { key: 'copy', label: t('cameras.share.copy_link'), icon: CopyIcon, onClick: () => copyLink(id) },
    {
      key: 'revoke',
      label: t('common.action.revoke'),
      icon: DeleteIcon,
      buttonProps: { severity: 'danger' },
      hide: !can('shares:write', props.cameraId),
      onClick: () => onRevoke(id),
    },
  ];
}

async function copyLink(id: string) {
  const copied = await copy(`${SHARE_SERVICE_URL}/${id}`);
  toast.add({ severity: copied ? 'success' : 'error', detail: t(copied ? 'common.message.copied' : 'common.message.copy_failed'), life: 3000 });
}

async function onRevoke(token: string) {
  await revokeShare({ token });
}
</script>
