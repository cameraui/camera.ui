<template>
  <div>
    <Suspense>
      <CuiEditor v-model="content" lang="yaml" :options="options" :read-only="busy" :border="false" />

      <template #fallback>
        <div class="w-full h-full flex items-center justify-center">
          <ProgressSpinner class="w-[30px] h-[30px] m-0" stroke-width="5" />
        </div>
      </template>
    </Suspense>

    <div class="absolute right-5 bottom-3 z-2 flex flex-col gap-2">
      <Button
        v-tooltip.left="{ value: $t('components.form.tooltip.zoom_in') }"
        type="button"
        severity="secondary"
        rounded
        class="opacity-60 hover:opacity-100 focus:opacity-100 transition"
        :disabled="uiSettings.config.zoom >= CONFIG_EDITOR_ZOOM.max"
        @click="zoom(1)"
      >
        <template #icon>
          <i-tabler:zoom-in />
        </template>
      </Button>
      <Button
        v-tooltip.left="{ value: $t('components.form.tooltip.zoom_out') }"
        type="button"
        severity="secondary"
        rounded
        class="opacity-60 hover:opacity-100 focus:opacity-100 transition"
        :disabled="uiSettings.config.zoom <= CONFIG_EDITOR_ZOOM.min"
        @click="zoom(-1)"
      >
        <template #icon>
          <i-tabler:zoom-out />
        </template>
      </Button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { sleep } from '@camera.ui/common/utils';

import { ConfigQuery } from '@/api/routes/config.js';
import { ServerQuery } from '@/api/routes/server.js';
import { extractErrorMessage } from '@/common/utils.js';
import { CONFIG_EDITOR_ZOOM } from './types.js';

import type { CustomDialogComponent, DialogRefProps } from '@/composables/useCuiDialog.js';
import type { Ace } from 'ace-builds';
import type { ConfigEditorProps } from './types.js';

const configQuery = new ConfigQuery();
const serverQuery = new ServerQuery();

const props = defineProps<ConfigEditorProps>();

const dialog = useCuiDialog();
const toast = useCuiToast();
const { t } = useI18n();
const { beginServerRestart } = useServerRestart();
const dialogRefProps = inject<DialogRefProps>('dialogRefProps')!;

const uiStore = useUiStore();
const { uiSettings } = storeToRefs(uiStore);

const go2rtc = props.config === 'go2rtc';
const { data: configData, isBusy: configLoading } = go2rtc ? configQuery.getGo2RtcConfigQuery() : configQuery.getConfigQuery();
const { mutateAsync: patchConfig, isPending: patchConfigPending } = configQuery.patchConfigQuery();
const { mutateAsync: patchGo2RtcConfig, isPending: patchGo2RtcConfigPending } = configQuery.patchGo2RtcConfigQuery();
const { mutateAsync: restartServer, isPending: restartServerPending } = serverQuery.restartServerQuery();

const content = ref('');

const saved = computed(() => (configData.value as string | undefined) ?? '');
const busy = computed(() => configLoading.value || patchConfigPending.value || patchGo2RtcConfigPending.value || restartServerPending.value);
const options = computed<Partial<Ace.EditorOptions>>(() => ({ fontSize: uiSettings.value.config.zoom }));

function zoom(step: number): void {
  uiSettings.value.config.zoom = Math.min(Math.max(uiSettings.value.config.zoom + step, CONFIG_EDITOR_ZOOM.min), CONFIG_EDITOR_ZOOM.max);
}

function confirmSave(): Promise<boolean> {
  return new Promise((resolve) => {
    dialog.openTextDialog({
      data: {
        title: t('components.dialog.title.confirm'),
        contentText: go2rtc ? t('views.settings.streaming.editor_confirm') : t('components.dialog.message.confirm_restart_server'),
        confirmText: go2rtc ? t('components.form.button.save') : t('components.form.button.save_and_restart'),
      },
      onConfirm: () => resolve(true),
      onCancel: () => resolve(false),
    });
  });
}

async function save(): Promise<void> {
  if (go2rtc) {
    await patchGo2RtcConfig({ configData: content.value });
    return;
  }
  await patchConfig({ configData: content.value });
  await sleep(500);
  beginServerRestart();
  await restartServer();
}

watch(
  saved,
  (yaml) => {
    content.value = yaml;
  },
  { immediate: true },
);

watchEffect(() => {
  dialogRefProps.disabled.value = busy.value || content.value === saved.value;
});

defineExpose<CustomDialogComponent>({
  onConfirm: async () => {
    if (!(await confirmSave())) return null;
    try {
      await save();
      return true;
    } catch (error) {
      toast.add({ severity: 'error', detail: extractErrorMessage(error), life: 5000 });
      return null;
    }
  },
});
</script>
