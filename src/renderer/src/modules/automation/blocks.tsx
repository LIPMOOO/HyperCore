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
import { N_, type T } from '@shared/i18n'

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
  /** Résumé affiché sur le bloc, déjà traduit. */
  summary: (p: Record<string, string>, ctx: BlockContext, t: T) => string
}

const DAYS = [
  { value: '1', label: N_('Lun') },
  { value: '2', label: N_('Mar') },
  { value: '3', label: N_('Mer') },
  { value: '4', label: N_('Jeu') },
  { value: '5', label: N_('Ven') },
  { value: '6', label: N_('Sam') },
  { value: '0', label: N_('Dim') }
]
export const DAY_OPTIONS = DAYS

export const VM_ACTIONS = [
  { value: 'start', label: N_('Démarrer') },
  { value: 'shutdown', label: N_('Arrêter proprement') },
  { value: 'stop', label: N_('Couper') },
  { value: 'restart', label: N_('Redémarrer') },
  { value: 'pause', label: N_('Mettre en pause') },
  { value: 'resume', label: N_('Reprendre') },
  { value: 'save', label: N_('Sauvegarder l’état') }
]

const VM_STATES = [
  { value: 'running', label: N_('Démarrée') },
  { value: 'stopped', label: N_('Arrêtée') },
  { value: 'paused', label: N_('En pause') },
  { value: 'saved', label: N_('État sauvegardé') }
]

const daysLabel = (d: string | undefined, t: T): string => {
  const set = (d ?? '1,2,3,4,5,6,0').split(',').filter(Boolean)
  if (set.length === 7) return t('tous les jours')
  if (set.length === 5 && ['1', '2', '3', '4', '5'].every((x) => set.includes(x))) return t('du lundi au vendredi')
  if (set.length === 2 && set.includes('6') && set.includes('0')) return t('le week-end')
  return DAYS.filter((x) => set.includes(x.value))
    .map((x) => t(x.label))
    .join(', ')
}

const opt = (list: { value: string; label: string }[], v: string | undefined, t: T): string | undefined => {
  const label = list.find((x) => x.value === v)?.label
  return label && t(label)
}

export const BLOCKS: BlockDef[] = [
  /* Déclencheurs */
  {
    type: 'trigger.manual',
    category: 'trigger',
    label: N_('Manuel'),
    description: N_('Lancé avec le bouton « Exécuter ».'),
    icon: Hand,
    fields: [],
    summary: (_p, _c, t) => t('Avec le bouton Exécuter')
  },
  {
    type: 'trigger.schedule',
    category: 'trigger',
    label: N_('Planifié'),
    description: N_('À une heure précise, certains jours.'),
    icon: Clock,
    fields: [
      { key: 'time', label: N_('Heure'), kind: 'time' },
      { key: 'days', label: N_('Jours'), kind: 'days' }
    ],
    defaults: { time: '08:00', days: '1,2,3,4,5' },
    summary: (p, _c, t) => `${p.time || '--:--'}, ${daysLabel(p.days, t)}`
  },
  {
    type: 'trigger.interval',
    category: 'trigger',
    label: N_('Intervalle'),
    description: N_('Régulièrement, toutes les N minutes.'),
    icon: Repeat,
    fields: [{ key: 'minutes', label: N_('Toutes les (minutes)'), kind: 'number' }],
    defaults: { minutes: '15' },
    summary: (p, _c, t) => t('Toutes les {n} min', { n: p.minutes || '?' })
  },
  {
    type: 'trigger.startup',
    category: 'trigger',
    label: N_('Au démarrage'),
    description: N_('À l’ouverture de session dans HYPERCORE.'),
    icon: Rocket,
    fields: [],
    summary: (_p, _c, t) => t('À l’ouverture de session')
  },
  {
    type: 'trigger.networkDown',
    category: 'trigger',
    label: N_('Équipement injoignable'),
    description: N_('Quand un équipement surveillé ne répond plus.'),
    icon: WifiOff,
    fields: [{ key: 'deviceId', label: N_('Équipement'), kind: 'deviceAny' }],
    defaults: { deviceId: 'any' },
    summary: (p, c, t) => (p.deviceId && p.deviceId !== 'any' ? t('{name} ne répond plus', { name: c.deviceName(p.deviceId) ?? '?' }) : t('N’importe quel équipement tombe'))
  },
  {
    type: 'trigger.networkUp',
    category: 'trigger',
    label: N_('Équipement rétabli'),
    description: N_('Quand un équipement répond de nouveau.'),
    icon: Wifi,
    fields: [{ key: 'deviceId', label: N_('Équipement'), kind: 'deviceAny' }],
    defaults: { deviceId: 'any' },
    summary: (p, c, t) => (p.deviceId && p.deviceId !== 'any' ? t('{name} répond de nouveau', { name: c.deviceName(p.deviceId) ?? '?' }) : t('N’importe quel équipement revient'))
  },

  /* Conditions */
  {
    type: 'condition.vmState',
    category: 'condition',
    label: N_('État d’une VM'),
    description: N_('Continue par « oui » ou « non » selon l’état d’une machine.'),
    icon: Boxes,
    fields: [
      { key: 'vmKey', label: N_('Machine virtuelle'), kind: 'vm' },
      { key: 'state', label: N_('Est'), kind: 'select', options: VM_STATES }
    ],
    defaults: { state: 'running' },
    summary: (p, c, t) => t('{vm} est {state} ?', { vm: c.vmName(p.vmKey) ?? t('VM ?'), state: (opt(VM_STATES, p.state, t) ?? t('Démarrée')).toLowerCase() })
  },
  {
    type: 'condition.deviceUp',
    category: 'condition',
    label: N_('Équipement en ligne'),
    description: N_('Continue par « oui » si l’équipement répond.'),
    icon: Radar,
    fields: [{ key: 'deviceId', label: N_('Équipement'), kind: 'device' }],
    summary: (p, c, t) => t('{name} répond ?', { name: c.deviceName(p.deviceId) ?? t('Équipement ?') })
  },

  /* Actions */
  {
    type: 'action.vm',
    category: 'action',
    label: N_('Piloter une VM'),
    description: N_('Démarrer, arrêter, redémarrer une machine virtuelle.'),
    icon: Power,
    fields: [
      { key: 'vmKey', label: N_('Machine virtuelle'), kind: 'vm' },
      { key: 'action', label: N_('Action'), kind: 'select', options: VM_ACTIONS }
    ],
    defaults: { action: 'start' },
    summary: (p, c, t) => `${opt(VM_ACTIONS, p.action, t) ?? '?'} ${c.vmName(p.vmKey) ?? t('une VM')}`
  },
  {
    type: 'action.snapshot',
    category: 'action',
    label: N_('Instantané'),
    description: N_('Prendre un instantané d’une machine virtuelle.'),
    icon: Camera,
    fields: [
      { key: 'vmKey', label: N_('Machine virtuelle'), kind: 'vm' },
      { key: 'name', label: N_('Nom de l’instantané'), kind: 'text', placeholder: 'auto-{date}-{time}', hint: N_('{date} et {time} sont remplacés au moment de l’exécution.') }
    ],
    defaults: { name: N_('auto-{date}-{time}') },
    summary: (p, c, t) => `${c.vmName(p.vmKey) ?? t('VM ?')} · ${p.name || 'auto-{date}-{time}'}`
  },
  {
    type: 'action.ssh',
    category: 'action',
    label: N_('Commande SSH'),
    description: N_('Exécuter une commande sur un serveur.'),
    icon: Terminal,
    fields: [
      { key: 'serverId', label: N_('Serveur'), kind: 'server' },
      { key: 'command', label: N_('Commande'), kind: 'textarea', placeholder: N_('sudo apt update && sudo apt -y upgrade') },
      { key: 'failOnError', label: N_('Arrêter le scénario si la commande échoue'), kind: 'toggle' }
    ],
    summary: (p, c, t) => `${c.serverName(p.serverId) ?? t('Serveur ?')} : ${p.command ? p.command.split('\n')[0].slice(0, 40) : '…'}`
  },
  {
    type: 'action.notify',
    category: 'action',
    label: N_('Notification'),
    description: N_('Afficher une notification.'),
    icon: Bell,
    fields: [
      {
        key: 'level',
        label: N_('Type'),
        kind: 'select',
        options: [
          { value: 'info', label: N_('Information') },
          { value: 'success', label: N_('Succès') },
          { value: 'warning', label: N_('Avertissement') },
          { value: 'error', label: N_('Erreur') }
        ]
      },
      { key: 'title', label: N_('Titre'), kind: 'text', placeholder: N_('Nom du scénario par défaut') },
      { key: 'message', label: N_('Message'), kind: 'textarea', hint: N_('{date} et {time} sont remplacés au moment de l’exécution.') }
    ],
    defaults: { level: 'info' },
    summary: (p, _c, t) => p.title || p.message || t('Notification')
  },
  {
    type: 'action.delay',
    category: 'action',
    label: N_('Attendre'),
    description: N_('Faire une pause avant le bloc suivant.'),
    icon: Timer,
    fields: [{ key: 'seconds', label: N_('Durée (secondes)'), kind: 'number' }],
    defaults: { seconds: '30' },
    summary: (p) => `${p.seconds || '?'} s`
  },
  {
    type: 'action.music',
    category: 'action',
    label: N_('Musique'),
    description: N_('Lancer, mettre en pause ou appliquer une ambiance.'),
    icon: Music2,
    fields: [
      {
        key: 'mode',
        label: N_('Action'),
        kind: 'select',
        options: [
          { value: 'play', label: N_('Lecture') },
          { value: 'pause', label: N_('Pause') },
          { value: 'ambiance', label: N_('Appliquer une ambiance') }
        ]
      },
      { key: 'ambianceId', label: N_('Ambiance'), kind: 'ambiance', when: (p) => p.mode === 'ambiance' }
    ],
    defaults: { mode: 'play' },
    summary: (p, c, t) => (p.mode === 'pause' ? t('Pause') : p.mode === 'ambiance' ? t('Ambiance {name}', { name: c.ambianceName(p.ambianceId) ?? '?' }) : t('Lecture'))
  },
  {
    type: 'action.wol',
    category: 'action',
    label: N_('Wake-on-LAN'),
    description: N_('Réveiller une machine du réseau.'),
    icon: Zap,
    fields: [{ key: 'mac', label: N_('Adresse MAC'), kind: 'text', placeholder: '00:11:22:33:44:55' }],
    summary: (p, _c, t) => p.mac || t('MAC ?')
  },
  {
    type: 'action.workspace',
    category: 'action',
    label: N_('Espace de travail'),
    description: N_('Basculer vers un espace de travail.'),
    icon: LayoutGrid,
    fields: [{ key: 'workspaceId', label: N_('Espace de travail'), kind: 'workspace' }],
    summary: (p, c, t) => c.workspaceName(p.workspaceId) ?? t('Espace ?')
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
  /** `t` traduit les textes par défaut écrits dans les blocs (titre et message des notifications). */
  build: (uid: () => string, t: T) => Pick<Automation, 'nodes' | 'edges'>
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
    name: N_('Scénario vide'),
    description: N_('Un déclencheur manuel, à compléter.'),
    build: (uid) => ({ nodes: [n(uid(), 'trigger.manual', 80, 160)], edges: [] })
  },
  {
    id: 'lab-morning',
    name: N_('Démarrer mon lab le matin'),
    description: N_('En semaine à 8 h : démarre une VM puis vous prévient.'),
    build: (uid, t) => {
      const [a, b, c] = [uid(), uid(), uid()]
      return {
        nodes: [n(a, 'trigger.schedule', 60, 140), n(b, 'action.vm', 360, 140, { action: 'start' }), n(c, 'action.notify', 660, 140, { level: 'success', title: t('Lab prêt'), message: t('Votre machine a démarré à {time}.') })],
        edges: [
          { id: uid(), source: a, target: b },
          { id: uid(), source: b, target: c }
        ]
      }
    }
  },
  {
    id: 'nightly-snapshot',
    name: N_('Instantané chaque soir'),
    description: N_('À 22 h, si la VM tourne, prend un instantané daté.'),
    build: (uid, t) => {
      const [a, b, c, d] = [uid(), uid(), uid(), uid()]
      return {
        nodes: [
          n(a, 'trigger.schedule', 40, 160, { time: '22:00', days: '1,2,3,4,5,6,0' }),
          n(b, 'condition.vmState', 330, 160),
          n(c, 'action.snapshot', 640, 70),
          n(d, 'action.notify', 640, 270, { level: 'info', title: t('Instantané ignoré'), message: t('La VM était arrêtée.') })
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
    name: N_('Alerte réseau'),
    description: N_('Quand un équipement tombe : notification d’erreur.'),
    build: (uid, t) => {
      const [a, b] = [uid(), uid()]
      return {
        nodes: [n(a, 'trigger.networkDown', 80, 160), n(b, 'action.notify', 400, 160, { level: 'error', title: t('Panne réseau'), message: t('Un équipement ne répond plus ({time}).') })],
        edges: [{ id: uid(), source: a, target: b }]
      }
    }
  },
  {
    id: 'focus',
    name: N_('Mode concentration'),
    description: N_('Bascule d’espace de travail et lance une ambiance.'),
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
