<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { byCategory, categories } from '@/mechanisms/registry'

const { t, locale } = useI18n()
const ready = (c: (typeof categories)[number]['id']) =>
  byCategory(c).filter((m) => m.status === 'ready').length
</script>

<template>
  <section>
    <h1>{{ t('site.tagline') }}</h1>
    <ul class="grid">
      <li v-for="c in categories" :key="c.id">
        <RouterLink :to="`/${locale}/${c.id}`" class="card">
          <h2>{{ t(`cat.${c.id}.name`) }}</h2>
          <p>{{ t(`cat.${c.id}.blurb`) }}</p>
          <small>{{ t('home.ready', { n: ready(c.id) }) }}</small>
        </RouterLink>
      </li>
    </ul>
  </section>
</template>

<style scoped>
h1 {
  font: 600 clamp(26px, 4vw, 40px) / 1.2 var(--font-head);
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
h2 {
  margin: 0 0 6px;
  font: 600 22px var(--font-head);
}
p {
  margin: 0 0 10px;
  color: var(--mute);
}
small {
  color: var(--acc);
}
</style>
