<script setup lang="ts">
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import SiteHeader from '@/components/SiteHeader.vue'

const { t } = useI18n()
const route = useRoute()
</script>

<template>
  <div class="app" :class="{ full: route.meta.full }">
    <a class="skip" href="#main">{{ t('nav.skip') }}</a>
    <SiteHeader />
    <main id="main"><RouterView /></main>
  </div>
</template>

<style scoped>
.skip {
  position: absolute;
  left: -999px;
}
.skip:focus {
  left: 8px;
  top: 8px;
  background: var(--panel);
  padding: 8px 12px;
  border-radius: 8px;
  z-index: 10;
}
main {
  padding: 24px 18px 48px;
  max-width: 1100px;
  margin: 0 auto;
}
.full {
  height: 100dvh;
  display: flex;
  flex-direction: column;
}
.full main {
  flex: 1;
  min-height: 0;
  max-width: none;
  margin: 0;
  padding: 0;
  width: 100%;
}
@media (max-width: 1099px) {
  .full {
    height: auto;
    min-height: 100dvh;
  }
}
</style>
