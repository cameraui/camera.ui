<template>
  <CuiFloatingButtonGroup v-if="!kiosk && $slots.default" side="left">
    <slot />
  </CuiFloatingButtonGroup>
  <CuiFloatingButtonGroup v-if="editing || compact || !kiosk" :force-visible="editing" :style="bottom && { bottom }">
    <CuiEditBar :open="editing" :saving discardable @done="emit('done')" @discard="emit('cancel')">
      <template v-if="$slots.default" #label>
        <slot />
      </template>
      <CuiFloatingButton
        v-if="arrangeable"
        :tooltip-props="{ value: t('views.home_dashboard.arrange_hint') }"
        :button-props="{ severity: 'secondary', disabled: saving }"
        :icon="ArrangeIcon"
        :icon-props="{ width: '100%', height: '100%' }"
        @click="emit('arrange')"
      />
      <CuiFloatingButton
        class="home-panel-toggle"
        tonal
        :tooltip-props="{ value: t('views.home_dashboard.widgets') }"
        :button-props="{ severity: 'secondary', disabled: saving, 'aria-expanded': panelOpen }"
        :icon="PlusIcon"
        :icon-props="{ width: '100%', height: '100%' }"
        @click="emit('panel')"
      />
    </CuiEditBar>
    <CuiFloatingButton
      v-if="kiosk"
      :tooltip-props="{ value: t('views.home_dashboard.kiosk_exit') }"
      :button-props="{ severity: 'secondary' }"
      :icon="FullscreenExitIcon"
      :icon-props="{ width: '100%', height: '100%' }"
      @click="kiosk = false"
    />
    <template v-else>
      <template v-if="compact">
        <CuiHomeProfileMenu ref="profileRef" v-bind="profile" floating />
        <CuiFloatingButton
          :tooltip-props="{ value: profileRef?.label }"
          :button-props="{ severity: 'secondary', 'aria-haspopup': 'menu' }"
          :icon="DashboardIcon"
          :icon-props="{ width: '100%', height: '100%' }"
          @click="(event: MouseEvent) => profileRef?.toggleMenu(event, event.currentTarget as HTMLElement)"
        />
        <CuiFloatingButton
          :tooltip-props="{ value: t('views.home_dashboard.kiosk') }"
          :button-props="{ severity: 'secondary' }"
          :icon="FullscreenIcon"
          :icon-props="{ width: '100%', height: '100%' }"
          @click="kiosk = true"
        />
      </template>
      <CuiFloatingButton
        :tooltip-props="{ value: t('views.home_dashboard.edit') }"
        :button-props="{ severity: 'secondary', disabled: editing }"
        :icon="PencilIcon"
        :icon-props="{ width: '100%', height: '100%' }"
        @click="emit('edit')"
      />
    </template>
  </CuiFloatingButtonGroup>
</template>

<script setup lang="ts">
import ArrangeIcon from '~icons/mdi/auto-fix';
import FullscreenIcon from '~icons/mdi/fullscreen';
import FullscreenExitIcon from '~icons/mdi/fullscreen-exit';
import PencilIcon from '~icons/mdi/pencil-outline';
import PlusIcon from '~icons/mdi/plus';
import DashboardIcon from '~icons/mdi/view-dashboard-outline';

import CuiHomeProfileMenu from './CuiHomeProfileMenu.vue';

import type { CuiHomeActionsEmits, CuiHomeActionsProps } from './types.js';

defineProps<CuiHomeActionsProps>();
const emit = defineEmits<CuiHomeActionsEmits>();

const { t } = useI18n();
const { enabled: kiosk } = useKioskMode();

const profileRef = useTemplateRef('profileRef');
</script>
