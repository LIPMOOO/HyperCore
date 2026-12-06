import {
  Bell,
  Boxes,
  Camera,
  Clock,
  GitBranch,
  Hand,
  LayoutGrid,
  Music2,
  Power,
  Radar,
  Repeat,
  Rocket,
  Terminal,
  Timer,
  WifiOff,
  Wifi,
  Zap,
  type LucideIcon
} from 'lucide-react'
import type { AutoNode, AutoNodeType, Automation } from '@shared/types'

export type Category = 'trigger' | 'condition' | 'action'

export type FieldKind = 'text' | 'textarea' | 'number' | 'time' | 'days' | 'select' | 'toggle' | 'vm' | 'server' | 'device' | 'deviceAny' | 'ambiance' | 'workspace'

export interface FieldDef {
  key: string
  label: string
  kind: FieldKind
  options?: { value: string; label: string }[]
  placeholder?: string
  hint?: string
  /** Champ affiché seulement si la condition est remplie. */
  when?: (p: Record<string, string>) => boolean
}

/** Données utiles pour résumer un bloc (noms de VM, serveurs…). */
export interface BlockContext {
  vmName: (key: string) => string | undefined
  serverName: (id: string) => string | undefined
  deviceName: (id: string) => string | undefined
  ambianceName: (id: string) => string | undefined
  workspaceName: (id: string) => string | undefined
}

export interface BlockDef {
  type: AutoNodeType
  category: Category
  label: string
  description: string
  icon: LucideIcon
  fields: FieldDef[]
  defaults?: Record<string, string>
  /** Résumé affiché sur le bloc (les libellés sont traduits par l'appelant via la clé renvoyée). */
  summary: (p: Record<string, string>, ctx: BlockContext) => string
}

const DAYS = [
  { value: '1', label: 'Lun' },
  { value: '2', label: 'Mar' },
  { value: '3', label: 'Mer' },
  { value: '4', label: 'Jeu' },
  { value: '5', label: 'Ven' },
  { value: '6', label: 'Sam' },
  { value: '0', label: 'Dim' }
]
export const DAY_OPTIONS = DAYS

export const VM_ACTIONS = [
  { value: 'start', label: 'Démarrer' },
  { value: 'shutdown', label: 'Arrêter proprement' },
  { value: 'stop', label: 'Couper' },
  { value: 'restart', label: 'Redémarrer' },
  { value: 'pause', label: 'Mettre en pause' },
  { value: 'resume', label: 'Reprendre' },
  { value: 'save', label: 'Sauvegarder l’état' }
]

const VM_STATES = [
  { value: 'running', label: 'Démarrée' },
  { value: 'stopped', label: 'Arrêtée' },
  { value: 'paused', label: 'En pause' },
  { value: 'saved', label: 'État sauvegardé' }
]

const daysLabel = (d?: string): string => {
  const set = (d ?? '1,2,3,4,5,6,0').split(',').filter(Boolean)
  if (set.length === 7) return 'tous les jours'
  if (set.length === 5 && ['1', '2', '3', '4', '5'].every((x) => set.includes(x))) return 'du lundi au vendredi'
  if (set.length === 2 && set.includes('6') && set.includes('0')) return 'le week-end'
  return DAYS.filter((x) => set.includes(x.value))
    .map((x) => x.label)
    .join(', ')
}

const opt = (list: { value: string; label: string }[], v?: string): string | undefined => list.find((x) => x.value === v)?.label

export const BLOCKS: BlockDef[] = [
  /* Déclencheurs */
  {
    type: 'trigger.manual',
    category: 'trigger',
    label: 'Manuel',
    description: 'Lancé avec le bouton « Exécuter ».',
    icon: Hand,
    fields: [],
    summary: () => 'Avec le bouton Exécuter'
  },
  {
    type: 'trigger.schedule',
    category: 'trigger',
    label: 'Planifié',
    description: 'À une heure précise, certains jours.',
    icon: Clock,
    fields: [
      { key: 'time', label: 'Heure', kind: 'time' },
      { key: 'days', label: 'Jours', kind: 'days' }
    ],
    defaults: { time: '08:00', days: '1,2,3,4,5' },
    summary: (p) => `${p.time || '--:--'}, ${daysLabel(p.days)}`
  },
  {
    type: 'trigger.interval',
    category: 'trigger',
    label: 'Intervalle',
    description: 'Régulièrement, toutes les N minutes.',
    icon: Repeat,
    fields: [{ key: 'minutes', label: 'Toutes les (minutes)', kind: 'number' }],
    defaults: { minutes: '15' },
    summary: (p) => `Toutes les ${p.minutes || '?'} min`
  },
  {
    type: 'trigger.startup',
    category: 'trigger',
    label: 'Au démarrage',
    description: 'À l’ouverture de session dans HYPERCORE.',
    icon: Rocket,
    fields: [],
    summary: () => 'À l’ouverture de session'
  },
  {
    type: 'trigger.networkDown',
    category: 'trigger',
    label: 'Équipement injoignable',
    description: 'Quand un équipement surveillé ne répond plus.',
    icon: WifiOff,
    fields: [{ key: 'deviceId', label: 'Équipement', kind: 'deviceAny' }],
    defaults: { deviceId: 'any' },
    summary: (p, c) => (p.deviceId && p.deviceId !== 'any' ? `${c.deviceName(p.deviceId) ?? '?'} ne répond plus` : 'N’importe quel équipement tombe')
  },
  {
    type: 'trigger.networkUp',
    category: 'trigger',
    label: 'Équipement rétabli',
    description: 'Quand un équipement répond de nouveau.',
    icon: Wifi,
    fields: [{ key: 'deviceId', label: 'Équipement', kind: 'deviceAny' }],
    defaults: { deviceId: 'any' },
    summary: (p, c) => (p.deviceId && p.deviceId !== 'any' ? `${c.deviceName(p.deviceId) ?? '?'} répond de nouveau` : 'N’importe quel équipement revient')
  },

  /* Conditions */
  {
    type: 'condition.vmState',
    category: 'condition',
    label: 'État d’une VM',
    description: 'Continue par « oui » ou « non » selon l’état d’une machine.',
    icon: Boxes,
    fields: [
      { key: 'vmKey', label: 'Machine virtuelle', kind: 'vm' },
      { key: 'state', label: 'Est', kind: 'select', options: VM_STATES }
    ],
    defaults: { state: 'running' },
    summary: (p, c) => `${c.vmName(p.vmKey) ?? 'VM ?'} est ${(opt(VM_STATES, p.state) ?? 'démarrée').toLowerCase()} ?`
  },
  {
    type: 'condition.deviceUp',
    category: 'condition',
    label: 'Équipement en ligne',
    description: 'Continue par « oui » si l’équipement répond.',
    icon: Radar,
    fields: [{ key: 'deviceId', label: 'Équipement', kind: 'device' }],
    summary: (p, c) => `${c.deviceName(p.deviceId) ?? 'Équipement ?'} répond ?`
  },

  /* Actions */
  {
    type: 'action.vm',
    category: 'action',
    label: 'Piloter une VM',
    description: 'Démarrer, arrêter, redémarrer une machine virtuelle.',
    icon: Power,
    fields: [
      { key: 'vmKey', label: 'Machine virtuelle', kind: 'vm' },
      { key: 'action', label: 'Action', kind: 'select', options: VM_ACTIONS }
    ],
    defaults: { action: 'start' },
    summary: (p, c) => `${opt(VM_ACTIONS, p.action) ?? '?'} ${c.vmName(p.vmKey) ?? 'une VM'}`
  },
  {
    type: 'action.snapshot',
    category: 'action',
    label: 'Instantané',
    description: 'Prendre un instantané d’une machine virtuelle.',
    icon: Camera,
    fields: [
      { key: 'vmKey', label: 'Machine virtuelle', kind: 'vm' },
      { key: 'name', label: 'Nom de l’instantané', kind: 'text', placeholder: 'auto-{date}-{time}', hint: '{date} et {time} sont remplacés au moment de l’exécution.' }
    ],
    defaults: { name: 'auto-{date}-{time}' },
    summary: (p, c) => `${c.vmName(p.vmKey) ?? 'VM ?'} · ${p.name || 'auto-{date}-{time}'}`
  },
  {
    type: 'action.ssh',
    category: 'action',
    label: 'Commande SSH',
    description: 'Exécuter une commande sur un serveur.',
    icon: Terminal,
    fields: [
      { key: 'serverId', label: 'Serveur', kind: 'server' },
      { key: 'command', label: 'Commande', kind: 'textarea', placeholder: 'sudo apt update && sudo apt -y upgrade' },
      { key: 'failOnError', label: 'Arrêter le scénario si la commande échoue', kind: 'toggle' }
    ],
    summary: (p, c) => `${c.serverName(p.serverId) ?? 'Serveur ?'} : ${p.command ? p.command.split('\n')[0].slice(0, 40) : '…'}`
  },
  {
    type: 'action.notify',
    category: 'action',
    label: 'Notification',
    description: 'Afficher une notification.',
    icon: Bell,
    fields: [
      {
        key: 'level',
        label: 'Type',
        kind: 'select',
        options: [
          { value: 'info', label: 'Information' },
          { value: 'success', label: 'Succès' },
          { value: 'warning', label: 'Avertissement' },
          { value: 'error', label: 'Erreur' }
        ]
      },
      { key: 'title', label: 'Titre', kind: 'text', placeholder: 'Nom du scénario par défaut' },
      { key: 'message', label: 'Message', kind: 'textarea', hint: '{date} et {time} sont remplacés au moment de l’exécution.' }
    ],
    defaults: { level: 'info' },
    summary: (p) => p.title || p.message || 'Notification'
  },
  {
    type: 'action.delay',
    category: 'action',
    label: 'Attendre',
    description: 'Faire une pause avant le bloc suivant.',
    icon: Timer,
    fields: [{ key: 'seconds', label: 'Durée (secondes)', kind: 'number' }],
    defaults: { seconds: '30' },
    summary: (p) => `${p.seconds || '?'} s`
  },
  {
    type: 'action.music',
    category: 'action',
    label: 'Musique',
    description: 'Lancer, mettre en pause ou appliquer une ambiance.',
    icon: Music2,
    fields: [
      {
        key: 'mode',
        label: 'Action',
        kind: 'select',
        options: [
          { value: 'play', label: 'Lecture' },
          { value: 'pause', label: 'Pause' },
          { value: 'ambiance', label: 'Appliquer une ambiance' }
        ]
      },
      { key: 'ambianceId', label: 'Ambiance', kind: 'ambiance', when: (p) => p.mode === 'ambiance' }
    ],
    defaults: { mode: 'play' },
    summary: (p, c) => (p.mode === 'pause' ? 'Pause' : p.mode === 'ambiance' ? `Ambiance ${c.ambianceName(p.ambianceId) ?? '?'}` : 'Lecture')
  },
  {
    type: 'action.wol',
    category: 'action',
    label: 'Wake-on-LAN',
    description: 'Réveiller une machine du réseau.',
    icon: Zap,
    fields: [{ key: 'mac', label: 'Adresse MAC', kind: 'text', placeholder: '00:11:22:33:44:55' }],
    summary: (p) => p.mac || 'MAC ?'
  },
  {
    type: 'action.workspace',
    category: 'action',
    label: 'Espace de travail',
    description: 'Basculer vers un espace de travail.',
    icon: LayoutGrid,
    fields: [{ key: 'workspaceId', label: 'Espace de travail', kind: 'workspace' }],
    summary: (p, c) => c.workspaceName(p.workspaceId) ?? 'Espace ?'
  }
]

export const blockDef = (type: AutoNodeType): BlockDef => BLOCKS.find((b) => b.type === type) ?? BLOCKS[0]
export const CATEGORY_ICON: Record<Category, LucideIcon> = { trigger: Zap, condition: GitBranch, action: Power }

/* ------------------------------------------------------------------ */
/* Modèles de scénarios                                                */
/* ------------------------------------------------------------------ */

export interface Template {
  id: string
  name: string
  description: string
  build: (uid: () => string) => Pick<Automation, 'nodes' | 'edges'>
}

const n = (id: string, type: AutoNodeType, x: number, y: number, params: Record<string, string> = {}): AutoNode => ({
  id,
  type,
  x,
  y,
  params: { ...(blockDef(type).defaults ?? {}), ...params }
})

export const TEMPLATES: Template[] = [
  {
    id: 'blank',
    name: 'Scénario vide',
    description: 'Un déclencheur manuel, à compléter.',
    build: (uid) => ({ nodes: [n(uid(), 'trigger.manual', 80, 160)], edges: [] })
  },
  {
    id: 'lab-morning',
    name: 'Démarrer mon lab le matin',
    description: 'En semaine à 8 h : démarre une VM puis vous prévient.',
    build: (uid) => {
      const [a, b, c] = [uid(), uid(), uid()]
      return {
        nodes: [n(a, 'trigger.schedule', 60, 140), n(b, 'action.vm', 360, 140, { action: 'start' }), n(c, 'action.notify', 660, 140, { level: 'success', title: 'Lab prêt', message: 'Votre machine a démarré à {time}.' })],
        edges: [
          { id: uid(), source: a, target: b },
          { id: uid(), source: b, target: c }
        ]
      }
    }
  },
  {
    id: 'nightly-snapshot',
    name: 'Instantané chaque soir',
    description: 'À 22 h, si la VM tourne, prend un instantané daté.',
    build: (uid) => {
      const [a, b, c, d] = [uid(), uid(), uid(), uid()]
      return {
        nodes: [
          n(a, 'trigger.schedule', 40, 160, { time: '22:00', days: '1,2,3,4,5,6,0' }),
          n(b, 'condition.vmState', 330, 160),
          n(c, 'action.snapshot', 640, 70),
          n(d, 'action.notify', 640, 270, { level: 'info', title: 'Instantané ignoré', message: 'La VM était arrêtée.' })
        ],
        edges: [
          { id: uid(), source: a, target: b },
          { id: uid(), source: b, target: c, sourceHandle: 'true' },
          { id: uid(), source: b, target: d, sourceHandle: 'false' }
        ]
      }
    }
  },
  {
    id: 'network-alert',
    name: 'Alerte réseau',
    description: 'Quand un équipement tombe : notification d’erreur.',
    build: (uid) => {
      const [a, b] = [uid(), uid()]
      return {
        nodes: [n(a, 'trigger.networkDown', 80, 160), n(b, 'action.notify', 400, 160, { level: 'error', title: 'Panne réseau', message: 'Un équipement ne répond plus ({time}).' })],
        edges: [{ id: uid(), source: a, target: b }]
      }
    }
  },
  {
    id: 'focus',
    name: 'Mode concentration',
    description: 'Bascule d’espace de travail et lance une ambiance.',
    build: (uid) => {
      const [a, b, c] = [uid(), uid(), uid()]
      return {
        nodes: [n(a, 'trigger.manual', 60, 160), n(b, 'action.workspace', 360, 160), n(c, 'action.music', 660, 160, { mode: 'ambiance' })],
        edges: [
          { id: uid(), source: a, target: b },
          { id: uid(), source: b, target: c }
        ]
      }
    }
  }
]
