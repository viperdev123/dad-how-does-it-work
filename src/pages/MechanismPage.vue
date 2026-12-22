<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useMechanism } from '@/stage/useMechanism'
import ControlRenderer from '@/components/ControlRenderer.vue'
import DadBubble from '@/components/DadBubble.vue'
import Segmented from '@/components/Segmented.vue'
import TourPlayer from '@/stage/tour/TourPlayer.vue'
import { useUiStore } from '@/stores/ui'

// Generic: knows nothing about any particular mechanism. Everything comes from the instance.
const route = useRoute()
const { t, locale } = useI18n()
const store = useUiStore()
const category = String(route.params.category)
const id = String(route.params.id)
const canvas = ref<HTMLCanvasElement>()
const m = useMechanism(category, id, canvas)
const { ui, instance, tourUi } = m
onMounted(() => void m.mount())

const caseOptions = computed(() =>
  (['cut', 'closed', 'hidden'] as const).map((v) => ({
    value: v,
    label: t(`mechanism.case.${v}`),
  })),
)
const lookOptions = computed(() =>
  (['studio', 'blueprint'] as const).map((v) => ({ value: v, label: t(`mechanism.look.${v}`) })),
)
const shown = computed(() => m.readouts.value.filter((r) => store.detail || !r.detailOnly))
const big = computed(() => shown.value.filter((r) => r.big))
const small = computed(() => (tourUi.value.active ? [] : shown.value.filter((r) => !r.big)))
const tip = computed(() => {
  const h = m.hover.value
  if (!h) return null
  const key = `${h.part.labelKey}.name`
  // detail mode adds the English name next to a Thai one
  const en = store.detail && locale.value !== 'en' ? t(key, {}, { locale: 'en' }) : ''
  return { name: t(key), en, desc: t(`${h.part.labelKey}.desc`), x: h.x, y: h.y }
})
</script>

<template>
  <section class="mech">
    <h1 class="sr-only">{{ t(`mech.${id}.name`) }}</h1>
    <div class="stage-col">
      <div class="stage stage-bg">
        <canvas ref="canvas" :aria-label="t(`mech.${id}.name`)" data-testid="mech-canvas"></canvas>
        <p v-if="m.loading.value" class="overlay">{{ t('mechanism.loading') }}</p>
        <p v-else-if="!m.supported || m.failed.value" class="overlay" role="alert">
          {{ t('mechanism.noWebgl') }}
        </p>
        <div class="status" data-testid="status">
          <span v-for="c in m.chips.value" :key="c.label" :class="{ hot: c.hot }">{{
            c.label
          }}</span>
          <span v-if="ui.paused">{{ t('mechanism.paused') }}</span>
        </div>
        <div v-if="instance" class="views" role="group" :aria-label="t('mechanism.views')">
          <button
            v-for="v in instance.views.filter((x) => !x.tourOnly)"
            :key="v.id"
            type="button"
            @click="m.goView(v.id)"
          >
            {{ t(v.labelKey) }}
          </button>
        </div>
        <div v-if="tourUi.active" class="dadpos bubbles" data-testid="tour-bubbles">
          <DadBubble
            v-for="(b, i) in tourUi.bubbles"
            :key="i + b.key"
            :who="b.who === 'kid' ? t('mechanism.tour.kid') : t('mechanism.dad')"
            :text="t(b.key)"
            :class="{ kid: b.who === 'kid' }"
          />
        </div>
        <DadBubble
          v-else
          class="dadpos"
          :who="t('mechanism.dad')"
          :text="m.dad.value"
          data-testid="dad"
        />
        <button
          v-if="m.hasTour.value && !tourUi.active"
          type="button"
          class="tourbtn"
          data-testid="tour-start"
          @click="m.tour.start()"
        >
          ▶ {{ t('mechanism.tour.start') }}
        </button>
        <div
          v-if="tip"
          class="tip"
          :style="{ left: Math.min(tip.x + 16, 9999) + 'px', top: tip.y + 16 + 'px' }"
          data-testid="tip"
        >
          <b>{{ tip.name }}</b>
          <i v-if="tip.en">{{ tip.en }}</i>
          <span>{{ tip.desc }}</span>
        </div>
      </div>
    </div>

    <aside class="panel" :aria-label="t('mechanism.panel')">
      <section v-if="shown.length" class="read" data-testid="readouts">
        <div v-if="big.length" class="bigrow">
          <div v-for="r in big" :key="r.id" class="bigcell">
            <small>{{ r.label }}</small>
            <output :data-testid="`readout-${r.id}`">{{ r.value }}</output>
          </div>
        </div>
        <div class="grid">
          <div v-for="r in small" :key="r.id">
            <small>{{ r.label }}</small>
            <output :data-testid="`readout-${r.id}`">{{ r.value }}</output>
          </div>
        </div>
      </section>

      <TourPlayer
        v-if="tourUi.active"
        :tour="tourUi"
        :detail="store.detail"
        @next="m.tour.next()"
        @prev="m.tour.prev()"
        @replay="m.tour.replay()"
        @goto="m.tour.goto($event)"
        @exit="m.tour.stop()"
      />

      <ControlRenderer v-if="instance" :controls="instance.controls" :state="instance.state" />

      <section class="opts">
        <h2>{{ t('mechanism.display') }}</h2>
        <button
          type="button"
          class="pause"
          :aria-pressed="ui.paused"
          data-testid="pause"
          @click="ui.paused = !ui.paused"
        >
          {{ ui.paused ? t('mechanism.play') : t('mechanism.pause') }}
        </button>
        <div class="slider">
          <label for="speed">{{ t('mechanism.speed') }}</label>
          <output>{{ ui.speed.toFixed(2).replace(/0$/, '') }}×</output>
          <input id="speed" v-model.number="ui.speed" type="range" min="0.1" max="1" step="0.05" />
        </div>
        <Segmented
          :label="t('mechanism.case.label')"
          :options="caseOptions"
          :model-value="ui.caseMode"
          @update:model-value="m.setCase"
        />
        <Segmented
          :label="t('mechanism.look.label')"
          :options="lookOptions"
          :model-value="ui.look"
          @update:model-value="m.setLook"
        />
        <label class="chk"
          ><input
            type="checkbox"
            :checked="ui.flow"
            data-testid="flow"
            @change="m.setFlow(($event.target as HTMLInputElement).checked)"
          />{{ t('mechanism.flow') }}</label
        >
        <label class="chk"
          ><input
            type="checkbox"
            :checked="ui.tubes"
            data-testid="tubes"
            @change="m.setTubes(($event.target as HTMLInputElement).checked)"
          />{{ t('mechanism.tubes') }}</label
        >
        <label class="chk"
          ><input v-model="ui.labels" type="checkbox" />{{ t('mechanism.labels') }}</label
        >
        <label class="chk"
          ><input
            type="checkbox"
            :checked="ui.explode"
            data-testid="explode"
            @change="m.setExplode(($event.target as HTMLInputElement).checked)"
          />{{ t('mechanism.explode') }}</label
        >
      </section>

      <section v-if="m.selected.value" class="card" data-testid="part-card">
        <h2>{{ t('mechanism.selected') }}</h2>
        <b>{{ t(`${m.selected.value.labelKey}.name`) }}</b>
        <p>{{ t(`${m.selected.value.labelKey}.desc`) }}</p>
        <dl
          v-if="store.detail && m.selected.value.specs?.length"
          class="specs"
          data-testid="part-specs"
        >
          <template v-for="sp in m.selected.value.specs" :key="sp.labelKey">
            <dt>{{ t(sp.labelKey) }}</dt>
            <dd>{{ sp.value }}</dd>
          </template>
        </dl>
        <p v-if="store.detail && m.selected.value.detailKey" class="detailtxt">
          {{ t(m.selected.value.detailKey) }}
        </p>
        <button type="button" @click="m.selected.value = null">{{ t('mechanism.close') }}</button>
      </section>

      <p v-if="instance" class="keys">
        <kbd v-for="k in ['1–5', 'R', 'N']" :key="k">{{ k }}</kbd> {{ t('mechanism.keys.gear') }} ·
        <kbd>Space</kbd> {{ t('mechanism.keys.clutch') }} · <kbd>C</kbd>
        {{ t('mechanism.keys.case') }} · <kbd>P</kbd> {{ t('mechanism.keys.pause') }} · <kbd>L</kbd>
        {{ t('mechanism.keys.labels') }} · <kbd>E</kbd> {{ t('mechanism.keys.explode') }} ·
        <kbd>T</kbd>
        {{ t('mechanism.keys.tour') }}
      </p>
    </aside>
  </section>
</template>

<style scoped>
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
}
.specs {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 2px 12px;
  margin: 8px 0;
  font-size: 13px;
}
.specs dt {
  color: var(--mute);
}
.specs dd {
  margin: 0;
  font-variant-numeric: tabular-nums;
}
.tip i {
  display: block;
  font-style: normal;
  color: var(--mute);
  font-size: 12px;
}
.bubbles {
  display: grid;
  gap: 8px;
}
.bubbles .kid :deep(b) {
  color: var(--mute);
}
.tourbtn {
  position: absolute;
  left: 16px;
  bottom: 96px;
  font: inherit;
  font-weight: 600;
  color: #111;
  background: var(--acc);
  border: 0;
  border-radius: 99px;
  padding: 10px 18px;
  cursor: pointer;
  box-shadow: 0 6px 20px #0005;
}
.mech {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 360px;
  height: 100%;
  min-height: 0;
}
.stage-col {
  min-height: 0;
  position: relative;
}
.stage {
  position: absolute;
  inset: 0;
  overflow: hidden;
}
canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  display: block;
  touch-action: none;
}
.overlay {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  margin: 0;
  color: var(--mute);
  text-align: center;
  padding: 20px;
}
.status {
  position: absolute;
  left: 16px;
  top: 14px;
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}
.status span {
  font-size: 13px;
  padding: 4px 10px;
  border-radius: 99px;
  background: var(--panel);
  border: 1px solid var(--line);
}
.status .hot {
  background: var(--acc);
  border-color: var(--acc);
  color: #fff;
}
.views {
  position: absolute;
  right: 14px;
  top: 14px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.views button {
  background: var(--panel);
  color: inherit;
  font: inherit;
  border: 1px solid var(--line);
  border-radius: 10px;
  padding: 6px 12px;
  font-size: 13px;
  min-height: 44px;
  cursor: pointer;
  text-align: start;
}
.views button:hover {
  border-color: var(--acc);
}
.dadpos {
  position: absolute;
  left: 16px;
  bottom: 16px;
}
.tip {
  position: absolute;
  pointer-events: none;
  background: var(--panel);
  border: 1px solid var(--line);
  border-radius: 10px;
  padding: 8px 12px;
  font-size: 14px;
  max-width: 260px;
  box-shadow: 0 8px 24px #0005;
}
.tip b {
  display: block;
  font-weight: 600;
}
.tip span {
  color: var(--mute);
  font-size: 13px;
}
.panel {
  background: var(--panel);
  border-inline-start: 1px solid var(--line);
  overflow: auto;
  padding: 16px 18px 24px;
  display: flex;
  flex-direction: column;
  gap: 18px;
}
.read .bigrow {
  display: flex;
  gap: 8px;
  background: var(--chip);
  border-radius: 12px;
  padding: 8px 12px;
  margin-bottom: 8px;
}
.bigcell {
  flex: 1;
}
.bigcell output {
  display: block;
  font: 600 40px/1.1 var(--font-head);
  color: var(--acc);
}
.grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}
.grid > div {
  background: var(--chip);
  border-radius: 12px;
  padding: 8px 12px;
}
small {
  display: block;
  color: var(--mute);
  font-size: 13px;
}
.grid output {
  font: 600 22px/1.2 var(--font-body);
  font-variant-numeric: tabular-nums;
}
h2 {
  font-size: 13px;
  font-weight: 500;
  color: var(--mute);
  margin: 0 0 8px;
}
.opts {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.pause,
.card button {
  min-height: 44px;
  border: 0;
  border-radius: 12px;
  background: var(--chip);
  color: inherit;
  font: inherit;
  cursor: pointer;
}
.slider {
  display: grid;
  grid-template-columns: 1fr auto;
  font-size: 14px;
}
.slider output {
  color: var(--mute);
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
.card {
  background: var(--chip);
  border-radius: 12px;
  padding: 12px;
}
.card p {
  margin: 4px 0 10px;
  color: var(--mute);
  font-size: 14px;
}
.keys {
  font-size: 13px;
  color: var(--mute);
  line-height: 1.9;
  margin: 0;
}
kbd {
  font:
    12px/1 ui-monospace,
    monospace;
  border: 1px solid var(--line);
  border-radius: 5px;
  padding: 2px 5px;
  background: var(--chip);
}
@media (max-width: 1099px) {
  .mech {
    grid-template-columns: 1fr;
    grid-template-rows: 60vh auto;
    height: auto;
  }
  .panel {
    border-inline-start: 0;
    border-top: 1px solid var(--line);
  }
  .views {
    flex-direction: row;
    flex-wrap: wrap;
    justify-content: flex-end;
    max-width: 60%;
  }
}
</style>
