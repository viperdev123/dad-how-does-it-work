import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import { router } from './router'
import { i18n } from './i18n'
import '@/styles/tokens.css'
import '@/styles/stage.css'

createApp(App).use(createPinia()).use(router).use(i18n).mount('#app')

// Cloudflare Web Analytics (cookie-free beacon): production builds only, and only with a token.
const token = import.meta.env.VITE_CF_ANALYTICS_TOKEN as string | undefined
if (import.meta.env.PROD && token) {
  const s = document.createElement('script')
  s.defer = true
  s.src = 'https://static.cloudflareinsights.com/beacon.min.js'
  s.dataset.cfBeacon = JSON.stringify({ token })
  document.head.appendChild(s)
}
