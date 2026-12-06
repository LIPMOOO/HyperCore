import { useCallback } from 'react'
import { translate, type T } from '@shared/i18n'
import { useSession } from '../stores/session'

export { N_, localeOf } from '@shared/i18n'

export function useT(): T {
  const lang = useSession((st) => st.settings.language)
  return useCallback<T>((s, vars) => translate(lang, s, vars), [lang])
}

/** Traduction hors composant (stores, moteur d'automatisation…). */
export const tr: T = (s, vars) => translate(useSession.getState().settings.language, s, vars)

export function useLang(): 'fr' | 'en' {
  return useSession((st) => st.settings.language)
}
