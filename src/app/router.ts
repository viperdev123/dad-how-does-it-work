import { createRouter, createWebHistory } from 'vue-router'
import { detectLang, i18n, isLang, loadMechanismMessages, setLang } from './i18n'
import { byCategory, findMechanism, isCategory } from '@/mechanisms/registry'
import type { CategoryId } from '@/mechanisms/types'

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
  const t = i18n.global.t
  const site = t('site.name')
  const { category, id } = to.params as Record<string, string | undefined>
  let title = site
  if (to.name === 'kit') title = `${t('dev.title')} · ${site}`
  else if (to.name === 'not-found') title = `${t('notFound.title')} · ${site}`
  else if (id) title = `${t(`mech.${id}.name`)} · ${site}`
  else if (category) title = `${t(`cat.${category}.name`)} · ${site}`
  document.title = title
  document.querySelector('meta[name="description"]')?.setAttribute('content', t('site.description'))
})
