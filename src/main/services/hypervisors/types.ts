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
  VmSummary
} from '@shared/types'

/**
 * Contrat implémenté par chaque module d'hyperviseur (VirtualBox, VMware, Proxmox, démo).
 * Les identifiants `id` sont propres au fournisseur ; la clé globale est construite par le gestionnaire.
 */
export interface HypervisorProvider {
  readonly provider: VmSummary['provider']
  readonly sourceId: string
  readonly label: string
  status(): Promise<ProviderStatus>
  list(): Promise<VmSummary[]>
  details(id: string): Promise<VmDetails>
  action(id: string, action: VmAction): Promise<void>
  create(spec: VmCreateSpec): Promise<string>
  remove(id: string): Promise<void>
  clone(id: string, name: string): Promise<void>
  configure(id: string, patch: VmConfigPatch): Promise<void>
  importVm(path: string, name?: string): Promise<void>
  exportVm(id: string, path: string): Promise<string>
  snapshots(id: string): Promise<Snapshot[]>
  snapshot(id: string, op: 'take' | 'restore' | 'delete', name: string): Promise<void>
  osTypes(): Promise<OsTypeOption[]>
  disks(): Promise<VirtualDisk[]>
  disk(op: DiskOperation): Promise<void>
}

export const vmKey = (provider: string, sourceId: string, id: string): string => `${provider}|${sourceId}|${id}`

export function parseVmKey(key: string): { provider: string; sourceId: string; id: string } {
  const [provider, sourceId, ...rest] = key.split('|')
  return { provider, sourceId, id: rest.join('|') }
}

export function osFamily(os: string | undefined): 'windows' | 'linux' | 'other' {
  if (!os) return 'other'
  const s = os.toLowerCase()
  if (/win|w2k|microsoft/.test(s)) return 'windows'
  if (/linux|ubuntu|debian|fedora|centos|rhel|red ?hat|suse|arch|alpine|l2[46]|mint|kali|rocky|alma/.test(s)) return 'linux'
  return 'other'
}
