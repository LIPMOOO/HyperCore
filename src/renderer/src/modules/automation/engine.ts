import { create } from 'zustand'
import { interpolate, isTrigger, nextNodes, scheduleMatches } from '@shared/automation'
import type { AutoNode, Automation, AutomationLogEntry, NotificationLevel, VmAction } from '@shared/types'
import { api } from '../../lib/api'
import { useSession } from '../../stores/session'
import { useVms } from '../../stores/vms'
import { useNetwork } from '../../stores/network'
import { usePlayer } from '../../stores/player'
import { tr } from '../../lib/i18n'

interface AutomationStore {
  list: Automation[]
  logs: AutomationLogEntry[]
  running: Record<string, boolean>
  /** Bloc en cours d'exécution, par scénario (mis en évidence dans l'éditeur). */
  active: Record<string, string | null>
  loaded: boolean
  load(): Promise<void>
  save(list: Automation[]): void
  log(automationId: string, level: 'info' | 'error', message: string): void
}

export const useAutomations = create<AutomationStore>((set, get) => ({
  list: [],
  logs: [],
  running: {},
  active: {},
  loaded: false,
  async load() {
    set({ list: await api.store.get<Automation[]>('automations', []), loaded: true })
  },
  save(list) {
    set({ list })
    void api.store.set('automations', list)
  },
  log(automationId, level, message) {
    set({ logs: [{ at: Date.now(), automationId, level, message }, ...get().logs].slice(0, 300) })
  }
}))

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))

async function execNode(a: Automation, node: AutoNode): Promise<'true' | 'false' | undefined> {
  const p = node.params
  const L = (m: string): void => useAutomations.getState().log(a.id, 'info', m)
  switch (node.type) {
    case 'action.vm': {
      await api.hv.action(p.vmKey, p.action as VmAction)
      L(tr('Machine {vm} : {action}', { vm: p.vmName ?? p.vmKey, action: p.action }))
      void useVms.getState().refresh()
      return
    }
    case 'action.snapshot': {
      const name = interpolate(p.name || 'auto-{date}-{time}')
      await api.hv.snapshot(p.vmKey, 'take', name)
      L(tr('Instantané « {name} » créé', { name }))
      return
    }
    case 'action.ssh': {
      const r = await api.ssh.exec(p.serverId, p.command)
      L(tr('SSH (code {code}) : {output}', { code: r.code ?? '?', output: (r.stdout || r.stderr).trim().slice(0, 300) }))
      if (r.code !== 0 && p.failOnError === 'true') throw new Error(tr('La commande a échoué (code {code})', { code: r.code ?? '?' }))
      return
    }
    case 'action.notify':
      useSession.getState().notify((p.level as NotificationLevel) || 'info', interpolate(p.title || a.name), interpolate(p.message || ''), 'automation')
      return
    case 'action.delay':
      await sleep(Math.min(3600, Number(p.seconds) || 1) * 1000)
      return
    case 'action.music': {
      const pl = usePlayer.getState()
      if (p.mode === 'pause') {
        if (pl.playing) pl.toggle()
      } else if (p.mode === 'ambiance') {
        const amb = pl.ambiances.find((x) => x.id === p.ambianceId)
        if (amb) pl.applyAmbiance(amb)
      } else if (!pl.playing) pl.toggle()
      return
    }
    case 'action.wol':
      L(await api.net.tool('wol', p.mac))
      return
    case 'action.workspace':
      useSession.getState().setActiveWorkspace(p.workspaceId)
      return
    case 'condition.vmState': {
      await useVms.getState().refresh()
      const vm = useVms.getState().vms.find((v) => v.key === p.vmKey)
      return vm?.state === (p.state || 'running') ? 'true' : 'false'
    }
    case 'condition.deviceUp':
      return useNetwork.getState().status[p.deviceId]?.state === 'up' ? 'true' : 'false'
    default:
      return
  }
}

/** Exécute un scénario à partir d'un déclencheur (parcours du graphe). */
export async function runAutomation(a: Automation, triggerId?: string): Promise<boolean> {
  const st = useAutomations.getState()
  if (st.running[a.id]) return false
  useAutomations.setState({ running: { ...st.running, [a.id]: true } })
  st.log(a.id, 'info', tr('▶ Exécution de « {name} »', { name: a.name }))
  let ok = true
  try {
    const starts = triggerId ? a.nodes.filter((n) => n.id === triggerId) : a.nodes.filter((n) => isTrigger(n.type))
    const walk = async (node: AutoNode, depth: number): Promise<void> => {
      if (depth > 50) throw new Error(tr('Profondeur maximale atteinte'))
      useAutomations.setState((s) => ({ active: { ...s.active, [a.id]: node.id } }))
      const branch = isTrigger(node.type) ? undefined : await execNode(a, node)
      if (branch) st.log(a.id, 'info', branch === 'true' ? tr('Condition : oui') : tr('Condition : non'))
      for (const n of nextNodes(a, node.id, branch)) await walk(n, depth + 1)
    }
    for (const s of starts) await walk(s, 0)
    st.log(a.id, 'info', tr('✔ « {name} » terminé', { name: a.name }))
  } catch (e) {
    ok = false
    st.log(a.id, 'error', `✖ ${(e as Error).message}`)
    useSession.getState().notify('error', tr('Automatisation « {name} »', { name: a.name }), (e as Error).message, 'automation')
  } finally {
    const list = useAutomations.getState().list.map((x) => (x.id === a.id ? { ...x, lastRunAt: Date.now(), lastResult: ok ? ('ok' as const) : ('error' as const) } : x))
    useAutomations.getState().save(list)
    useAutomations.setState((s) => ({ running: { ...s.running, [a.id]: false }, active: { ...s.active, [a.id]: null } }))
  }
  return ok
}

let timer: ReturnType<typeof setInterval> | null = null
let unsubNet: (() => void) | null = null
const lastInterval = new Map<string, number>()

export async function startAutomations(): Promise<void> {
  stopAutomations()
  await useAutomations.getState().load()
  const enabled = (): Automation[] => useAutomations.getState().list.filter((a) => a.enabled)

  for (const a of enabled()) for (const n of a.nodes) if (n.type === 'trigger.startup') void runAutomation(a, n.id)

  timer = setInterval(() => {
    const now = new Date()
    for (const a of enabled()) {
      for (const n of a.nodes) {
        if (n.type === 'trigger.interval') {
          const every = Math.max(1, Number(n.params.minutes) || 15) * 60_000
          const key = `${a.id}:${n.id}`
          const last = lastInterval.get(key) ?? Date.now()
          if (!lastInterval.has(key)) lastInterval.set(key, last)
          else if (Date.now() - last >= every) {
            lastInterval.set(key, Date.now())
            void runAutomation(a, n.id)
          }
        }
        // La clé par minute évite un double déclenchement ; pas de fenêtre de secondes, qu'un minuteur ralenti pourrait manquer.
        if (n.type === 'trigger.schedule' && scheduleMatches(n.params, now)) {
          const key = `${a.id}:${n.id}:${now.getHours()}:${now.getMinutes()}`
          if (!lastInterval.has(key)) {
            lastInterval.set(key, Date.now())
            void runAutomation(a, n.id)
          }
        }
      }
    }
  }, 15_000)

  unsubNet = useNetwork.subscribe((state, prev) => {
    for (const [id, s] of Object.entries(state.status)) {
      const before = prev.status[id]?.state
      if (!before || before === s.state) continue
      for (const a of enabled()) {
        for (const n of a.nodes) {
          const match = n.params.deviceId === id || !n.params.deviceId || n.params.deviceId === 'any'
          if (match && ((n.type === 'trigger.networkDown' && s.state === 'down') || (n.type === 'trigger.networkUp' && s.state === 'up'))) {
            void runAutomation(a, n.id)
          }
        }
      }
    }
  })
}

export function stopAutomations(): void {
  if (timer) clearInterval(timer)
  timer = null
  unsubNet?.()
  unsubNet = null
  lastInterval.clear()
}
