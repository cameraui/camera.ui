<template>
  <Drawer v-model:visible="visible" v-bind="drawerProps" class="border-0 md:border-l-[1px]" @hide="onHide">
    <template #container="{ closeCallback }">
      <div class="cui-panel-end relative w-full h-full p-safe !pb-0 sm:!pl-0 non-draggable-region">
        <div class="w-full h-full border-0 md:border-r-[1px] border-color overflow-y-auto pb-safe">
          <CameraOptions v-if="cameraOptions" v-bind="cameraOptions" @close="closeCallback" />
        </div>
      </div>
    </template>
  </Drawer>
</template>

<script setup lang="ts">
import { asyncComponent } from '@/common/asyncComponent.js';

import type { DrawerProps } from 'openvue';
import type { CameraOptionsProps } from './component/types.js';

const CameraOptions = asyncComponent(() => import('./component/CameraOptions.vue'));

const router = useRouter();
const drawer = useCuiCameraDrawer();
const eventBus = drawer.getEventBus();

const visible = ref(false);
const cameraOptions = ref<CameraOptionsProps | undefined>();
const drawerProps = ref<DrawerProps | undefined>();

function onHide() {
  visible.value = false;
  drawer.close();
}

watch(router.currentRoute, (newRoute, oldRoute) => {
  if (newRoute.path !== oldRoute.path) {
    drawer.close();
  }
});

onMounted(() => {
  eventBus.on((event) => {
    if (event.type === 'open') {
      cameraOptions.value = event.options;
      drawerProps.value = event.props;
      visible.value = true;
    } else if (event.type === 'close') {
      visible.value = false;
      cameraOptions.value = undefined;
    }
  });
});
</script>
