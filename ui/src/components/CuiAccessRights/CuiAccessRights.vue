<template>
  <div class="flex flex-col gap-4">
    <IconField data-cui-usable>
      <InputIcon>
        <i-carbon:search class="w-4 h-4" />
      </InputIcon>
      <InputText v-model.trim="search" :placeholder="$t('access.right.search')" class="w-full" />
    </IconField>

    <span v-if="!groups.length" class="text-sm text-muted">{{ $t('access.right.no_matches') }}</span>

    <div v-for="group in groups" :key="group.scope" class="flex flex-col">
      <span class="cui-label mb-1">{{ $t(`access.group.${group.scope}`) }}</span>

      <div v-for="row in group.rows" :key="row.area" class="flex flex-wrap items-center gap-x-4 gap-y-2 py-3 border-b border-color last:border-b-0" :data-area="row.area">
        <div class="flex min-w-0 flex-1 basis-56 flex-col">
          <span class="flex items-center gap-1.5">
            <span class="text-sm font-medium text-color">{{ row.label }}</span>
            <i-ic:round-warning v-if="row.critical" v-tooltip.top="$t('access.right.critical')" class="w-4 h-4 shrink-0 text-yellow-500" />
            <Button
              v-if="row.changed"
              v-tooltip.top="$t('access.right.reset')"
              type="button"
              severity="secondary"
              text
              rounded
              class="cui-icon-sm shrink-0 text-primary"
              :disabled="disabled"
              :aria-label="$t('access.right.reset')"
              @click="reset(row.area)"
            >
              <template #icon><i-mdi:restore width="100%" height="100%" /></template>
            </Button>
          </span>
          <span class="text-xs text-muted">{{ row.hint }}</span>
          <span v-if="row.note" class="text-xs text-muted">{{ row.note }}</span>
        </div>

        <SelectButton
          :model-value="row.level"
          :options="row.options"
          option-label="label"
          option-value="value"
          option-disabled="disabled"
          :allow-empty="false"
          :disabled="disabled || row.idle"
          size="small"
          class="shrink-0"
          :aria-label="row.label"
          @update:model-value="(level) => setLevel(row.area, level)"
        />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ACCESS_AREAS } from '@camera.ui/sdk/internal';

import { ACCESS_GROUPS, areaLevel, areaLevels, mayGrant, withLevel } from '@/common/accessRights.js';

import type { AccessArea, AccessRights } from '@camera.ui/sdk/internal';
import type { AreaLevel } from '@/common/accessRights.js';
import type { CuiAccessRightsProps } from './types.js';

const props = defineProps<CuiAccessRightsProps>();

const rights = defineModel<AccessRights>({ required: true });

const { t } = useI18n();

const search = ref('');

const groups = computed(() => {
  const wanted = search.value.toLowerCase();
  return ACCESS_GROUPS.map(({ scope, areas }) => ({
    scope,
    rows: areas.map(areaRow).filter(({ label, hint }) => !wanted || `${label}\n${hint}`.toLowerCase().includes(wanted)),
  })).filter(({ rows }) => rows.length);
});

function areaRow(area: AccessArea) {
  const { allCameras, critical, levels, requires } = ACCESS_AREAS[area];
  const level = areaLevel(rights.value, area);
  const idle = !!allCameras && !!props.partial;
  return {
    area,
    level,
    critical,
    idle,
    label: t(`access.area.${area}`),
    hint: t(`access.area.${area}_hint`),
    note: idle ? t('access.right.all_cameras') : requires && t('access.right.requires', { area: t(`access.area.${requires.split(':')[0] as AccessArea}`) }),
    changed: !!props.role && areaLevel(props.role, area) !== level,
    options: areaLevels(area).map((value) => ({
      value,
      label: levels.length === 1 && value !== 'none' ? t('access.level.allowed') : t(`access.level.${value}`),
      disabled: !mayGrant(area, value),
    })),
  };
}

function setLevel(area: AccessArea, level: AreaLevel) {
  rights.value = withLevel(rights.value, area, level);
}

function reset(area: AccessArea) {
  setLevel(area, areaLevel(props.role!, area));
}
</script>
