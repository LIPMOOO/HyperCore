import { create } from 'zustand'
import type { AcademyDomain, CourseMeta, Flashcard, LabSession, Note } from '@shared/types'
import { api } from '../lib/api'
import { useSession } from './session'

export interface CourseProgress {
  done: string[]
  last?: string
  updatedAt: number
}

interface AcademyState {
  loaded: boolean
  /** Langue du catalogue chargé (les cours peuvent être traduits). */
  lang: 'fr' | 'en' | null
  error: string | null
  domains: AcademyDomain[]
  catalog: CourseMeta[]
  progress: Record<string, CourseProgress>
  notes: Note[]
  cards: Flashcard[]
  labs: Record<string, LabSession>
  load(force?: boolean): Promise<void>
  visit(courseId: string, chapterId: string): void
  setChapterDone(courseId: string, chapterId: string, done: boolean): void
  saveNotes(n: Note[]): void
  saveCards(c: Flashcard[]): void
  saveLab(s: LabSession | null, courseId: string): void
}

export function percent(c: CourseMeta, p?: CourseProgress): number {
  if (!c.chapters.length || !p) return 0
  return Math.round((p.done.filter((id) => c.chapters.some((ch) => ch.id === id)).length / c.chapters.length) * 100)
}

export const useAcademy = create<AcademyState>((set, get) => {
  const persist = (key: 'progress' | 'notes' | 'flashcards' | 'labSessions', value: unknown): void => void api.store.set(key, value).catch(() => undefined)
  return {
    loaded: false,
    lang: null,
    error: null,
    domains: [],
    catalog: [],
    progress: {},
    notes: [],
    cards: [],
    labs: {},

    async load(force = false) {
      const lang = useSession.getState().settings.language
      if (get().loaded && get().lang === lang && !force) return
      try {
        const [domains, catalog, progress, notes, cards, labs] = await Promise.all([
          api.academy.domains(lang),
          api.academy.catalog(lang),
          api.store.get<Record<string, CourseProgress>>('progress', {}),
          api.store.get<Note[]>('notes', []),
          api.store.get<Flashcard[]>('flashcards', []),
          api.store.get<Record<string, LabSession>>('labSessions', {})
        ])
        set({ domains, catalog, progress, notes, cards, labs, lang, loaded: true, error: null })
      } catch (e) {
        set({ error: (e as Error).message, loaded: true })
      }
    },

    visit(courseId, chapterId) {
      const cur = get().progress[courseId] ?? { done: [], updatedAt: 0 }
      const progress = { ...get().progress, [courseId]: { ...cur, last: chapterId, updatedAt: Date.now() } }
      set({ progress })
      persist('progress', progress)
    },

    setChapterDone(courseId, chapterId, done) {
      const cur = get().progress[courseId] ?? { done: [], updatedAt: 0 }
      const list = done ? [...new Set([...cur.done, chapterId])] : cur.done.filter((x) => x !== chapterId)
      const progress = { ...get().progress, [courseId]: { ...cur, done: list, updatedAt: Date.now() } }
      set({ progress })
      persist('progress', progress)
    },

    saveNotes(notes) {
      set({ notes })
      persist('notes', notes)
    },

    saveCards(cards) {
      set({ cards })
      persist('flashcards', cards)
    },

    saveLab(s, courseId) {
      const labs = { ...get().labs }
      if (s) labs[courseId] = s
      else delete labs[courseId]
      set({ labs })
      persist('labSessions', labs)
    }
  }
})
