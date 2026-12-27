/**
 * Parses the editable `homepage.html` into structured sections for `Landing.vue` and `HomePage.vue`.
 * Pure and DOM-free so SSR, the browser and Node tests produce the exact same data.
 */

export type HomeIconKind =
  | 'linkedin'
  | 'x'
  | 'github'
  | 'bluesky'
  | 'facebook'
  | 'writing'
  | 'miles'
  | 'globe'

export interface HomeSpot {
  id: string
  icon: HomeIconKind
  label: string
  href: string
  accent: string
  cta: string
  detailsHtml: string
}

export interface HomeStairs {
  title: string
  subtitle: string
}

export interface ParsedHomepage {
  introHtml: string
  spots: HomeSpot[]
  stairs: HomeStairs
}

const KNOWN_ICONS = new Set<HomeIconKind>([
  'linkedin',
  'x',
  'github',
  'bluesky',
  'facebook',
  'writing',
  'miles',
  'globe',
])

const HEX_COLOR = /^#[0-9a-f]{3,8}$/i

function decodeAttr(v: string): string {
  return v
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
}

function parseAttrs(tag: string): Record<string, string> {
  const attrs: Record<string, string> = {}
  const re = /([a-zA-Z0-9_-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g
  let m: RegExpExecArray | null
  while ((m = re.exec(tag))) {
    attrs[m[1]!.toLowerCase()] = decodeAttr(m[2] ?? m[3] ?? '')
  }
  return attrs
}

function stripComments(html: string): string {
  return html.replace(/<!--[\s\S]*?-->/g, '')
}

function stripTags(html: string): string {
  return decodeAttr(html.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim())
}

function safeHref(href: string): string {
  const trimmed = href.trim()
  return /^https?:\/\//i.test(trimmed) ? trimmed : ''
}

export function parseHomepageHtml(raw: string): ParsedHomepage {
  const src = stripComments(raw)

  const introMatch = src.match(/<header\b[^>]*\bdata-intro\b[^>]*>([\s\S]*?)<\/header>/i)
  const introHtml = (introMatch?.[1] ?? '').trim()

  const spots: HomeSpot[] = []
  const articleRe = /<article\b([^>]*\bdata-spot\b[^>]*)>([\s\S]*?)<\/article>/gi
  let m: RegExpExecArray | null
  while ((m = articleRe.exec(src))) {
    const attrs = parseAttrs(m[1] ?? '')
    const id = (attrs['data-spot'] ?? '').trim()
    if (!id) continue
    const rawIcon = (attrs['data-icon'] ?? id).trim().toLowerCase() as HomeIconKind
    const icon: HomeIconKind = KNOWN_ICONS.has(rawIcon) ? rawIcon : 'globe'
    const label = (attrs['data-label'] ?? id).trim()
    const href = safeHref(attrs['data-href'] ?? '')
    const rawAccent = (attrs['data-accent'] ?? '').trim()
    const accent = HEX_COLOR.test(rawAccent) ? rawAccent : '#e08a4c'
    const cta = (attrs['data-cta'] ?? `Open ${label}`).trim()
    const detailsHtml = (m[2] ?? '').trim()
    spots.push({ id, icon, label, href, accent, cta, detailsHtml })
  }

  const stairsBlock = src.match(/<aside\b[^>]*\bdata-stairs\b[^>]*>([\s\S]*?)<\/aside>/i)?.[1] ?? ''
  const titleMatch = stairsBlock.match(/<[^>]*\bdata-stairs-title\b[^>]*>([\s\S]*?)<\/[^>]+>/i)
  const subMatch = stairsBlock.match(/<[^>]*\bdata-stairs-sub\b[^>]*>([\s\S]*?)<\/[^>]+>/i)
  const stairs: HomeStairs = {
    title: titleMatch ? stripTags(titleMatch[1] ?? '') : 'Welcome to my weird corner of the internet',
    subtitle: subMatch ? stripTags(subMatch[1] ?? '') : 'Down the stairs, through my house',
  }

  return { introHtml, spots, stairs }
}
