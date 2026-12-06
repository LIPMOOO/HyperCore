import { create } from 'zustand'
import type { NetDevice, NetDeviceStatus, NetLink } from '@shared/types'
import { api } from '../lib/api'
import { useSession } from './session'
import { tr } from '../lib/i18n'

interface NetworkState {
  devices: NetDevice[]
  links: NetLink[]
  status: Record<string, NetDeviceStatus>
  loaded: boolean
  load(): Promise<void>
  save(devices: NetDevice[], links: NetLink[]): void
  upsertDevice(d: NetDevice): void
  removeDevice(id: string): void
  addLink(l: NetLink): void
  removeLink(id: string): void
}

/** Petite infrastructure de démonstration pour découvrir la carte réseau. */
export function demoNetwork(): { devices: NetDevice[]; links: NetLink[] } {
  const d = (id: string, name: string, host: string, type: NetDevice['type'], x: number, y: number): NetDevice => ({
    id,
    name,
    host,
    type,
    check: 'ping',
    x,
    y,
    demo: true
  })
  const devices = [
    d('demo-wan', tr('Internet'), '1.1.1.1', 'cloud', 400, 0),
    d('demo-fw', 'Pare-feu', '192.168.1.1', 'firewall', 400, 170),
    d('demo-sw', 'Switch cœur', '192.168.1.2', 'switch', 400, 340),
    d('demo-ap', 'Borne Wi-Fi', '192.168.1.3', 'ap', 40, 520),
    d('demo-nas', 'NAS', '192.168.1.10', 'nas', 280, 520),
    d('demo-hv', tr('Hyperviseur'), '192.168.1.20', 'server', 520, 520),
    d('demo-prn', tr('Imprimante'), '192.168.1.50', 'printer', 760, 520),
    d('demo-pc', tr('Poste admin'), '192.168.1.100', 'pc', 40, 700),
    d('demo-dc', 'DC01 (VM)', '192.168.56.10', 'vm', 420, 700),
    d('demo-web', 'SRV-WEB (VM)', '192.168.56.20', 'vm', 620, 700)
  ]
  const l = (a: string, b: string, label?: string): NetLink => ({ id: `${a}-${b}`, source: a, target: b, label })
  const links = [
    l('demo-wan', 'demo-fw', 'WAN'),
    l('demo-fw', 'demo-sw', 'LAN'),
    l('demo-sw', 'demo-ap'),
    l('demo-sw', 'demo-nas', '1 Gb/s'),
    l('demo-sw', 'demo-hv', '10 Gb/s'),
    l('demo-sw', 'demo-prn'),
    l('demo-ap', 'demo-pc', 'Wi-Fi'),
    l('demo-hv', 'demo-dc'),
    l('demo-hv', 'demo-web')
  ]
  return { devices, links }
}

let unsub: (() => void) | null = null

export const useNetwork = create<NetworkState>((set, get) => ({
  devices: [],
  links: [],
  status: {},
  loaded: false,

  async load() {
    let net = await api.store.get<{ devices: NetDevice[]; links: NetLink[] } | null>('network', null)
    if (!net) {
      net = useSession.getState().settings.demoMode ? demoNetwork() : { devices: [], links: [] }
      await api.store.set('network', net)
    }
    const st = await api.net.status().catch(() => [])
    set({ devices: net.devices, links: net.links, loaded: true, status: Object.fromEntries(st.map((s) => [s.id, s])) })
    unsub?.()
    unsub = api.on.netStatus((list) => set({ status: Object.fromEntries(list.map((s) => [s.id, s])) }))
  },

  save(devices, links) {
    set({ devices, links })
    void api.store.set('network', { devices, links })
  },

  upsertDevice(d) {
    const list = get().devices.some((x) => x.id === d.id) ? get().devices.map((x) => (x.id === d.id ? d : x)) : [...get().devices, d]
    get().save(list, get().links)
  },

  removeDevice(id) {
    get().save(
      get().devices.filter((d) => d.id !== id),
      get().links.filter((l) => l.source !== id && l.target !== id)
    )
  },

  addLink(l) {
    if (get().links.some((x) => (x.source === l.source && x.target === l.target) || (x.source === l.target && x.target === l.source))) return
    get().save(get().devices, [...get().links, l])
  },

  removeLink(id) {
    get().save(
      get().devices,
      get().links.filter((l) => l.id !== id)
    )
  }
}))
