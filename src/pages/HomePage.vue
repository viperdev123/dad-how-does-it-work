<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { byCategory, categories, mechanisms } from '@/mechanisms/registry'
import HeroScene from '@/components/HeroScene.vue'

const { t, locale } = useI18n()
const ready = (c: (typeof categories)[number]['id']) =>
  byCategory(c).filter((m) => m.status === 'ready').length
// the flagged mechanism is the hero, else the newest ready one
const latest = computed(() => {
  const ready = mechanisms.filter((m) => m.status === 'ready')
  return ready.find((m) => m.hero) ?? ready.at(-1)
})
</script>

<template>
  <section>
    <div v-if="latest" class="hero">
      <div class="copy">
        <h1>{{ t('site.tagline') }}</h1>
        <p>{{ t('home.lead') }}</p>
        <RouterLink class="cta" :to="`/${locale}/${latest.category}/${latest.id}`">
          {{ t('home.cta', { name: t(`mech.${latest.id}.name`) }) }} →
        </RouterLink>
      </div>
      <HeroScene :id="latest.id" :category="latest.category" />
    </div>
    <h2 class="cats">{{ t('home.browse') }}</h2>
    <ul class="grid">
      <li v-for="c in categories" :key="c.id">
        <RouterLink :to="`/${locale}/${c.id}`" class="card">
          <h3>{{ t(`cat.${c.id}.name`) }}</h3>
          <p>{{ t(`cat.${c.id}.blurb`) }}</p>
          <small>{{ t('home.ready', { n: ready(c.id) }) }}</small>
        </RouterLink>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.hero {
  display: grid;
  grid-template-columns: minmax(0, 5fr) minmax(0, 7fr);
  gap: 28px;
  align-items: center;
  margin-bottom: 28px;
}
@media (max-width: 900px) {
  .hero {
    grid-template-columns: 1fr;
  }
}
h1 {
  font: 600 clamp(28px, 4vw, 44px) / 1.2 var(--font-head);
  margin: 0 0 12px;
}
.copy p {
  color: var(--mute);
  font-size: 18px;
  margin: 0 0 20px;
}
.cta {
  display: inline-flex;
  align-items: center;
  min-height: 48px;
  padding: 0 22px;
  border-radius: 99px;
  background: var(--acc);
  color: #111;
  font-weight: 600;
  text-decoration: none;
}
.cats {
  font: 600 20px var(--font-head);
}
.grid {
  list-style: none;
  padding: 0;
  display: grid;
  gap: 16px;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
}
.card {
  display: block;
  min-height: 44px;
  padding: 20px;
  border: 1px solid var(--line);
  border-radius: 16px;
  background: var(--panel);
  text-decoration: none;
}
.card:hover {
  border-color: var(--acc);
}
h3 {
  margin: 0 0 6px;
  font: 600 22px var(--font-head);
}
.card p {
  margin: 0 0 10px;
  color: var(--mute);
}
small {
  color: var(--acc);
}
</style>
