import { create } from 'zustand'
import type { HostMetrics, VmAction, VmSummary } from '@shared/types'
import { api, type VmListResult } from '../lib/api'
import { tr } from '../lib/i18n'
import { useSession } from './session'

interface VmState {
  vms: VmSummary[]
  errors: VmListResult['errors']
  loaded: boolean
  loading: boolean
  pending: Record<string, VmAction | 'delete' | 'clone' | 'snapshot' | 'export'>
  history: Record<string, number[]>
  host: HostMetrics | null
  hostHistory: { cpu: number[]; ram: number[] }
  refresh(): Promise<void>
  refreshHost(): Promise<void>
  run(vm: VmSummary, action: VmAction): Promise<boolean>
  setPending(key: string, op: VmState['pending'][string] | null): void
}

const DANGEROUS: VmAction[] = ['stop', 'restart', 'shutdown']

export const useVms = create<VmState>((set, get) => ({
  vms: [],
  errors: [],
  loaded: false,
  loading: false,
  pending: {},
  history: {},
  host: null,
  hostHistory: { cpu: [], ram: [] },

  async refresh() {
    if (get().loading) return
    set({ loading: true })
    try {
      const res = await api.hv.list()
      const history = { ...get().history }
      for (const vm of res.vms) {
        if (vm.cpuUsage !== undefined) history[vm.key] = [...(history[vm.key] ?? []).slice(-29), vm.cpuUsage]
      }
      set({ vms: res.vms, errors: res.errors, loaded: true, history })
    } catch {
      set({ loaded: true })
    } finally {
      set({ loading: false })
    }
  },

  async refreshHost() {
    try {
      const m = await api.system.metrics()
      const h = get().hostHistory
      set({
        host: m,
        hostHistory: { cpu: [...h.cpu.slice(-39), m.cpu], ram: [...h.ram.slice(-39), (m.memUsedMB / m.memTotalMB) * 100] }
      })
    } catch {
      /* ignoré */
    }
  },

  setPending(key, op) {
    const p = { ...get().pending }
    if (op) p[key] = op
    else delete p[key]
    set({ pending: p })
  },

  async run(vm, action) {
    const s = useSession.getState()
    const labels: Record<VmAction, string> = {
      start: tr('Démarrer'),
      stop: tr('Arrêt forcé'),
      shutdown: tr('Arrêt propre'),
      restart: tr('Redémarrer'),
      pause: tr('Pause'),
      resume: tr('Reprendre'),
      save: tr('Enregistrer l’état')
    }
    if (DANGEROUS.includes(action)) {
      const ok = await s.confirm({
        title: `${labels[action]} · ${vm.name}`,
        message:
          action === 'stop'
            ? tr('L’arrêt forcé équivaut à couper l’alimentation : les données non enregistrées dans la machine seront perdues.')
            : tr('Les applications ouvertes dans la machine virtuelle seront fermées.'),
        danger: action === 'stop',
        confirmLabel: labels[action]
      })
      if (!ok) return false
    }
    get().setPending(vm.key, action)
    try {
      await api.hv.action(vm.key, action)
      s.toast('success', `${labels[action]} · ${vm.name}`)
      return true
    } catch (e) {
      s.notify('error', `${labels[action]} · ${vm.name}`, (e as Error).message, 'vm')
      return false
    } finally {
      get().setPending(vm.key, null)
      setTimeout(() => void get().refresh(), 600)
    }
  }
}))
