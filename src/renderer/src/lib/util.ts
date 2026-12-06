export const uid = (): string => crypto.randomUUID()

/** Langue de l'interface, reflétée sur <html lang> par App (évite une dépendance au store). */
export const isEnglish = (): boolean => typeof document !== 'undefined' && document.documentElement.lang === 'en'

/** Unité « Go » ou « GB » selon la langue. */
export const gbUnit = (): string => (isEnglish() ? 'GB' : 'Go')
export const mbUnit = (): string => (isEnglish() ? 'MB' : 'Mo')

export function formatBytes(n: number | undefined): string {
  if (n === undefined || isNaN(n)) return '—'
  const u = isEnglish() ? ['B', 'KB', 'MB', 'GB', 'TB'] : ['o', 'Ko', 'Mo', 'Go', 'To']
  let i = 0
  while (n >= 1024 && i < u.length - 1) {
    n /= 1024
    i++
  }
  return `${n.toFixed(n < 10 && i > 0 ? 1 : 0)} ${u[i]}`
}

export function formatMB(mb: number | undefined): string {
  if (mb === undefined) return '—'
  return mb >= 1024 ? `${(mb / 1024).toFixed(mb % 1024 === 0 ? 0 : 1)} ${gbUnit()}` : `${mb} ${mbUnit()}`
}

export function formatDuration(sec: number | undefined): string {
  if (!sec || sec < 0) return '0:00'
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  const s = Math.floor(sec % 60)
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`
}

export function formatUptime(sec: number | undefined): string {
  if (!sec) return '—'
  const d = Math.floor(sec / 86400)
  const h = Math.floor((sec % 86400) / 3600)
  const m = Math.floor((sec % 3600) / 60)
  return [d ? `${d} ${isEnglish() ? 'd' : 'j'}` : '', h ? `${h} h` : '', `${m} min`].filter(Boolean).join(' ')
}

export function timeAgo(ts: number, lang: 'fr' | 'en'): string {
  const s = Math.round((Date.now() - ts) / 1000)
  const rtf = new Intl.RelativeTimeFormat(lang, { numeric: 'auto' })
  if (s < 60) return rtf.format(-s, 'second')
  if (s < 3600) return rtf.format(-Math.round(s / 60), 'minute')
  if (s < 86400) return rtf.format(-Math.round(s / 3600), 'hour')
  return rtf.format(-Math.round(s / 86400), 'day')
}

export function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v))
}

export function debounce<T extends (...args: never[]) => void>(fn: T, ms: number): T {
  let t: ReturnType<typeof setTimeout> | undefined
  return ((...args: Parameters<T>) => {
    clearTimeout(t)
    t = setTimeout(() => fn(...args), ms)
  }) as T
}

export function cx(...c: (string | false | null | undefined)[]): string {
  return c.filter(Boolean).join(' ')
}
