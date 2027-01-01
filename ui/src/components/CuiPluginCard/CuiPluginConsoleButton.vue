<template>
  <Button v-tooltip.top="{ value: $t('navigation.page.console') }" severity="secondary" text rounded class="cui-icon-md">
    <template #icon>
      <i-icon-park-outline:terminal width="100%" height="100%" />
    </template>
  </Button>
</template>
