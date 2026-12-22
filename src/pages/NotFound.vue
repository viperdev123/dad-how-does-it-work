<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t, locale } = useI18n()
</script>

<template>
  <section>
    <h1>{{ t('notFound.title') }}</h1>
    <p>{{ t('notFound.body') }}</p>
    <RouterLink :to="`/${locale}`">{{ t('notFound.back') }}</RouterLink>
  </section>
</template>

<style scoped>
h1 {
  font: 600 32px var(--font-head);
}
</style>
