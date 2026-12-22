<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { site } from '@/app/site.config'
import Logo from './Logo.vue'
import Breadcrumb from './Breadcrumb.vue'
import LangSwitch from './LangSwitch.vue'
import { useUiStore } from '@/stores/ui'

const route = useRoute()
const { locale, t } = useI18n()
const store = useUiStore()
const onMechanism = computed(() => !!route.meta.full)
const home = computed(() => `/${locale.value}`)
const sub = computed(() => (locale.value === 'th' ? site.brand : site.name.th))
const main = computed(() => (locale.value === 'th' ? site.name.th : site.brand))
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
    <div class="push tools">
      <template v-if="onMechanism">
        <label class="detail" :title="t('mechanism.detailHint')">
          <input v-model="store.detail" type="checkbox" role="switch" data-testid="detail" />
          {{ t('mechanism.detail') }}
        </label>
        <button
          type="button"
          class="sound"
          :aria-pressed="store.sound"
          :aria-label="store.sound ? t('mechanism.soundOff') : t('mechanism.soundOn')"
          :title="store.sound ? t('mechanism.soundOff') : t('mechanism.soundOn')"
          data-testid="sound"
          @click="store.sound = !store.sound"
        >
          {{ store.sound ? '🔊' : '🔇' }}
        </button>
      </template>
      <LangSwitch />
    </div>
  </header>
</template>

<style scoped>
.tools {
  display: flex;
  align-items: center;
  gap: 12px;
}
.detail {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  color: var(--mute);
  cursor: pointer;
}
.sound {
  font-size: 16px;
  background: transparent;
  border: 1px solid var(--line);
  border-radius: 8px;
  padding: 4px 8px;
  cursor: pointer;
}
.sound[aria-pressed='true'] {
  border-color: var(--acc);
}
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
