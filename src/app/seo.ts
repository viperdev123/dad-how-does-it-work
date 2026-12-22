// Per-route <title>, description, Open Graph and hreflang (SPEC §10). Pure builder + a DOM applier.
import { site } from './site.config'

export interface SeoInput {
  lang: 'th' | 'en'
  /** route path without the language, e.g. '', 'car', 'car/manual-gearbox' */
  path: string
  /** page heading, empty on the home page */
  title: string
  description: string
  /** file under /thumbs without extension, e.g. 'manual-gearbox' */
  image: string
}

export interface SeoTags {
  title: string
  description: string
  canonical: string
  image: string
  locale: string
  alternates: { hreflang: string; href: string }[]
}

const origin = () => `https://${site.domain}`
const urlFor = (lang: string, path: string) => `${origin()}/${lang}${path ? `/${path}` : ''}`

export function buildSeo(i: SeoInput): SeoTags {
  const brand = site.name[i.lang]
  return {
    title: i.title ? `${i.title} · ${brand}` : brand,
    description: i.description,
    canonical: urlFor(i.lang, i.path),
    image: `${origin()}/thumbs/${i.image}.jpg`,
    locale: i.lang === 'th' ? 'th_TH' : 'en_US',
    alternates: [
      { hreflang: 'th', href: urlFor('th', i.path) },
      { hreflang: 'en', href: urlFor('en', i.path) },
      { hreflang: 'x-default', href: urlFor('en', i.path) },
    ],
  }
}

function upsert(selector: string, make: () => HTMLElement, attr: string, value: string) {
  let el = document.head.querySelector<HTMLElement>(selector)
  if (!el) {
    el = make()
    document.head.appendChild(el)
  }
  el.setAttribute(attr, value)
}
const meta = (key: 'name' | 'property', name: string, content: string) =>
  upsert(
    `meta[${key}="${name}"]`,
    () => {
      const m = document.createElement('meta')
      m.setAttribute(key, name)
      return m
    },
    'content',
    content,
  )

export function applySeo(tags: SeoTags) {
  document.title = tags.title
  meta('name', 'description', tags.description)
  meta('property', 'og:title', tags.title)
  meta('property', 'og:description', tags.description)
  meta('property', 'og:image', tags.image)
  meta('property', 'og:url', tags.canonical)
  meta('property', 'og:type', 'website')
  meta('property', 'og:locale', tags.locale)
  meta('name', 'twitter:card', 'summary_large_image')
  upsert(
    'link[rel="canonical"]',
    () => {
      const l = document.createElement('link')
      l.rel = 'canonical'
      return l
    },
    'href',
    tags.canonical,
  )
  document.head.querySelectorAll('link[rel="alternate"][hreflang]').forEach((n) => n.remove())
  for (const a of tags.alternates) {
    const l = document.createElement('link')
    l.rel = 'alternate'
    l.hreflang = a.hreflang
    l.href = a.href
    document.head.appendChild(l)
  }
}
