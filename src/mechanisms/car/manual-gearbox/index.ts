import type { MechanismModule } from '../../types'

const mod: MechanismModule = {
  id: 'manual-gearbox',
  category: 'car',
  status: 'ready',
  order: 1,
  hero: true,
  i18n: async () => ({
    th: (await import('./i18n/th.json')).default,
    en: (await import('./i18n/en.json')).default,
  }),
  load: async () => ({ create: (await import('./instance')).create }),
}

export default mod
