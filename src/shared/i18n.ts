import { EN } from './en'

export type Lang = 'fr' | 'en'
export type Vars = Record<string, string | number>
export type T = (s: string, vars?: Vars) => string

/**
 * Traduction façon gettext : la chaîne française sert de clé,
 * le dictionnaire anglais fournit la traduction (repli sur le français).
 * Les variables s'écrivent {nom} dans la clé comme dans la traduction.
 */
export function translate(lang: Lang, s: string, vars?: Vars): string {
  let out = lang === 'en' ? (EN[s] ?? s) : s
  if (vars) for (const [k, v] of Object.entries(vars)) out = out.split(`{${k}}`).join(String(v))
  return out
}

/** Marque une chaîne à traduire plus tard (libellés rangés dans des tables) sans la traduire. */
export const N_ = (s: string): string => s

let current: Lang = 'fr'

/** Langue utilisée par `trMain` (processus principal). */
export function setLanguage(lang: Lang): void {
  current = lang === 'en' ? 'en' : 'fr'
}

export function currentLanguage(): Lang {
  return current
}

/** Traduction dans la langue courante du processus principal. */
export const trMain: T = (s, vars) => translate(current, s, vars)

/** Locale BCP 47 pour les dates et nombres. */
export const localeOf = (lang: Lang): string => (lang === 'en' ? 'en-GB' : 'fr-FR')
