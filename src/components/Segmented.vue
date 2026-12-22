<script setup lang="ts" generic="T extends string">
defineProps<{ options: { value: T; label: string }[]; modelValue: T; label: string }>()
const emit = defineEmits<{ 'update:modelValue': [value: T] }>()
</script>

<template>
  <div class="seg" role="group" :aria-label="label">
    <button
      v-for="o in options"
      :key="o.value"
      type="button"
      :aria-pressed="modelValue === o.value"
      :data-value="o.value"
      @click="emit('update:modelValue', o.value)"
    >
      {{ o.label }}
    </button>
  </div>
</template>

<style scoped>
.seg {
  display: flex;
  background: var(--chip);
  border-radius: 12px;
  padding: 3px;
  gap: 3px;
}
button {
  flex: 1;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  font-size: 14px;
  min-height: 44px;
  padding: 0 8px;
  border-radius: 9px;
  cursor: pointer;
}
button[aria-pressed='true'] {
  background: var(--panel);
  box-shadow: 0 1px 4px #0003;
  font-weight: 600;
}
</style>
