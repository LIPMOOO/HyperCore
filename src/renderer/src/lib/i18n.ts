import { useCallback } from 'react'
import { useSession } from '../stores/session'
import { EN } from './en'

type Vars = Record<string, string | number>

/**
 * Traduction façon gettext : la chaîne française sert de clé,
 * le dictionnaire anglais fournit la traduction (repli sur le français).
 */
export function translate(lang: 'fr' | 'en', s: string, vars?: Vars): string {
  let out = lang === 'en' ? (EN[s] ?? s) : s
  if (vars) for (const [k, v] of Object.entries(vars)) out = out.split(`{${k}}`).join(String(v))
  return out
}

export function useT(): (s: string, vars?: Vars) => string {
  const lang = useSession((st) => st.settings.language)
  return useCallback((s: string, vars?: Vars) => translate(lang, s, vars), [lang])
}

export function tr(s: string, vars?: Vars): string {
  return translate(useSession.getState().settings.language, s, vars)
}

export function useLang(): 'fr' | 'en' {
  return useSession((st) => st.settings.language)
}
