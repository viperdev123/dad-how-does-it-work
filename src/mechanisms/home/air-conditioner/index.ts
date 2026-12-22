import type { MechanismModule } from '../../types'

const mod: MechanismModule = {
  id: 'air-conditioner',
  category: 'home',
  status: 'ready',
  order: 1,
  i18n: async () => ({
    th: (await import('./i18n/th.json')).default,
    en: (await import('./i18n/en.json')).default,
  }),
  load: async () => ({ create: (await import('./instance')).create }),
}

export default mod
