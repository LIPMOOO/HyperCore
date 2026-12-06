import type {
  DiskOperation,
  HypervisorId,
  OsTypeOption,
  ProviderStatus,
  ProxmoxOptions,
  Settings,
  Snapshot,
  VirtualDisk,
  VmAction,
  VmConfigPatch,
  VmCreateSpec,
  VmDetails,
  VmSummary
} from '@shared/types'
import { AppError, type ProfileService } from '../profiles'
import { DemoProvider } from './demo'
import { ProxmoxProvider } from './proxmox'
import { parseVmKey, vmKey, type HypervisorProvider } from './types'
import { VirtualBoxProvider } from './virtualbox'
import { VmwareProvider } from './vmware'
import { trMain } from '@shared/i18n'

export interface VmListResult {
  vms: VmSummary[]
  errors: { provider: HypervisorId; sourceId: string; label: string; error: string }[]
}

/** Point d'entrée unique vers tous les modules d'hyperviseurs. */
export class HypervisorManager {
  private providers: HypervisorProvider[] = []
  private demo = new DemoProvider()
  /** Verrou par VM pour éviter les opérations concurrentes sur une même machine. */
  private busy = new Set<string>()

  constructor(private profiles: ProfileService) {}

  configure(settings: Settings): void {
    const hv = settings.hypervisors
    const list: HypervisorProvider[] = []
    if (hv.virtualbox.enabled) list.push(new VirtualBoxProvider(hv.virtualbox.path, hv.virtualbox.startMode))
    if (hv.vmware.enabled) {
      list.push(
        new VmwareProvider(hv.vmware, {
          list: () => this.profiles.get<string[]>('vmwareRegistry', []),
          add: async (p) => {
            const cur = await this.profiles.get<string[]>('vmwareRegistry', [])
            if (!cur.includes(p)) await this.profiles.set('vmwareRegistry', [...cur, p])
          },
          remove: async (p) => {
            const cur = await this.profiles.get<string[]>('vmwareRegistry', [])
            await this.profiles.set(
              'vmwareRegistry',
              cur.filter((x) => x !== p)
            )
          }
        })
      )
    }
    for (const host of hv.proxmox) {
      list.push(new ProxmoxProvider(host, () => this.profiles.getSecret(`proxmox:${host.id}`)))
    }
    if (settings.demoMode) list.push(this.demo)
    this.providers = list
  }

  private byKey(key: string): { p: HypervisorProvider; id: string } {
    const { provider, sourceId, id } = parseVmKey(key)
    return { p: this.source(provider, sourceId), id }
  }

  private source(provider: string, sourceId: string): HypervisorProvider {
    const p = this.providers.find((x) => x.provider === provider && x.sourceId === sourceId)
    if (!p) throw new AppError('NO_PROVIDER', `Hyperviseur non disponible : ${provider}`)
    return p
  }

  private async guarded<T>(key: string, fn: () => Promise<T>): Promise<T> {
    if (this.busy.has(key)) throw new AppError('BUSY', trMain('Une opération est déjà en cours sur cette machine'))
    this.busy.add(key)
    try {
      return await fn()
    } finally {
      this.busy.delete(key)
    }
  }

  async statuses(): Promise<ProviderStatus[]> {
    return Promise.all(this.providers.map((p) => p.status()))
  }

  async list(): Promise<VmListResult> {
    const res: VmListResult = { vms: [], errors: [] }
    await Promise.all(
      this.providers.map(async (p) => {
        try {
          res.vms.push(...(await p.list()))
        } catch (e) {
          const err = e as AppError
          // Un hyperviseur non installé n'est pas une erreur à afficher en continu.
          if (err.code !== 'NOT_INSTALLED') res.errors.push({ provider: p.provider, sourceId: p.sourceId, label: p.label, error: err.message })
        }
      })
    )
    res.vms.sort((a, b) => a.name.localeCompare(b.name))
    return res
  }

  isBusy(key: string): boolean {
    return this.busy.has(key)
  }

  details(key: string): Promise<VmDetails> {
    const { p, id } = this.byKey(key)
    return p.details(id)
  }

  action(key: string, action: VmAction): Promise<void> {
    const { p, id } = this.byKey(key)
    return this.guarded(key, () => p.action(id, action))
  }

  async create(spec: VmCreateSpec): Promise<string> {
    if (!/^[\w .()\-–]{1,64}$/u.test(spec.name)) throw new AppError('INVALID', trMain('Nom de machine invalide'))
    const p = this.source(spec.provider, spec.sourceId)
    const id = await p.create(spec)
    return vmKey(p.provider, p.sourceId, id)
  }

  remove(key: string): Promise<void> {
    const { p, id } = this.byKey(key)
    return this.guarded(key, () => p.remove(id))
  }

  clone(key: string, name: string): Promise<void> {
    const { p, id } = this.byKey(key)
    return this.guarded(key, () => p.clone(id, name))
  }

  configureVm(key: string, patch: VmConfigPatch): Promise<void> {
    const { p, id } = this.byKey(key)
    return this.guarded(key, () => p.configure(id, patch))
  }

  importVm(provider: HypervisorId, sourceId: string, path: string, name?: string): Promise<void> {
    return this.source(provider, sourceId).importVm(path, name)
  }

  exportVm(key: string, path: string): Promise<string> {
    const { p, id } = this.byKey(key)
    return this.guarded(key, () => p.exportVm(id, path))
  }

  snapshots(key: string): Promise<Snapshot[]> {
    const { p, id } = this.byKey(key)
    return p.snapshots(id)
  }

  snapshot(key: string, op: 'take' | 'restore' | 'delete', name: string): Promise<void> {
    const { p, id } = this.byKey(key)
    return this.guarded(key, () => p.snapshot(id, op, name))
  }

  osTypes(provider: HypervisorId, sourceId: string): Promise<OsTypeOption[]> {
    return this.source(provider, sourceId).osTypes()
  }

  proxmoxOptions(sourceId: string): Promise<ProxmoxOptions> {
    const p = this.source('proxmox', sourceId)
    return (p as ProxmoxProvider).options()
  }

  async disks(): Promise<{ disks: VirtualDisk[]; errors: VmListResult['errors'] }> {
    const disks: VirtualDisk[] = []
    const errors: VmListResult['errors'] = []
    await Promise.all(
      this.providers.map(async (p) => {
        try {
          disks.push(...(await p.disks()))
        } catch (e) {
          const err = e as AppError
          if (err.code !== 'NOT_INSTALLED') errors.push({ provider: p.provider, sourceId: p.sourceId, label: p.label, error: err.message })
        }
      })
    )
    return { disks, errors }
  }

  disk(op: DiskOperation): Promise<void> {
    const ref = op.op === 'create' ? op : op.disk
    return this.source(ref.provider, ref.sourceId).disk(op)
  }

  sources(): { provider: HypervisorId; sourceId: string; label: string }[] {
    return this.providers.map((p) => ({ provider: p.provider, sourceId: p.sourceId, label: p.label }))
  }
}
