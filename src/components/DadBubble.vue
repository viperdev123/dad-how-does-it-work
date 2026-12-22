<script setup lang="ts">
defineProps<{ who: string; text: string | null }>()
</script>

<template>
  <div v-if="text" class="dad" aria-live="polite">
    <Transition name="fade" mode="out-in">
      <p :key="text">
        <b>{{ who }}</b> {{ text }}
      </p>
    </Transition>
  </div>
</template>

<style scoped>
.dad {
  max-width: min(520px, calc(100% - 32px));
  background: var(--panel);
  border: 1px solid var(--line);
  border-radius: 16px 16px 16px 4px;
  padding: 12px 16px;
  box-shadow: 0 10px 30px #0004;
  font-size: 15px;
}
p {
  margin: 0;
}
b {
  color: var(--acc);
  font-weight: 600;
  margin-inline-end: 6px;
}
.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.2s;
}
.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
@media (max-width: 900px) {
  .dad {
    font-size: 14px;
    padding: 9px 12px;
  }
}
</style>
