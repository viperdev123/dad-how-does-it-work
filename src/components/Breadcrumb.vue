<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'

const route = useRoute()
const { t } = useI18n()
const crumbs = computed(() => {
  const { lang, category, id } = route.params as Record<string, string | undefined>
  const out: { label: string; to?: string }[] = []
  if (!lang || route.name === 'not-found') return out
  if (category)
    out.push({ label: t(`cat.${category}.name`), to: id ? `/${lang}/${category}` : undefined })
  if (id) out.push({ label: t(`mech.${id}.name`) })
  return out
})
</script>

<template>
  <nav v-if="crumbs.length" class="crumb" aria-label="breadcrumb">
    <template v-for="(c, i) in crumbs" :key="i">
      <span v-if="i" aria-hidden="true"> › </span>
      <RouterLink v-if="c.to" :to="c.to">{{ c.label }}</RouterLink>
      <strong v-else aria-current="page">{{ c.label }}</strong>
    </template>
  </nav>
</template>

<style scoped>
.crumb {
  margin-inline-start: auto;
  font-size: 14px;
  color: var(--mute);
}
.crumb strong {
  color: var(--ink);
  font-weight: 600;
}
@media (max-width: 520px) {
  .crumb {
    display: none;
  }
}
</style>
