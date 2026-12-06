import type {
  DiskOperation,
  OsTypeOption,
  ProviderStatus,
  Snapshot,
  VirtualDisk,
  VmAction,
  VmConfigPatch,
  VmCreateSpec,
  VmDetails,
  VmState,
  VmSummary
} from '@shared/types'
import { AppError } from '../profiles'
import { osFamily, vmKey, type HypervisorProvider } from './types'
import { trMain } from '@shared/i18n'

interface DemoVm {
  id: string
  name: string
  os: string
  state: VmState
  cpuCount: number
  memoryMB: number
  diskGB: number
  ip: string
  mac: string
  notes: string
  snapshots: Snapshot[]
  load: number
}

const OS: OsTypeOption[] = [
  { id: 'Windows 11', label: 'Windows 11', family: 'windows' },
  { id: 'Windows 10', label: 'Windows 10', family: 'windows' },
  { id: 'Windows Server 2022', label: 'Windows Server 2022', family: 'windows' },
  { id: 'Ubuntu 24.04', label: 'Ubuntu 24.04 LTS', family: 'linux' },
  { id: 'Debian 12', label: 'Debian 12', family: 'linux' },
  { id: 'Rocky Linux 9', label: 'Rocky Linux 9', family: 'linux' }
]

let seq = 0
const mac = (): string =>
  '08:00:27:' +
  Array.from({ length: 3 }, () =>
    Math.floor(Math.random() * 256)
      .toString(16)
      .padStart(2, '0')
  ).join(':')

/** Hyperviseur simulé : permet d'explorer HYPERCORE Studio sans hyperviseur installé. */
export class DemoProvider implements HypervisorProvider {
  readonly provider = 'demo' as const
  readonly sourceId = 'demo'
  get label(): string {
    return trMain('Démo')
  }
  private vms: DemoVm[] = []
  private extraDisks: VirtualDisk[] = []

  constructor() {
    const mk = (name: string, os: string, state: VmState, cpu: number, mem: number, disk: number, ip: string): DemoVm => ({
      id: `demo-${++seq}`,
      name,
      os,
      state,
      cpuCount: cpu,
      memoryMB: mem,
      diskGB: disk,
      ip,
      mac: mac(),
      notes: '',
      snapshots: [{ name: 'Installation propre', current: true }],
      load: Math.random() * 30
    })
    this.vms = [
      mk('DC01 – Contrôleur de domaine', 'Windows Server 2022', 'running', 2, 4096, 60, '192.168.56.10'),
      mk('SRV-WEB – Ubuntu', 'Ubuntu 24.04', 'running', 2, 2048, 32, '192.168.56.20'),
      mk('Poste Win11', 'Windows 11', 'stopped', 4, 8192, 80, '192.168.56.101'),
      mk('Docker Host', 'Debian 12', 'paused', 2, 4096, 40, '192.168.56.30'),
      mk('Pare-feu pfSense', 'Autre (FreeBSD)', 'stopped', 1, 1024, 16, '192.168.56.1')
    ]
  }

  private find(id: string): DemoVm {
    const vm = this.vms.find((v) => v.id === id)
    if (!vm) throw new AppError('NOT_FOUND', trMain('Machine introuvable'))
    return vm
  }

  private sum(vm: DemoVm): VmSummary {
    if (vm.state === 'running') vm.load = Math.max(2, Math.min(97, vm.load + (Math.random() - 0.5) * 18))
    return {
      key: vmKey('demo', 'demo', vm.id),
      provider: 'demo',
      sourceId: 'demo',
      id: vm.id,
      name: vm.name,
      state: vm.state,
      os: vm.os,
      osFamily: osFamily(vm.os),
      cpuCount: vm.cpuCount,
      memoryMB: vm.memoryMB,
      cpuUsage: vm.state === 'running' ? Math.round(vm.load * 10) / 10 : undefined,
      memoryUsedMB: vm.state === 'running' ? Math.round(vm.memoryMB * (0.35 + vm.load / 250)) : undefined,
      kind: 'vm'
    }
  }

  async status(): Promise<ProviderStatus> {
    return { provider: 'demo', sourceId: 'demo', label: this.label, available: true, version: trMain('Simulation') }
  }

  async list(): Promise<VmSummary[]> {
    return this.vms.map((v) => this.sum(v))
  }

  async details(id: string): Promise<VmDetails> {
    const vm = this.find(id)
    const on = vm.state === 'running'
    return {
      ...this.sum(vm),
      disks: [{ name: trMain('Disque système'), path: `C:\\VMs\\${vm.name}\\disk0.vdi`, sizeGB: vm.diskGB, usedGB: Math.round(vm.diskGB * 0.42) }],
      nics: [{ name: trMain('Carte 1'), type: trMain('Privé hôte'), mac: vm.mac, ip: on ? vm.ip : undefined }],
      ips: on ? [vm.ip] : [],
      storageTotalGB: vm.diskGB,
      uptimeSec: on ? 3600 * 5 + 1234 : undefined,
      notes: vm.notes,
      hardware: { Firmware: 'EFI', Chipset: 'ICH9', 'Carte graphique': 'VMSVGA', 'Mémoire vidéo': trMain('{n} Mo', { n: 128 }), TPM: vm.os.includes('11') ? '2.0' : trMain('aucun') },
      extra: { Fournisseur: 'Simulation HYPERCORE', Instantanés: String(vm.snapshots.length) }
    }
  }

  async action(id: string, action: VmAction): Promise<void> {
    const vm = this.find(id)
    await new Promise((r) => setTimeout(r, 400))
    const next: Record<VmAction, VmState> = {
      start: 'running',
      stop: 'stopped',
      shutdown: 'stopped',
      restart: 'running',
      pause: 'paused',
      resume: 'running',
      save: 'saved'
    }
    if ((action === 'pause' || action === 'save') && vm.state !== 'running') throw new AppError('INVALID_STATE', trMain('La machine doit être démarrée'))
    vm.state = next[action]
  }

  async create(spec: VmCreateSpec): Promise<string> {
    const vm: DemoVm = {
      id: `demo-${++seq}`,
      name: spec.name,
      os: spec.osType,
      state: 'stopped',
      cpuCount: spec.cpuCount,
      memoryMB: spec.memoryMB,
      diskGB: spec.diskGB,
      ip: `192.168.56.${100 + seq}`,
      mac: mac(),
      notes: '',
      snapshots: [],
      load: 10
    }
    this.vms.push(vm)
    return vm.id
  }

  async remove(id: string): Promise<void> {
    this.find(id)
    this.vms = this.vms.filter((v) => v.id !== id)
  }

  async clone(id: string, name: string): Promise<void> {
    const src = this.find(id)
    this.vms.push({ ...src, id: `demo-${++seq}`, name, state: 'stopped', mac: mac(), snapshots: [] })
  }

  async configure(id: string, patch: VmConfigPatch): Promise<void> {
    const vm = this.find(id)
    if (vm.state === 'running' && (patch.cpuCount || patch.memoryMB)) throw new AppError('INVALID_STATE', trMain('Arrêtez la machine avant de modifier son matériel'))
    Object.assign(vm, {
      ...(patch.name ? { name: patch.name } : {}),
      ...(patch.cpuCount ? { cpuCount: patch.cpuCount } : {}),
      ...(patch.memoryMB ? { memoryMB: patch.memoryMB } : {}),
      ...(patch.notes !== undefined ? { notes: patch.notes } : {})
    })
  }

  async importVm(path: string, name?: string): Promise<void> {
    await this.create({
      provider: 'demo',
      sourceId: 'demo',
      name: name || path.split(/[\\/]/).pop()!.replace(/\.\w+$/, ''),
      osType: 'Ubuntu 24.04',
      cpuCount: 2,
      memoryMB: 2048,
      diskGB: 20
    })
  }

  async exportVm(id: string, path: string): Promise<string> {
    this.find(id)
    return /\.ova$/i.test(path) ? path : `${path}.ova`
  }

  async snapshots(id: string): Promise<Snapshot[]> {
    return this.find(id).snapshots
  }

  async snapshot(id: string, op: 'take' | 'restore' | 'delete', name: string): Promise<void> {
    const vm = this.find(id)
    if (op === 'take') {
      vm.snapshots.forEach((s) => (s.current = false))
      vm.snapshots.push({ name, current: true })
    } else if (op === 'restore') {
      vm.snapshots.forEach((s) => (s.current = s.name === name))
      vm.state = 'stopped'
    } else vm.snapshots = vm.snapshots.filter((s) => s.name !== name)
  }

  async osTypes(): Promise<OsTypeOption[]> {
    return OS
  }

  async disks(): Promise<VirtualDisk[]> {
    return [
      ...this.vms.map((vm) => ({
        id: `disk-${vm.id}`,
        provider: 'demo' as const,
        sourceId: 'demo',
        path: `C:\\VMs\\${vm.name}\\disk0.vdi`,
        format: 'VDI',
        capacityGB: vm.diskGB,
        sizeOnDiskGB: Math.round(vm.diskGB * 0.42),
        attachedTo: [vm.name]
      })),
      ...this.extraDisks
    ]
  }

  async disk(op: DiskOperation): Promise<void> {
    if (op.op === 'create') {
      this.extraDisks.push({
        id: `disk-x${++seq}`,
        provider: 'demo',
        sourceId: 'demo',
        path: op.path,
        format: 'VDI',
        capacityGB: op.sizeGB,
        sizeOnDiskGB: 0.01,
        attachedTo: []
      })
      return
    }
    if (op.op === 'delete') {
      if (op.disk.attachedTo?.length) throw new AppError('IN_USE', trMain('Le disque est attaché à une machine virtuelle'))
      this.extraDisks = this.extraDisks.filter((d) => d.id !== op.disk.id)
      return
    }
    if (op.op === 'resize') {
      const vm = this.vms.find((v) => `disk-${v.id}` === op.disk.id)
      if (vm) vm.diskGB = op.sizeGB
      const x = this.extraDisks.find((d) => d.id === op.disk.id)
      if (x) x.capacityGB = op.sizeGB
      return
    }
    if (op.op === 'clone') {
      this.extraDisks.push({ ...op.disk, id: `disk-x${++seq}`, path: op.target, attachedTo: [] })
    }
  }
}
