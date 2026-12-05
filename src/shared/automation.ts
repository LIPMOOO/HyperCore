import type { AutoNode, AutoNodeType, Automation } from './types'

export const isTrigger = (t: AutoNodeType): boolean => t.startsWith('trigger.')
export const isCondition = (t: AutoNodeType): boolean => t.startsWith('condition.')

/** Nœuds suivants d'un nœud (pour une condition : uniquement la branche choisie). */
export function nextNodes(a: Automation, nodeId: string, branch?: 'true' | 'false'): AutoNode[] {
  return a.edges
    .filter((e) => e.source === nodeId && (branch === undefined || (e.sourceHandle ?? 'true') === branch))
    .map((e) => a.nodes.find((n) => n.id === e.target))
    .filter((n): n is AutoNode => Boolean(n))
}

/** Vérifie qu'un déclencheur planifié doit s'exécuter à la minute donnée. */
export function scheduleMatches(params: Record<string, string>, date: Date): boolean {
  const [h, m] = (params.time ?? '').split(':').map(Number)
  if (isNaN(h) || isNaN(m)) return false
  const days = (params.days ?? '1,2,3,4,5,6,0')
    .split(',')
    .map((d) => Number(d.trim()))
    .filter((d) => !isNaN(d))
  return date.getHours() === h && date.getMinutes() === m && days.includes(date.getDay())
}

/** Contrôle de cohérence avant enregistrement. */
export function validateAutomation(a: Automation): string[] {
  const errors: string[] = []
  const triggers = a.nodes.filter((n) => isTrigger(n.type))
  if (!triggers.length) errors.push('Ajoutez au moins un déclencheur')
  for (const t of triggers) if (!a.edges.some((e) => e.source === t.id)) errors.push('Un déclencheur n’est relié à aucune action')
  // Détection de cycle (parcours en profondeur).
  const visiting = new Set<string>()
  const done = new Set<string>()
  const visit = (id: string): boolean => {
    if (visiting.has(id)) return true
    if (done.has(id)) return false
    visiting.add(id)
    const cyc = a.edges.filter((e) => e.source === id).some((e) => visit(e.target))
    visiting.delete(id)
    done.add(id)
    return cyc
  }
  if (a.nodes.some((n) => visit(n.id))) errors.push('Le scénario contient une boucle')
  return [...new Set(errors)]
}

/** Remplace {date}, {time} dans un texte. */
export function interpolate(s: string, now = new Date()): string {
  const pad = (n: number): string => String(n).padStart(2, '0')
  return s
    .replace(/\{date\}/g, `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`)
    .replace(/\{time\}/g, `${pad(now.getHours())}h${pad(now.getMinutes())}`)
}
