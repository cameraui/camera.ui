import TabList from 'openvue/tablist';
import { defineComponent } from 'vue';

import { centerInScroller, SCROLL_SLACK } from '@/utils/scrollCenter.js';

import type { ComponentOptions } from 'vue';

interface TabListState {
  $refs: { content?: HTMLElement; list?: HTMLElement };
  isPrevButtonEnabled: boolean;
  isNextButtonEnabled: boolean;
}

function centerActiveTab(content: HTMLElement | undefined, behavior: ScrollBehavior): void {
  const tab = content?.querySelector<HTMLElement>('[data-pc-name="tab"][data-p-active="true"]');
  if (content && tab) centerInScroller(content, tab, behavior);
}

export default defineComponent({
  name: 'TabList',
  extends: TabList as unknown as ComponentOptions,
  watch: {
    activeValue: {
      flush: 'post',
      handler(this: TabListState) {
        centerActiveTab(this.$refs.content, 'smooth');
      },
    },
  },
  mounted(this: TabListState) {
    requestAnimationFrame(() => centerActiveTab(this.$refs.content, 'instant'));
  },
  methods: {
    updateButtonState(this: TabListState) {
      const { content } = this.$refs;
      if (!content) return;
      const scrollLeft = Math.abs(content.scrollLeft);
      this.isPrevButtonEnabled = scrollLeft > SCROLL_SLACK;
      this.isNextButtonEnabled = content.scrollWidth - content.clientWidth - scrollLeft > SCROLL_SLACK;
    },
  },
});
