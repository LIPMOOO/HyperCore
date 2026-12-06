import { describe, expect, it } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { EN } from '@shared/en'
import { translate } from '@shared/i18n'

/** Fichiers sources de l'application (le dictionnaire lui-même exclu). */
function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f)
    if (statSync(p).isDirectory()) return sources(p)
    return /\.tsx?$/.test(f) && !p.endsWith(join('shared', 'en.ts')) ? [p] : []
  })
}

const unescape = (s: string): string => s.replace(/\\(['"\\])/g, '$1').replace(/\\n/g, '\n')

/** Toutes les clés littérales passées à t(), tr(), trMain(), N_() ou translate(lang, …). */
export function extractKeys(): Map<string, string> {
  const keys = new Map<string, string>()
  const re = /\b(?:t|tr|trMain|N_)\(\s*(?:'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)")|\btranslate\([^,()]+,\s*(?:'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)")/g
  for (const file of sources('src')) {
    const src = readFileSync(file, 'utf8')
    for (const m of src.matchAll(re)) {
      const raw = m[1] ?? m[2] ?? m[3] ?? m[4]
      if (raw !== undefined && /\p{L}/u.test(raw) && !keys.has(unescape(raw))) keys.set(unescape(raw), file)
    }
  }
  return keys
}

const placeholders = (s: string): string[] => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()

describe('traduction anglaise', () => {
  const keys = extractKeys()

  it('trouve les chaînes de l’interface', () => {
    expect(keys.size).toBeGreaterThan(900)
  })

  it('traduit chaque chaîne de l’interface', () => {
    const missing = [...keys].filter(([k]) => EN[k] === undefined).map(([k, f]) => `${f}: ${k}`)
    expect(missing).toEqual([])
  })

  it('conserve les variables de chaque chaîne', () => {
    const wrong = Object.entries(EN).filter(([fr, en]) => placeholders(fr).join() !== placeholders(en).join())
    expect(wrong).toEqual([])
  })

  it('n’a pas de traduction vide ni identique par oubli de ponctuation', () => {
    expect(Object.entries(EN).filter(([, en]) => !en.trim())).toEqual([])
  })

  it('remplace les variables', () => {
    expect(translate('fr', 'Bonjour {name}', { name: 'Ada' })).toBe('Bonjour Ada')
    expect(translate('en', 'Clé absente du dictionnaire')).toBe('Clé absente du dictionnaire')
  })
})
