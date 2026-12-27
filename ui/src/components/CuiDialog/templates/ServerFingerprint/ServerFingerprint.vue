<template>
  <div class="flex flex-col field-gap">
    <InputGroup>
      <Textarea :model-value="fingerprint" readonly auto-resize rows="1" class="min-h-11 font-mono text-sm leading-normal break-all" />
      <CuiCopyAddon :value="fingerprint" />
    </InputGroup>
    <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">
      {{ $t('servers.certificate.own_fingerprint_hint') }}
    </Message>
  </div>
</template>

<script setup lang="ts">
import type { ServerFingerprintProps } from './types.js';

defineProps<ServerFingerprintProps>();

async function onConfirm(): Promise<void> {
  // just close
}

defineExpose({
  onConfirm,
});
</script>
