<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { site } from '@/app/site.config'
import Logo from './Logo.vue'
import Breadcrumb from './Breadcrumb.vue'
import LangSwitch from './LangSwitch.vue'

const route = useRoute()
const { locale } = useI18n()
const home = computed(() => `/${locale.value}`)
const sub = computed(() => (locale.value === 'th' ? site.brand : site.name.th))
const main = computed(() => (locale.value === 'th' ? site.name.th : site.brand))
void route
</script>

<template>
  <header>
    <RouterLink class="logo" :to="home">
      <Logo />
      <span>
        <b>{{ main }}</b>
        <small>{{ sub }}</small>
      </span>
    </RouterLink>
    <Breadcrumb />
    <LangSwitch class="push" />
  </header>
</template>

<style scoped>
header {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 10px 18px;
  border-bottom: 1px solid var(--line);
  background: var(--panel);
}
.logo {
  display: flex;
  align-items: center;
  gap: 10px;
  text-decoration: none;
}
.logo b {
  font: 600 19px/1.1 var(--font-head);
  display: block;
}
.logo small {
  font-size: 13px;
  color: var(--mute);
  display: block;
}
@media (max-width: 520px) {
  .logo small {
    display: none;
  }
  .logo b {
    font-size: 16px;
  }
}
</style>
