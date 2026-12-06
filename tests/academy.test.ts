import { describe, expect, it } from 'vitest'
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { isDue, matchExpect, reviewCard } from '@shared/academy'
import type { Flashcard } from '@shared/types'

const card = (box: number): Flashcard => ({ id: 'c', deck: 'd', front: 'f', back: 'b', box, dueAt: 0, createdAt: 0 })

describe('matchExpect', () => {
  it('teste une expression multiligne sensible à la casse', () => {
    expect(matchExpect('^Running$', 'Stopped\nRunning\n')).toBe(true)
    expect(matchExpect('^running$', 'Running')).toBe(false)
  })
  it('accepte le préfixe (?i)', () => {
    expect(matchExpect('(?i)^running$', 'RUNNING')).toBe(true)
  })
  it('retombe sur une recherche littérale si l’expression est invalide', () => {
    expect(matchExpect('a(b', 'xa(by')).toBe(true)
  })
})

describe('reviewCard (Leitner)', () => {
  const now = 1_000_000
  it('fait monter une fiche connue et l’éloigne', () => {
    const r = reviewCard(card(2), 'good', now)
    expect(r.box).toBe(3)
    expect(r.dueAt).toBe(now + 3 * 86_400_000)
  })
  it('plafonne à la dernière boîte', () => {
    expect(reviewCard(card(5), 'good', now).box).toBe(5)
  })
  it('renvoie une fiche oubliée en boîte 1, à revoir tout de suite', () => {
    const r = reviewCard(card(4), 'again', now)
    expect(r.box).toBe(1)
    expect(isDue(r, now + 61_000)).toBe(true)
  })
  it('garde la boîte d’une fiche difficile et la repousse d’au moins un jour', () => {
    const r = reviewCard(card(1), 'hard', now)
    expect(r.box).toBe(1)
    expect(r.dueAt).toBe(now + 86_400_000)
  })
})

describe('contenu Academy', () => {
  const root = join(__dirname, '..', 'content', 'academy')
  const domains = JSON.parse(readFileSync(join(root, 'domains.json'), 'utf8')) as { id: string }[]
  const dirs = readdirSync(join(root, 'courses'))

  it('couvre 4 domaines × 3 niveaux', () => {
    expect(domains).toHaveLength(4)
    const seen = new Set<string>()
    for (const d of dirs) {
      const c = JSON.parse(readFileSync(join(root, 'courses', d, 'course.json'), 'utf8')) as { domain: string; level: string }
      seen.add(`${c.domain}:${c.level}`)
    }
    expect(seen.size).toBe(12)
  })

  it('a des chapitres présents, un lab cohérent et des expressions valides', () => {
    for (const d of dirs) {
      const c = JSON.parse(readFileSync(join(root, 'courses', d, 'course.json'), 'utf8')) as {
        id: string
        domain: string
        chapters: { id: string; file?: string }[]
        lab?: { machines: { role: string }[]; steps: { check?: { machine: string; expect: string } }[] }
      }
      expect(c.id).toBe(d)
      expect(domains.some((x) => x.id === c.domain)).toBe(true)
      for (const ch of c.chapters) expect(existsSync(join(root, 'courses', d, ch.file ?? `${ch.id}.md`))).toBe(true)
      const roles = new Set(c.lab?.machines.map((m) => m.role))
      for (const s of c.lab?.steps ?? []) {
        if (!s.check) continue
        expect(roles.has(s.check.machine)).toBe(true)
        expect(() => new RegExp(s.check!.expect.replace(/^\(\?i\)/, ''), 'mi')).not.toThrow()
      }
    }
  })
})

describe('contenu Academy en anglais', () => {
  const root = join(__dirname, '..', 'content', 'academy')
  const dirs = readdirSync(join(root, 'courses'))
  const read = (...p: string[]): string => readFileSync(join(root, ...p), 'utf8')
  /** Langages des blocs de code, dans l'ordre (y compris dans les encadrés « > »). */
  const fences = (md: string): string[] =>
    md
      .split('\n')
      .map((l) => /^(?:>\s?)*```(\S*)/.exec(l)?.[1])
      .filter((x): x is string => x !== undefined)
  const callouts = (md: string): string[] => [...md.matchAll(/^>\s*\[!(\w+)\]/gm)].map((m) => m[1])
  const codeBlocks = (md: string): string[] => [...md.matchAll(/```[\s\S]*?```/g)].map((m) => m[0])

  type Course = {
    id: string
    domain: string
    level: string
    chapters: { id: string }[]
    lab?: {
      machines: { role: string; os: string }[]
      steps: { instructions: string; check?: { type: string; machine: string; command: string; expect: string } }[]
    }
  }

  it('traduit les domaines avec les mêmes identifiants', () => {
    const fr = JSON.parse(read('domains.json')) as { id: string; icon: string }[]
    const en = JSON.parse(read('domains.en.json')) as { id: string; icon: string }[]
    expect(en.map((d) => [d.id, d.icon])).toEqual(fr.map((d) => [d.id, d.icon]))
  })

  it('garde la même structure et les mêmes vérifications de lab', () => {
    for (const d of dirs) {
      const fr = JSON.parse(read('courses', d, 'course.json')) as Course
      const en = JSON.parse(read('courses', d, 'course.en.json')) as Course
      expect([en.id, en.domain, en.level]).toEqual([fr.id, fr.domain, fr.level])
      expect(en.chapters.map((c) => c.id)).toEqual(fr.chapters.map((c) => c.id))
      expect(en.lab?.machines.map((m) => [m.role, m.os])).toEqual(fr.lab?.machines.map((m) => [m.role, m.os]))
      expect(en.lab?.steps.map((s) => s.check)).toEqual(fr.lab?.steps.map((s) => s.check))
      fr.lab?.steps.forEach((s, i) => {
        expect(codeBlocks(en.lab!.steps[i].instructions)).toHaveLength(codeBlocks(s.instructions).length)
      })
    }
  })

  it('a chaque chapitre en anglais avec les mêmes blocs et encadrés', () => {
    for (const d of dirs) {
      const fr = JSON.parse(read('courses', d, 'course.json')) as Course
      for (const ch of fr.chapters) {
        const fmd = read('courses', d, `${ch.id}.md`)
        const emd = read('courses', d, `${ch.id}.en.md`)
        expect(fences(emd), `${d}/${ch.id}`).toEqual(fences(fmd))
        expect(callouts(emd), `${d}/${ch.id}`).toEqual(callouts(fmd))
      }
    }
  })
})
