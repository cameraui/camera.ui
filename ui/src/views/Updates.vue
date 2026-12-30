<template>
  <div>
    <h1 v-if="!phoneChrome" class="page-title">
      {{ $t('navigation.page.updates') }}
    </h1>

    <CuiTopbarSlot position="left">
      <CuiTopbarBack fallback="/menu" />
    </CuiTopbarSlot>

    <CuiEditGate :editable="edits" />

    <div v-if="!status" class="w-full flex items-center justify-center py-16">
      <ProgressSpinner class="w-[30px] h-[30px] m-0" stroke-width="5" />
    </div>

    <div v-else class="flex flex-col gap-6">
      <Card class="cui-card">
        <template #content>
          <div v-if="runActive" class="flex items-center gap-4">
            <ProgressSpinner class="w-[26px] h-[26px] m-0 shrink-0" stroke-width="5" />
            <div class="flex flex-col field-switch-gap min-w-0 flex-1">
              <span class="text-sm font-bold text-color">
                {{
                  updatingItem
                    ? $t('updates.progress.updating_name', { name: updatingItem.name })
                    : restartingItem
                      ? $t('servers.connection.restarting')
                      : $t('updates.progress.preparing')
                }}
              </span>
              <Message severity="secondary" variant="simple" size="small" class="cui-input-switch-hint">
                {{ $t('updates.progress.steps_done', { done: runDone, total: runTotal }) }}
                <template v-if="serverPending"> · {{ $t('updates.progress.server_last') }}</template>
              </Message>
            </div>
            <Button
              v-if="edits"
              severity="secondary"
              class="cui-button-medium shrink-0"
              :disabled="cancelRequested"
              :label="cancelRequested ? $t('updates.progress.cancelling') : $t('common.action.cancel')"
              @click="updatesStore.cancelRun()"
            />
          </div>

          <div v-else-if="allUpToDate && nodeBlockedServer" class="flex items-center gap-4">
            <i-mdi:information-outline class="w-7 h-7 shrink-0 text-muted" />
            <div class="flex flex-col field-switch-gap min-w-0 flex-1">
              <span class="text-sm font-bold text-color">{{ $t('updates.page.server_needs_node', { version: nodeBlockedServer.latestVersion }) }}</span>
              <Message severity="secondary" variant="simple" size="small" class="cui-input-switch-hint">
                {{ blockedLabel(nodeBlockedServer) }}
              </Message>
            </div>
          </div>

          <div v-else-if="allUpToDate" class="flex items-center gap-4">
            <i-mdi:check-circle-outline class="w-7 h-7 shrink-0 text-success" />
            <div class="flex flex-col field-switch-gap min-w-0 flex-1">
              <span class="text-sm font-bold text-color">{{ $t('updates.page.all_up_to_date') }}</span>
              <Message severity="secondary" variant="simple" size="small" class="cui-input-switch-hint">
                {{ $t('updates.page.checked_at', { time: checkedAtLabel }) }}
              </Message>
            </div>
          </div>

          <div v-else class="flex flex-wrap items-center gap-4">
            <i-mdi:arrow-up-circle-outline class="w-7 h-7 shrink-0 text-primary" />
            <div class="flex flex-col field-switch-gap min-w-0 flex-1">
              <span class="text-sm font-bold text-color">{{ $t('updates.page.pending', { count: pendingCount }) }}</span>
              <Message severity="secondary" variant="simple" size="small" class="cui-input-switch-hint">
                {{ serverPending ? $t('updates.page.server_last_hint') : $t('updates.page.checked_at', { time: checkedAtLabel }) }}
              </Message>
            </div>
            <Button v-if="edits" class="cui-button-medium shrink-0 ml-auto" :disabled="busy" :label="$t('updates.page.update_all')" @click="updatesStore.updateAll()" />
          </div>
        </template>
      </Card>

      <div v-for="section in sections" :key="section.kind">
        <span class="card-title">{{ section.title }}</span>
        <Card class="cui-card">
          <template #content>
            <div class="flex flex-col">
              <div
                v-for="(item, index) in section.items"
                :key="item.id"
                class="flex items-center gap-4 py-3 cursor-pointer"
                :class="{ 'border-t border-surface': index > 0 }"
                @click="openItem(item)"
              >
                <ProgressSpinner v-if="item.status === 'updating' || item.status === 'restarting'" class="w-[22px] h-[22px] m-0 shrink-0" stroke-width="5" />
                <i-mdi:check-circle v-else-if="item.status === 'success' || item.status === 'uptodate'" class="w-[22px] h-[22px] shrink-0 text-success" />
                <i-mdi:alert-circle v-else-if="item.status === 'error'" class="w-[22px] h-[22px] shrink-0 text-red-500" />
                <i-mdi:information-outline v-else-if="item.status === 'blocked'" class="w-[22px] h-[22px] shrink-0 text-muted" />
                <i-mdi:arrow-up-circle v-else class="w-[22px] h-[22px] shrink-0 text-primary" />

                <div class="flex flex-col field-switch-gap min-w-0 flex-1">
                  <span class="text-sm font-bold text-color truncate">{{ item.name }}</span>
                  <span v-if="item.packageName" class="text-xs text-muted truncate">{{ item.packageName }}</span>
                  <Message severity="secondary" variant="simple" size="small" class="cui-input-switch-hint truncate">
                    <template v-if="item.status === 'error'">{{ item.error }}</template>
                    <template v-else-if="item.status === 'restarting'">{{ $t('servers.connection.restarting') }}</template>
                    <template v-else-if="item.status === 'blocked'">{{ blockedLabel(item) }}</template>
                    <template v-else-if="item.status === 'uptodate'">v{{ item.installedVersion }} · {{ $t('updates.page.up_to_date') }}</template>
                    <template v-else-if="item.status === 'success'">{{ $t('updates.page.updated_to', { version: item.latestVersion }) }}</template>
                    <template v-else>v{{ item.installedVersion }} → v{{ item.latestVersion }}</template>
                  </Message>
                </div>

                <Button
                  v-tooltip.top="{ value: $t('common.section.changelog') }"
                  severity="secondary"
                  text
                  rounded
                  class="cui-icon-md shrink-0"
                  @click.stop="openChangelog(item)"
                >
                  <template #icon>
                    <i-mdi:text-box-outline width="100%" height="100%" />
                  </template>
                </Button>
                <Button
                  v-if="canUpdate(item)"
                  severity="secondary"
                  class="cui-button-medium shrink-0"
                  :disabled="item.kind === 'server' ? busy : runActive || serverBusy"
                  :label="item.status === 'error' ? $t('common.action.retry') : $t('common.action.update')"
                  @click.stop="updatesStore.updateItem(item.id)"
                />
              </div>
            </div>
          </template>
        </Card>
      </div>
    </div>

    <CuiFloatingButtonGroup>
      <CuiFloatingButton
        :tooltip-props="{ value: $t('updates.page.check_now') }"
        :button-props="{ class: 'text-white', loading: isChecking, disabled: busy }"
        :icon="RefreshIcon"
        :icon-props="{ width: '100%', height: '100%' }"
        @click="updatesStore.refresh()"
      />
    </CuiFloatingButtonGroup>
  </div>
</template>

<script setup lang="ts">
import RefreshIcon from '~icons/mdi/refresh';

import { asyncComponent } from '@/common/asyncComponent.js';
import { formatTimeWithSeconds } from '@/common/format.js';

import type { UpdateChangelogProps } from '@/components/CuiDialog/templates/UpdateChangelog/types.js';
import type { UpdateItem, UpdateKind } from '@/stores/updates.js';

const UpdateChangelogDialog = asyncComponent(() => import('@/components/CuiDialog/templates/UpdateChangelog/UpdateChangelog.vue'));

const { t } = useI18n();
const router = useRouter();
const dialog = useCuiDialog();
const { phoneChrome } = useSharedCuiStates();

const updatesStore = useUpdatesStore();
const {
  status,
  runActive,
  cancelRequested,
  isChecking,
  checkedAt,
  runTotal,
  runDone,
  pendingCount,
  updatingItem,
  restartingItem,
  serverBusy,
  busy,
  allUpToDate,
  serverPending,
} = storeToRefs(updatesStore);

const edits = computed(() => can('updates:write'));
const sections = computed<{ kind: UpdateKind; title: string; items: UpdateItem[] }[]>(() =>
  (
    [
      { kind: 'server' as const, title: t('common.noun.server') },
      { kind: 'plugin' as const, title: t('common.noun.plugins') },
      { kind: 'worker' as const, title: t('navigation.page.workers') },
    ] as const
  )
    .map((section) => ({ ...section, items: updatesStore.itemsOf(section.kind) }))
    .filter((section) => section.items.length > 0),
);

const checkedAtLabel = computed(() => formatTimeWithSeconds(checkedAt.value));
const nodeBlockedServer = computed(() => updatesStore.itemsOf('server').find((item) => item.status === 'blocked' && item.blockedReason === 'node'));

function blockedLabel(item: UpdateItem): string {
  if (item.blockedReason === 'legacy') return t('updates.blocked.legacy');
  if (item.blockedReason === 'launcher') return t('updates.blocked.launcher');
  if (item.blockedReason === 'offline') return t('common.state.offline');
  if (item.blockedReason === 'node' && item.engineIssue) {
    return t('plugins.compatibility.engine', { engine: 'Node.js', required: item.engineIssue.required, current: item.engineIssue.current });
  }
  return t('updates.blocked.desktop');
}

function canUpdate(item: UpdateItem): boolean {
  return edits.value && (item.status === 'pending' || item.status === 'error');
}

function openItem(item: UpdateItem): void {
  if (item.kind === 'server') router.push('/settings/system');
  else if (item.kind === 'plugin') router.push(`/plugins/${item.packageName}`);
  else router.push('/workers');
}

function openChangelog(item: UpdateItem): void {
  dialog.openComponentDialog<UpdateChangelogProps>(UpdateChangelogDialog, {
    data: {
      title: item.name,
      confirmText: t('common.action.update'),
      hideConfirmButton: !canUpdate(item),
      contentProps: {
        kind: item.kind,
        name: item.packageName ?? item.name,
        version: item.latestVersion ?? item.installedVersion,
      },
    },
    onConfirm: () => updatesStore.updateItem(item.id),
  });
}

onMounted(() => {
  updatesStore.connect();
});
</script>
