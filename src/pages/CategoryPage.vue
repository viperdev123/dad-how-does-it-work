<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { byCategory, isCategory } from '@/mechanisms/registry'
import SoonThumb from '@/components/SoonThumb.vue'

const route = useRoute()
const { t, te, locale } = useI18n()
const cat = computed(() => String(route.params.category))
const items = computed(() => (isCategory(cat.value) ? byCategory(cat.value) : []))
const name = (id: string) => (te(`mech.${id}.name`) ? t(`mech.${id}.name`) : t(`soonName.${id}`))
</script>

<template>
  <section>
    <h1>{{ t(`cat.${cat}.name`) }}</h1>
    <p v-if="!items.length">{{ t('category.empty') }}</p>
    <ul class="grid">
      <li v-for="m in items" :key="m.id" class="card" :class="{ soon: m.status === 'soon' }">
        <component
          :is="m.status === 'ready' ? 'RouterLink' : 'div'"
          v-bind="m.status === 'ready' ? { to: `/${locale}/${m.category}/${m.id}` } : {}"
          class="inner"
        >
          <div class="cover">
            <img
              v-if="m.status === 'ready'"
              :src="`/thumbs/${m.id}.webp`"
              :alt="name(m.id)"
              width="1200"
              height="630"
              loading="lazy"
            />
            <SoonThumb v-else :id="m.id" />
          </div>
          <h2>{{ name(m.id) }}</h2>
          <p v-if="te(`mech.${m.id}.blurb`)" class="blurb">{{ t(`mech.${m.id}.blurb`) }}</p>
          <span v-if="m.status === 'soon'" class="badge">{{ t('category.soon') }}</span>
        </component>
      </li>
    </ul>
  </section>
</template>

<style scoped>
h1 {
  font: 600 clamp(24px, 3.5vw, 34px) / 1.2 var(--font-head);
}
.grid {
  list-style: none;
  padding: 0;
  display: grid;
  gap: 16px;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
}
.card {
  border: 1px solid var(--line);
  border-radius: 16px;
  background: var(--panel);
}
.cover {
  aspect-ratio: 1200 / 630;
  margin: -20px -20px 14px;
  border-radius: 16px 16px 0 0;
  overflow: hidden;
  background: var(--bg2);
}
.cover img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.blurb {
  margin: 0 0 10px;
  color: var(--mute);
  font-size: 14px;
}
.inner {
  display: block;
  overflow: hidden;
  padding: 20px;
  text-decoration: none;
  min-height: 44px;
}
a.inner:hover {
  color: var(--acc);
}
.soon {
  opacity: 0.6;
}
h2 {
  margin: 0 0 8px;
  font: 600 19px var(--font-head);
}
.badge {
  font-size: 12px;
  padding: 2px 8px;
  border-radius: 99px;
  background: var(--chip);
  color: var(--mute);
}
</style>
