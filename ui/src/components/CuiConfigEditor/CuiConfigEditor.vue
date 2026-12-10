<template>
  <div class="flex flex-col sm:flex-row sm:items-center gap-3">
    <span class="text-sm flex-1">{{ $t('views.settings.advanced_info', { file }) }}</span>
    <Button type="button" severity="secondary" class="cui-button-medium shrink-0" :label="$t('views.settings.open_editor', { file })" @click="openEditor" />
  </div>
</template>

<script setup lang="ts">
import { asyncComponent } from '@/common/asyncComponent.js';

import type { ConfigEditorProps } from '@/components/CuiDialog/templates/ConfigEditor/types.js';
import type { CuiConfigEditorProps } from './types.js';

const ConfigEditorDialog = asyncComponent(() => import('@/components/CuiDialog/templates/ConfigEditor/ConfigEditor.vue'));

const props = defineProps<CuiConfigEditorProps>();

const dialog = useCuiDialog();
const { t } = useI18n();

const file = computed(() => (props.config === 'go2rtc' ? 'go2rtc.yaml' : 'camera.ui.yaml'));

function openEditor(): void {
  dialog.openComponentDialog<ConfigEditorProps>(ConfigEditorDialog, {
    data: {
      title: file.value,
      confirmText: t('components.form.button.save'),
      cancelText: t('components.form.button.close'),
      contentProps: { config: props.config },
      dialogContentClass: 'h-full md:h-[65vh]',
      mobileEdgeToEdge: true,
    },
  });
}
</script>
