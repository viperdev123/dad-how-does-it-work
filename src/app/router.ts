import { createRouter, createWebHistory } from 'vue-router'
import { detectLang, i18n, isLang, loadMechanismMessages, setLang } from './i18n'
import { byCategory, findMechanism, isCategory, mechanisms } from '@/mechanisms/registry'
import type { CategoryId } from '@/mechanisms/types'
import { applySeo, buildSeo } from './seo'

const HomePage = () => import('@/pages/HomePage.vue')
const CategoryPage = () => import('@/pages/CategoryPage.vue')
const MechanismPage = () => import('@/pages/MechanismPage.vue')
const NotFound = () => import('@/pages/NotFound.vue')

const devRoutes = import.meta.env.DEV
  ? [{ path: '/_kit', name: 'kit', component: () => import('@/pages/DevKitPage.vue') }]
  : []

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', redirect: () => `/${detectLang()}` },
    ...devRoutes,
    { path: '/:lang', name: 'home', component: HomePage },
    { path: '/:lang/:category', name: 'category', component: CategoryPage },
    {
      path: '/:lang/:category/:id',
      name: 'mechanism',
      component: MechanismPage,
      meta: { full: true },
    },
    { path: '/:pathMatch(.*)*', name: 'not-found', component: NotFound },
  ],
})

router.beforeEach(async (to) => {
  const segs = to.path.split('/').filter(Boolean)
  const notFound = () => ({
    name: 'not-found' as const,
    params: { pathMatch: segs },
    replace: true,
  })
  if (to.name === 'kit') {
    setLang(detectLang())
    return true
  }
  if (to.name === 'not-found') {
    setLang(isLang(segs[0]) ? segs[0] : detectLang())
    return true
  }
  const lang = to.params.lang
  if (!isLang(lang)) return notFound()
  setLang(lang)
  const { category, id } = to.params as Record<string, string | undefined>
  if (category && !isCategory(category)) return notFound()
  if (to.name === 'home') {
    // the hero names the newest ready mechanism
    await Promise.all(
      mechanisms.filter((m) => m.status === 'ready').map((m) => loadMechanismMessages(m.id)),
    )
  }
  if (category && !id) {
    // ready mechanisms ship their own i18n namespace; cards need their names
    const ready = byCategory(category as CategoryId).filter((m) => m.status === 'ready')
    await Promise.all(ready.map((m) => loadMechanismMessages(m.id)))
  }
  if (id) {
    if (!findMechanism(category!, id)) return notFound()
    await loadMechanismMessages(id)
  }
  return true
})

router.afterEach((to) => {
  if (to.name === 'kit') {
    document.title = `${i18n.global.t('dev.title')} · ${i18n.global.t('site.name')}`
    return
  }
  const t = i18n.global.t
  const lang = isLang(to.params.lang) ? to.params.lang : 'en'
  const { category, id } = to.params as Record<string, string | undefined>
  const latest = mechanisms.filter((m) => m.status === 'ready').at(-1)
  const seo = (path: string, title: string, description: string, image: string) =>
    applySeo(buildSeo({ lang, path, title, description, image }))
  if (to.name === 'not-found') {
    document.title = `${t('notFound.title')} · ${t('site.name')}`
  } else if (id && category) {
    const blurb = `mech.${id}.blurb`
    seo(
      `${category}/${id}`,
      t(`mech.${id}.name`),
      i18n.global.te(blurb) ? t(blurb) : t('site.description'),
      id,
    )
  } else if (category) {
    seo(category, t(`cat.${category}.name`), t(`cat.${category}.blurb`), latest?.id ?? '')
  } else {
    seo('', '', t('site.description'), latest?.id ?? '')
  }
})
