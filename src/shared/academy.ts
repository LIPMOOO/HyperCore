import type { Flashcard } from './types'

/** Teste l'expression attendue d'une vérification de lab ; « (?i) » en tête rend le test insensible à la casse. */
export function matchExpect(expect: string, output: string): boolean {
  let src = expect
  let flags = 'm'
  if (src.startsWith('(?i)')) {
    src = src.slice(4)
    flags = 'mi'
  }
  try {
    return new RegExp(src, flags).test(output)
  } catch {
    return output.includes(expect)
  }
}

/** Intervalles de révision (jours) du système de Leitner : boîte 1 → 0 j, boîte 5 → 14 j. */
export const LEITNER_DAYS = [0, 1, 3, 7, 14]
export const LEITNER_MAX_BOX = LEITNER_DAYS.length
const DAY = 86_400_000

export type ReviewGrade = 'again' | 'hard' | 'good'

/** Nouvelle boîte et prochaine échéance d'une fiche après une révision. */
export function reviewCard(card: Flashcard, grade: ReviewGrade, now = Date.now()): Flashcard {
  if (grade === 'again') return { ...card, box: 1, dueAt: now + 60_000 }
  const box = grade === 'good' ? Math.min(LEITNER_MAX_BOX, card.box + 1) : Math.max(1, card.box)
  // Une fiche « difficile » restée en boîte 1 revient le lendemain plutôt que tout de suite.
  const days = Math.max(LEITNER_DAYS[box - 1], grade === 'hard' ? 1 : 0)
  return { ...card, box, dueAt: now + days * DAY }
}

export const isDue = (card: Flashcard, now = Date.now()): boolean => card.dueAt <= now
