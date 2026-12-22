import { createI18n } from 'vue-i18n'
import th from '@/locales/th.json'
import en from '@/locales/en.json'
import { mechanisms } from '@/mechanisms/registry'
import type { Lang } from '@/mechanisms/types'

export const LANGS: Lang[] = ['th', 'en']
export const LANG_KEY = 'dhdiw.lang'

export const isLang = (v: unknown): v is Lang => v === 'th' || v === 'en'

export function detectLang(): Lang {
  try {
    const saved = localStorage.getItem(LANG_KEY)
    if (isLang(saved)) return saved
  } catch {
    /* storage unavailable */
  }
  return typeof navigator !== 'undefined' && navigator.language?.toLowerCase().startsWith('th')
    ? 'th'
    : 'en'
}

export const i18n = createI18n({
  legacy: false,
  locale: 'th',
  fallbackLocale: 'en',
  messages: { th, en },
})

const loaded = new Set<string>()
export async function loadMechanismMessages(id: string) {
  if (loaded.has(id)) return
  const mod = mechanisms.find((m) => m.id === id)
  if (!mod) return
  const msgs = await mod.i18n()
  for (const l of LANGS) i18n.global.mergeLocaleMessage(l, { mech: { [id]: msgs[l] } })
  loaded.add(id)
}

export function setLang(lang: Lang) {
  i18n.global.locale.value = lang
  document.documentElement.lang = lang
  try {
    localStorage.setItem(LANG_KEY, lang)
  } catch {
    /* ignore */
  }
}
