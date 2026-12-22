<script setup lang="ts">
import { computed, defineAsyncComponent, type Component } from 'vue'
import { useI18n } from 'vue-i18n'
import type { ControlDef } from '@/mechanisms/types'
import HoldButton from './HoldButton.vue'
import Segmented from './Segmented.vue'

const props = defineProps<{ controls: ControlDef[]; state: Record<string, unknown> }>()
const { t, locale } = useI18n()

// Consecutive `inline` controls share one row (shifter next to the clutch).
const rows = computed(() => {
  const out: ControlDef[][] = []
  for (const c of props.controls) {
    const inline = 'inline' in c && c.inline
    const last = out[out.length - 1]
    if (inline && last && 'inline' in last[0] && last[0].inline) last.push(c)
    else out.push([c])
  }
  return out
})

const asyncCache = new Map<string, Component>()
const comp = (c: Extract<ControlDef, { kind: 'custom' }>) => {
  if (!asyncCache.has(c.id)) asyncCache.set(c.id, defineAsyncComponent(c.component))
  return asyncCache.get(c.id)!
}
const get = (bind: string) => props.state[bind]
const st = props.state
const set = (bind: string, v: unknown) => {
  st[bind] = v
}
const nf = (v: number) => new Intl.NumberFormat(locale.value).format(v)
</script>

<template>
  <div class="controls">
    <div v-for="(row, i) in rows" :key="i" class="row" :class="{ inline: row.length > 1 }">
      <template v-for="c in row" :key="c.id">
        <component :is="comp(c)" v-if="c.kind === 'custom'" v-bind="c.props" />
        <HoldButton
          v-else-if="c.kind === 'hold'"
          :label="t(c.labelKey)"
          :hint="c.hintKey ? t(c.hintKey) : undefined"
          :active="!!get(c.bind)"
          :data-testid="`hold-${c.id}`"
          @change="set(c.bind, $event)"
        />
        <div v-else-if="c.kind === 'slider'" class="slider">
          <label :for="`ctl-${c.id}`">{{ t(c.labelKey) }}</label>
          <output>{{ nf(Number(get(c.bind))) }}{{ c.unit ? ' ' + c.unit : '' }}</output>
          <input
            :id="`ctl-${c.id}`"
            type="range"
            :min="c.min"
            :max="c.max"
            :step="c.step"
            :value="Number(get(c.bind))"
            @input="set(c.bind, Number(($event.target as HTMLInputElement).value))"
          />
        </div>
        <Segmented
          v-else-if="c.kind === 'segmented'"
          :label="t(c.labelKey)"
          :options="c.options.map((o) => ({ value: o.value, label: t(o.labelKey) }))"
          :model-value="String(get(c.bind))"
          @update:model-value="set(c.bind, $event)"
        />
        <label v-else-if="c.kind === 'toggle'" class="chk">
          <input
            type="checkbox"
            :checked="!!get(c.bind)"
            @change="set(c.bind, ($event.target as HTMLInputElement).checked)"
          />
          {{ t(c.labelKey) }}
        </label>
      </template>
    </div>
  </div>
</template>

<style scoped>
.controls {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.row.inline {
  display: flex;
  gap: 14px;
  align-items: center;
}
.slider {
  display: grid;
  grid-template-columns: 1fr auto;
  align-items: baseline;
  font-size: 14px;
}
.slider output {
  color: var(--mute);
  font-variant-numeric: tabular-nums;
}
.slider input {
  grid-column: 1 / -1;
  width: 100%;
  height: 32px;
  accent-color: var(--acc);
}
.chk {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 44px;
}
</style>
