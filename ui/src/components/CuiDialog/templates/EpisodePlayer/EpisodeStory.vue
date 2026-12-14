<template>
  <div class="h-full overflow-y-auto overscroll-contain px-4 pt-3 pb-3">
    <div v-if="title || description" class="flex gap-2 items-start pb-4">
      <i-tabler:sparkles class="w-4 h-4 shrink-0 mt-0.5 text-color" />
      <div class="flex-1 min-w-0">
        <p v-if="title" class="text-sm font-semibold text-wrap">{{ title }}</p>
        <p v-if="description" class="text-sm text-muted text-wrap" :class="{ 'mt-1': title }">{{ description }}</p>
      </div>
    </div>

    <ol class="flex flex-col gap-0.5">
      <li v-for="(chapter, i) in chapters" :key="i">
        <button type="button" class="episode-chapter" :class="{ 'is-active': i === active }" @click="emit('select', i)">
          <span class="w-1 h-5 shrink-0 rounded-full" :class="i === active ? 'bg-primary-500/60' : 'bg-primary-500/25'" />
          <span class="flex-1 min-w-0 truncate text-sm text-left">{{ chapter.camera }}</span>
          <span class="shrink-0 text-xs text-muted tabular-nums">{{ chapter.time }} · {{ chapter.duration }}</span>
        </button>
      </li>
    </ol>
  </div>
</template>

<script setup lang="ts">
import type { EpisodeStoryEmits, EpisodeStoryProps } from './types.js';

defineProps<EpisodeStoryProps>();

const emit = defineEmits<EpisodeStoryEmits>();
</script>

<style scoped>
.episode-chapter {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  width: 100%;
  min-height: 40px;
  padding: 0 0.5rem;
  border-radius: 8px;
  cursor: pointer;
}

.episode-chapter:hover {
  background: var(--p-button-text-contrast-hover-background);
}

.episode-chapter:active {
  background: var(--p-button-text-contrast-active-background);
  transition: none;
}

.episode-chapter.is-active {
  font-weight: 500;
}
</style>
