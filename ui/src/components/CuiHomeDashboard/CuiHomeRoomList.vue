<template>
  <CuiSortList :items @sort="emit('reorder', $event)">
    <template #action="{ item }">
      <Button
        text
        rounded
        severity="secondary"
        class="cui-icon-lg"
        :aria-label="t(item.dimmed ? 'home.room.show' : 'home.room.hide', { name: item.name })"
        :aria-pressed="item.dimmed"
        @click="emit('hide', item.id, !item.dimmed)"
      >
        <template #icon>
          <i-mdi:eye-off-outline v-if="item.dimmed" />
          <i-mdi:eye-outline v-else />
        </template>
      </Button>
    </template>
  </CuiSortList>
</template>

<script setup lang="ts">
import type { CuiHomeRoomListEmits, CuiHomeRoomListProps } from './types.js';

const props = defineProps<CuiHomeRoomListProps>();
const emit = defineEmits<CuiHomeRoomListEmits>();

const { t } = useI18n();

const items = computed(() => props.pages.map((tab) => ({ id: tab.id, name: tab.name, dimmed: tab.hidden })));
</script>
