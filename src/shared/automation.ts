import type { AutoNode, AutoNodeType, Automation } from './types'
import { N_, translate, type T } from './i18n'

const fr: T = (s, v) => translate('fr', s, v)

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
export function validateAutomation(a: Automation, t: T = fr): string[] {
  const errors: string[] = []
  const triggers = a.nodes.filter((n) => isTrigger(n.type))
  if (!triggers.length) errors.push(t('Ajoutez au moins un déclencheur'))
  for (const trig of triggers) if (!a.edges.some((e) => e.source === trig.id)) errors.push(t('Un déclencheur n’est relié à aucune action'))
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
  if (a.nodes.some((n) => visit(n.id))) errors.push(t('Le scénario contient une boucle'))
  return [...new Set(errors)]
}

/** Remplace {date}, {time} dans un texte. */
export function interpolate(s: string, now = new Date()): string {
  const pad = (n: number): string => String(n).padStart(2, '0')
  return s
    .replace(/\{date\}/g, `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`)
    .replace(/\{time\}/g, `${pad(now.getHours())}h${pad(now.getMinutes())}`)
}

/** Paramètres indispensables à chaque type de bloc (clé → libellé). */
export const REQUIRED_PARAMS: Partial<Record<AutoNodeType, Record<string, string>>> = {
  'trigger.schedule': { time: N_('Heure') },
  'condition.vmState': { vmKey: N_('Machine virtuelle') },
  'condition.deviceUp': { deviceId: N_('Équipement') },
  'action.vm': { vmKey: N_('Machine virtuelle'), action: N_('Action') },
  'action.snapshot': { vmKey: N_('Machine virtuelle') },
  'action.ssh': { serverId: N_('Serveur'), command: N_('Commande') },
  'action.wol': { mac: N_('Adresse MAC') },
  'action.workspace': { workspaceId: N_('Espace de travail') }
}

const MAC = /^([0-9a-f]{2}[:-]){5}[0-9a-f]{2}$/i
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/

/** Problèmes de configuration d'un bloc (paramètres manquants ou invalides). */
export function nodeIssues(n: AutoNode, t: T = fr): string[] {
  const p = n.params
  const issues = Object.entries(REQUIRED_PARAMS[n.type] ?? {})
    .filter(([k]) => !(p[k] ?? '').trim())
    .map(([, label]) => t('{field} à renseigner', { field: t(label) }))
  if (n.type === 'trigger.schedule' && p.time && !TIME.test(p.time)) issues.push(t('Heure invalide (HH:MM)'))
  if (n.type === 'trigger.schedule' && p.days !== undefined && !p.days.split(',').some((d) => d.trim() !== '')) issues.push(t('Choisissez au moins un jour'))
  if (n.type === 'trigger.interval' && !(Number(p.minutes) >= 1)) issues.push(t('Intervalle d’au moins 1 minute'))
  if (n.type === 'action.delay' && !(Number(p.seconds) >= 1 && Number(p.seconds) <= 3600)) issues.push(t('Durée entre 1 et 3600 secondes'))
  if (n.type === 'action.wol' && p.mac && !MAC.test(p.mac.trim())) issues.push(t('Adresse MAC invalide'))
  if (n.type === 'action.music' && p.mode === 'ambiance' && !p.ambianceId) issues.push(t('Ambiance à choisir'))
  return issues
}

/** Validation complète : structure du scénario puis configuration de chaque bloc. */
export function automationIssues(a: Automation, t: T = fr): string[] {
  const errors = validateAutomation(a, t)
  const unreachable = a.nodes.filter((n) => !isTrigger(n.type) && !a.edges.some((e) => e.target === n.id))
  if (unreachable.length) errors.push(t('{n} bloc(s) ne sont reliés à aucun déclencheur', { n: unreachable.length }))
  const bad = a.nodes.filter((n) => nodeIssues(n).length)
  if (bad.length) errors.push(t('{n} bloc(s) à configurer', { n: bad.length }))
  return errors
}
