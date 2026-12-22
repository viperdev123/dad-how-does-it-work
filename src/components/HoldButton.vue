<script setup lang="ts">
defineProps<{ label: string; hint?: string; active: boolean }>()
const emit = defineEmits<{ change: [pressed: boolean] }>()
</script>

<template>
  <button
    type="button"
    class="hold"
    :class="{ on: active }"
    :aria-pressed="active"
    @pointerdown="
      ;($event.currentTarget as HTMLElement).setPointerCapture($event.pointerId)
      emit('change', true)
    "
    @pointerup="emit('change', false)"
    @pointercancel="emit('change', false)"
    @keydown.enter.prevent="emit('change', true)"
    @keyup.enter="emit('change', false)"
  >
    {{ label }}
    <small v-if="hint">{{ hint }}</small>
  </button>
</template>

<style scoped>
.hold {
  flex: 1;
  min-height: 120px;
  border-radius: 16px;
  border: 2px solid var(--line);
  background: var(--chip);
  color: inherit;
  font: inherit;
  font-weight: 600;
  cursor: pointer;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
}
.hold small {
  display: block;
  font-weight: 400;
  color: var(--mute);
  font-size: 13px;
}
.hold.on {
  background: var(--acc);
  border-color: var(--acc);
  color: #fff;
}
.hold.on small {
  color: #fff;
}
</style>
