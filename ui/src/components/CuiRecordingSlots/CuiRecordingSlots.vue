<template>
  <div v-if="hasChoice">
    <span class="card-title">{{ $t('nvr.license.slots') }}</span>
    <Card class="cui-card">
      <template #content>
        <div class="flex flex-col gap-4">
          <span class="text-sm">{{ $t('nvr.license.slots_hint') }}</span>

          <div class="flex max-h-96 flex-col divide-y divide-(--border-color) overflow-y-auto pr-2">
            <div v-for="(cameraId, index) in order" :key="cameraId" class="flex items-center gap-3 py-2 text-sm">
              <span class="min-w-0 flex-1 truncate font-medium text-color">{{ cameraNames.get(cameraId) ?? cameraId }}</span>
              <Tag
                :severity="index < slotCount ? 'success' : 'warn'"
                :value="index < slotCount ? $t('nvr.license.slot_used') : $t('nvr.license.slot_waiting')"
                class="text-[10px] shrink-0"
              />
              <div class="flex shrink-0">
                <Button
                  v-tooltip.top="{ value: $t('nvr.license.move_top') }"
                  type="button"
                  severity="secondary"
                  text
                  rounded
                  class="cui-icon-md"
                  :disabled="index === 0 || saving"
                  @click="moveToTop(index)"
                >
                  <template #icon>
                    <i-mdi:chevron-double-up width="100%" height="100%" />
                  </template>
                </Button>
                <Button
                  v-tooltip.top="{ value: $t('nvr.license.move_up') }"
                  type="button"
                  severity="secondary"
                  text
                  rounded
                  class="cui-icon-md"
                  :disabled="index === 0 || saving"
                  @click="move(index, -1)"
                >
                  <template #icon>
                    <i-mdi:chevron-up width="100%" height="100%" />
                  </template>
                </Button>
                <Button
                  v-tooltip.top="{ value: $t('nvr.license.move_down') }"
                  type="button"
                  severity="secondary"
                  text
                  rounded
                  class="cui-icon-md"
                  :disabled="index === order.length - 1 || saving"
                  @click="move(index, 1)"
                >
                  <template #icon>
                    <i-mdi:chevron-down width="100%" height="100%" />
                  </template>
                </Button>
              </div>
            </div>
          </div>
        </div>
      </template>
    </Card>
  </div>
</template>

<script setup lang="ts">
import { useRecordingSlots } from '@camera.ui/nvr';

import { CamerasQuery } from '@/api/routes/cameras.js';

const camerasQuery = new CamerasQuery();

const toast = useCuiToast();
const { slots, setOrder } = useRecordingSlots();

const { data: camerasData } = camerasQuery.getCamerasQuery({ page: 1, pageSize: -1 });

const saving = ref(false);

const order = computed(() => slots.value?.cameraIds ?? []);
const slotCount = computed(() => slots.value?.slots ?? 0);
const hasChoice = computed(() => slotCount.value > 0 && order.value.length > slotCount.value);
const cameraNames = computed(() => new Map((camerasData.value?.result ?? []).map((camera) => [camera._id, camera.name])));

async function move(index: number, step: number) {
  const next = [...order.value];
  [next[index], next[index + step]] = [next[index + step], next[index]];
  await save(next);
}

async function moveToTop(index: number) {
  const next = [...order.value];
  next.unshift(...next.splice(index, 1));
  await save(next);
}

async function save(next: string[]) {
  saving.value = true;
  try {
    await setOrder(next);
  } catch (error) {
    toast.add({ severity: 'error', detail: error, life: 3000 });
  } finally {
    saving.value = false;
  }
}
</script>
