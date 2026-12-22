import { describe, expect, it } from 'vitest'
import { buildSeo } from './seo'
import { site } from './site.config'

describe('buildSeo', () => {
  it('uses the brand alone on the home page', () => {
    const t = buildSeo({
      lang: 'en',
      path: '',
      title: '',
      description: 'd',
      image: 'manual-gearbox',
    })
    expect(t.title).toBe(site.name.en)
    expect(t.canonical).toBe(`https://${site.domain}/en`)
  })

  it('puts the page name before the brand and points the image at /thumbs', () => {
    const t = buildSeo({
      lang: 'th',
      path: 'car/manual-gearbox',
      title: 'เกียร์ธรรมดา 5 สปีด',
      description: 'd',
      image: 'manual-gearbox',
    })
    expect(t.title).toBe(`เกียร์ธรรมดา 5 สปีด · ${site.name.th}`)
    expect(t.image).toBe(`https://${site.domain}/thumbs/manual-gearbox.jpg`)
    expect(t.locale).toBe('th_TH')
  })

  it('links both languages and an x-default', () => {
    const t = buildSeo({ lang: 'en', path: 'car', title: 'Cars', description: 'd', image: 'x' })
    expect(t.alternates.map((a) => a.hreflang)).toEqual(['th', 'en', 'x-default'])
    expect(t.alternates[0].href).toBe(`https://${site.domain}/th/car`)
  })
})
