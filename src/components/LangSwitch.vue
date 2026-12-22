<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { LANGS } from '@/app/i18n'

const route = useRoute()
const { locale, t } = useI18n()
const target = (l: string) => {
  const parts = route.path.split('/').filter(Boolean)
  if (route.name === 'not-found' || !LANGS.includes(parts[0] as never)) return `/${l}`
  parts[0] = l
  return '/' + parts.join('/')
}
const items = computed(() => LANGS.map((l) => ({ l, to: target(l), on: l === locale.value })))
</script>

<template>
  <nav class="lang" :aria-label="t('nav.language')">
    <RouterLink
      v-for="i in items"
      :key="i.l"
      :to="i.to"
      :aria-current="i.on ? 'true' : undefined"
      :class="{ on: i.on }"
      :hreflang="i.l"
      >{{ i.l.toUpperCase() }}</RouterLink
    >
  </nav>
</template>

<style scoped>
.lang {
  display: flex;
  background: var(--chip);
  border-radius: 12px;
  padding: 3px;
  gap: 3px;
}
a {
  min-width: 44px;
  min-height: 36px;
  display: grid;
  place-items: center;
  text-decoration: none;
  border-radius: 9px;
  font-size: 14px;
  color: var(--mute);
}
a.on {
  background: var(--panel);
  color: var(--ink);
  font-weight: 600;
  box-shadow: 0 1px 4px #0003;
}
</style>
