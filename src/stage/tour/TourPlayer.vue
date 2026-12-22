<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { TourSnapshot } from './types'

defineProps<{ tour: TourSnapshot; detail?: boolean }>()
defineEmits<{
  next: []
  prev: []
  replay: []
  goto: [index: number]
  exit: []
}>()
const { t } = useI18n()
</script>

<template>
  <section class="tour" :aria-label="t('mechanism.tour.label')" data-testid="tour">
    <p class="step">
      {{ t('mechanism.tour.step', { n: tour.index + 1, total: tour.total }) }}
    </p>
    <h2 data-testid="tour-title">{{ t(tour.titleKey) }}</h2>
    <p v-if="detail && tour.detailKey" class="detail" data-testid="tour-detail">
      {{ t(tour.detailKey) }}
    </p>

    <ol class="dots" :aria-label="t('mechanism.tour.progress')">
      <li v-for="i in tour.total" :key="i">
        <button
          type="button"
          :class="{ on: i - 1 === tour.index, done: i - 1 < tour.index }"
          :aria-current="i - 1 === tour.index ? 'step' : undefined"
          :aria-label="t('mechanism.tour.step', { n: i, total: tour.total })"
          @click="$emit('goto', i - 1)"
        ></button>
      </li>
    </ol>

    <p v-if="tour.hintKey" class="hint" role="status" data-testid="tour-hint">
      {{ t(tour.hintKey) }}
    </p>

    <div class="row">
      <button type="button" :disabled="tour.index === 0" @click="$emit('prev')">
        ← {{ t('mechanism.tour.prev') }}
      </button>
      <button type="button" @click="$emit('replay')">↺ {{ t('mechanism.tour.replay') }}</button>
      <button
        v-if="tour.index < tour.total - 1"
        type="button"
        class="next"
        :class="{ dim: tour.waiting }"
        data-testid="tour-next"
        @click="$emit('next')"
      >
        {{ tour.waiting ? t('mechanism.tour.skip') : t('mechanism.tour.next') }} →
      </button>
      <button v-else type="button" class="next" data-testid="tour-finish" @click="$emit('exit')">
        {{ t('mechanism.tour.finish') }}
      </button>
    </div>
    <button type="button" class="exit" data-testid="tour-exit" @click="$emit('exit')">
      {{ t('mechanism.tour.exit') }}
    </button>
  </section>
</template>

<style scoped>
.tour {
  background: var(--panel-2, var(--panel));
  border: 1px solid var(--line);
  border-radius: 12px;
  padding: 14px;
  display: grid;
  gap: 10px;
}
.step {
  margin: 0;
  font-size: 12px;
  color: var(--muted);
}
h2 {
  margin: 0;
  font-size: 18px;
}
.detail {
  margin: 0;
  font-size: 13px;
  color: var(--muted);
  border-inline-start: 2px solid var(--acc);
  padding-inline-start: 10px;
}
.dots {
  display: flex;
  gap: 6px;
  list-style: none;
  margin: 0;
  padding: 0;
}
.dots button {
  width: 14px;
  height: 14px;
  padding: 0;
  border-radius: 50%;
  border: 1.5px solid var(--line);
  background: transparent;
  cursor: pointer;
}
.dots button.done {
  background: var(--line);
}
.dots button.on {
  background: var(--acc);
  border-color: var(--acc);
}
.hint {
  margin: 0;
  color: var(--acc);
  font-size: 14px;
}
.row {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}
.row button,
.exit {
  font: inherit;
  color: inherit;
  background: var(--panel);
  border: 1px solid var(--line);
  border-radius: 8px;
  padding: 8px 12px;
  cursor: pointer;
}
.row button:disabled {
  opacity: 0.4;
  cursor: default;
}
.next {
  margin-inline-start: auto;
  background: var(--acc) !important;
  border-color: var(--acc) !important;
  color: #111 !important;
  font-weight: 600;
}
.next.dim {
  opacity: 0.45;
}
.exit {
  justify-self: start;
  background: transparent;
  border-style: dashed;
  color: var(--muted);
}
</style>
