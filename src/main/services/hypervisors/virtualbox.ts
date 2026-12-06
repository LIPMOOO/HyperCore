import { join } from 'node:path'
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
  VmNic,
  VmState,
  VmSummary
} from '@shared/types'
import { run, runOk } from '../exec'
import { exists } from '../fsutil'
import { AppError } from '../profiles'
import { osFamily, vmKey, type HypervisorProvider } from './types'
import { N_, trMain } from '@shared/i18n'

/* ---------------- Analyse des sorties VBoxManage (exportées pour les tests) ---------------- */

/** Analyse le format `--machinereadable` : lignes clé=valeur, valeurs éventuellement entre guillemets. */
export function parseMachineReadable(out: string): Record<string, string> {
  const res: Record<string, string> = {}
  for (const line of out.split(/\r?\n/)) {
    const m = /^("?)(.+?)\1=(.*)$/.exec(line)
    if (!m) continue
    let v = m[3]
    if (v.startsWith('"') && v.endsWith('"') && v.length >= 2) v = v.slice(1, -1)
    res[m[2]] = v.replace(/\\\\/g, '\\').replace(/\\"/g, '"')
  }
  return res
}

/** `VBoxManage list vms` → [{ name, uuid }] */
export function parseVmList(out: string): { name: string; uuid: string }[] {
  const res: { name: string; uuid: string }[] = []
  for (const line of out.split(/\r?\n/)) {
    const m = /^"(.*)" \{([0-9a-f-]+)\}$/i.exec(line.trim())
    if (m) res.push({ name: m[1], uuid: m[2] })
  }
  return res
}

/** Blocs « Clé: valeur » séparés par des lignes vides (list hdds, list ostypes…). */
export function parseBlocks(out: string): Record<string, string>[] {
  const blocks: Record<string, string>[] = []
  let cur: Record<string, string> = {}
  for (const line of out.split(/\r?\n/)) {
    if (!line.trim()) {
      if (Object.keys(cur).length) blocks.push(cur)
      cur = {}
      continue
    }
    const m = /^([^:]+):\s*(.*)$/.exec(line)
    if (m) cur[m[1].trim()] = m[2].trim()
  }
  if (Object.keys(cur).length) blocks.push(cur)
  return blocks
}

export function mapVboxState(s: string | undefined): VmState {
  switch (s) {
    case 'running':
      return 'running'
    case 'paused':
      return 'paused'
    case 'saved':
      return 'saved'
    case 'poweroff':
    case 'aborted':
      return 'stopped'
    case 'starting':
    case 'restoring':
      return 'starting'
    case 'stopping':
    case 'saving':
      return 'stopping'
    case 'gurumeditation':
      return 'error'
    default:
      return 'unknown'
  }
}

/** Analyse `metrics query` : « Objet  Métrique  Valeur ». */
export function parseMetrics(out: string): Record<string, number> {
  const res: Record<string, number> = {}
  for (const line of out.split(/\r?\n/)) {
    const m = /^\S.*?\s+(CPU\/Load\/User|CPU\/Load\/Kernel|RAM\/Usage\/Used|Guest\/RAM\/Usage\/Total|Guest\/RAM\/Usage\/Free)\s+([\d.]+)\s*(%|kB)?/.exec(line)
    if (m) res[m[1]] = parseFloat(m[2])
  }
  return res
}

const NIC_TYPES: Record<string, string> = {
  nat: 'NAT',
  bridged: N_('Pont'),
  intnet: N_('Réseau interne'),
  hostonly: N_('Privé hôte'),
  natnetwork: N_('Réseau NAT'),
  generic: N_('Générique')
}

export class VirtualBoxProvider implements HypervisorProvider {
  readonly provider = 'virtualbox' as const
  readonly sourceId = 'local'
  readonly label = 'VirtualBox'
  private bin = ''
  private metricsReady = false

  constructor(
    private customPath?: string,
    private startMode: 'gui' | 'headless' = 'gui'
  ) {}

  private async resolveBin(): Promise<string> {
    if (this.bin) return this.bin
    const candidates: string[] = []
    if (this.customPath) candidates.push(this.customPath)
    if (process.platform === 'win32') {
      if (process.env.VBOX_MSI_INSTALL_PATH) candidates.push(join(process.env.VBOX_MSI_INSTALL_PATH, 'VBoxManage.exe'))
      candidates.push('C:\\Program Files\\Oracle\\VirtualBox\\VBoxManage.exe')
    } else {
      candidates.push('/usr/bin/VBoxManage', '/usr/local/bin/VBoxManage', '/Applications/VirtualBox.app/Contents/MacOS/VBoxManage')
    }
    for (const c of candidates) if (await exists(c)) return (this.bin = c)
    return (this.bin = process.platform === 'win32' ? 'VBoxManage.exe' : 'VBoxManage')
  }

  private async vbox(args: string[], timeoutMs = 60_000): Promise<string> {
    return runOk(await this.resolveBin(), args, { timeoutMs })
  }

  async status(): Promise<ProviderStatus> {
    try {
      const v = (await this.vbox(['--version'], 10_000)).trim()
      return { provider: 'virtualbox', sourceId: 'local', label: this.label, available: true, version: v }
    } catch (e) {
      return { provider: 'virtualbox', sourceId: 'local', label: this.label, available: false, error: (e as Error).message }
    }
  }

  private async info(id: string): Promise<Record<string, string>> {
    return parseMachineReadable(await this.vbox(['showvminfo', id, '--machinereadable']))
  }

  private summaryFrom(id: string, info: Record<string, string>): VmSummary {
    return {
      key: vmKey('virtualbox', 'local', id),
      provider: 'virtualbox',
      sourceId: 'local',
      id,
      name: info.name ?? id,
      state: mapVboxState(info.VMState),
      os: info.ostype,
      osFamily: osFamily(info.ostype),
      cpuCount: info.cpus ? Number(info.cpus) : undefined,
      memoryMB: info.memory ? Number(info.memory) : undefined,
      kind: 'vm'
    }
  }

  private async ensureMetrics(): Promise<void> {
    if (this.metricsReady) return
    this.metricsReady = true
    await this.vbox(['metrics', 'setup', '--period', '2', '--samples', '1']).catch(() => undefined)
  }

  private async metrics(id: string): Promise<Record<string, number>> {
    await this.ensureMetrics()
    try {
      return parseMetrics(
        await this.vbox(['metrics', 'query', id, 'CPU/Load/User,CPU/Load/Kernel,RAM/Usage/Used,Guest/RAM/Usage/Total,Guest/RAM/Usage/Free'], 10_000)
      )
    } catch {
      return {}
    }
  }

  async list(): Promise<VmSummary[]> {
    const vms = parseVmList(await this.vbox(['list', 'vms']))
    const res = await Promise.all(
      vms.map(async ({ uuid, name }) => {
        try {
          const info = await this.info(uuid)
          const s = this.summaryFrom(uuid, info)
          if (s.state === 'running') {
            const m = await this.metrics(uuid)
            if (m['CPU/Load/User'] !== undefined) s.cpuUsage = (m['CPU/Load/User'] ?? 0) + (m['CPU/Load/Kernel'] ?? 0)
            if (m['Guest/RAM/Usage/Total'] && m['Guest/RAM/Usage/Free'] !== undefined) {
              s.memoryUsedMB = Math.round((m['Guest/RAM/Usage/Total'] - m['Guest/RAM/Usage/Free']) / 1024)
            }
          }
          return s
        } catch {
          return { key: vmKey('virtualbox', 'local', uuid), provider: 'virtualbox', sourceId: 'local', id: uuid, name, state: 'unknown' } as VmSummary
        }
      })
    )
    return res
  }

  private async guestIps(id: string): Promise<string[]> {
    const ips: string[] = []
    for (let i = 0; i < 4; i++) {
      const r = await run(await this.resolveBin(), ['guestproperty', 'get', id, `/VirtualBox/GuestInfo/Net/${i}/V4/IP`], { timeoutMs: 5000 }).catch(() => null)
      const m = r && /Value:\s*(\S+)/.exec(r.stdout)
      if (m) ips.push(m[1])
    }
    return ips
  }

  async details(id: string): Promise<VmDetails> {
    const info = await this.info(id)
    const base = this.summaryFrom(id, info)
    const running = base.state === 'running'
    const [m, ips] = running ? await Promise.all([this.metrics(id), this.guestIps(id)]) : [{} as Record<string, number>, [] as string[]]
    if (m['CPU/Load/User'] !== undefined) base.cpuUsage = (m['CPU/Load/User'] ?? 0) + (m['CPU/Load/Kernel'] ?? 0)
    if (m['Guest/RAM/Usage/Total'] && m['Guest/RAM/Usage/Free'] !== undefined) {
      base.memoryUsedMB = Math.round((m['Guest/RAM/Usage/Total'] - m['Guest/RAM/Usage/Free']) / 1024)
    }
    const nics: VmNic[] = []
    for (let i = 1; i <= 8; i++) {
      const t = info[`nic${i}`]
      if (!t || t === 'none') continue
      const mac = info[`macaddress${i}`]
      nics.push({
        name: `Carte ${i}`,
        type: trMain(NIC_TYPES[t] ?? t),
        mac: mac ? mac.replace(/(..)(?!$)/g, '$1:') : undefined,
        ip: ips[i - 1]
      })
    }
    const disks: VmDetails['disks'] = []
    for (const [k, v] of Object.entries(info)) {
      if (/^[^-]+-\d+-\d+$/.test(k) && v && v !== 'none' && !/\.iso$/i.test(v) && k.indexOf('ImageUUID') < 0) {
        disks.push({ name: k, path: v })
      }
    }
    const mediaInfo = await this.disks().catch(() => [] as VirtualDisk[])
    for (const d of disks) {
      const md = mediaInfo.find((x) => x.path === d.path)
      if (md) {
        d.sizeGB = md.capacityGB
        d.usedGB = md.sizeOnDiskGB
      }
    }
    return {
      ...base,
      disks,
      nics,
      ips,
      storageTotalGB: disks.reduce((a, d) => a + (d.sizeGB ?? 0), 0) || undefined,
      notes: info.description,
      hardware: {
        Firmware: info.firmware ?? '',
        Chipset: info.chipset ?? '',
        'Carte graphique': info.graphicscontroller ?? '',
        'Mémoire vidéo': info.vram ? trMain('{n} Mo', { n: info.vram }) : '',
        'Ordre de démarrage': [info.boot1, info.boot2, info.boot3].filter((x) => x && x !== 'none').join(', '),
        'Virtualisation imbriquée': info['nested-hw-virt'] ?? '',
        TPM: info.tpm_type ?? info['tpm-type'] ?? '',
        Audio: info.audio ?? ''
      },
      extra: {
        UUID: info.UUID ?? id,
        'Fichier de configuration': info.CfgFile ?? '',
        'Dossier des instantanés': info.SnapFldr ?? '',
        'Instantané courant': info.CurrentSnapshotName ?? '',
        'Dernier changement d’état': info.VMStateChangeTime ?? ''
      }
    }
  }

  async action(id: string, action: VmAction): Promise<void> {
    const map: Record<VmAction, string[]> = {
      start: ['startvm', id, '--type', this.startMode],
      stop: ['controlvm', id, 'poweroff'],
      shutdown: ['controlvm', id, 'acpipowerbutton'],
      restart: ['controlvm', id, 'reset'],
      pause: ['controlvm', id, 'pause'],
      resume: ['controlvm', id, 'resume'],
      save: ['controlvm', id, 'savestate']
    }
    const info = action === 'start' ? await this.info(id) : null
    if (info && info.VMState === 'paused') {
      await this.vbox(['controlvm', id, 'resume'])
      return
    }
    await this.vbox(map[action], 120_000)
  }

  async osTypes(): Promise<OsTypeOption[]> {
    const blocks = parseBlocks(await this.vbox(['list', 'ostypes']))
    return blocks
      .filter((b) => b.ID)
      .map((b) => ({ id: b.ID, label: b.Description ?? b.ID, family: osFamily(`${b.ID} ${b['Family ID'] ?? ''}`) }))
  }

  private async defaultFolder(): Promise<string> {
    const props = parseBlocks(await this.vbox(['list', 'systemproperties']))[0] ?? {}
    return props['Default machine folder'] ?? ''
  }

  async create(spec: VmCreateSpec): Promise<string> {
    const folder = spec.folder || (await this.defaultFolder())
    const out = await this.vbox(['createvm', '--name', spec.name, '--ostype', spec.osType, '--register', ...(spec.folder ? ['--basefolder', spec.folder] : [])])
    const uuid = /UUID:\s*([0-9a-f-]+)/i.exec(out)?.[1] ?? spec.name
    const isWin11 = /windows11|win11/i.test(spec.osType)
    await this.vbox([
      'modifyvm',
      uuid,
      '--memory',
      String(spec.memoryMB),
      '--cpus',
      String(spec.cpuCount),
      '--nic1',
      'nat',
      '--graphicscontroller',
      'vmsvga',
      '--vram',
      '128',
      '--ioapic',
      'on',
      ...(isWin11 ? ['--firmware', 'efi', '--tpm-type', '2.0'] : [])
    ])
    const diskPath = join(folder, spec.name, `${spec.name}.vdi`)
    await this.vbox(['createmedium', 'disk', '--filename', diskPath, '--size', String(spec.diskGB * 1024), '--format', 'VDI'], 300_000)
    await this.vbox(['storagectl', uuid, '--name', 'SATA', '--add', 'sata', '--controller', 'IntelAhci', '--portcount', '2'])
    await this.vbox(['storageattach', uuid, '--storagectl', 'SATA', '--port', '0', '--device', '0', '--type', 'hdd', '--medium', diskPath])
    if (spec.isoPath) {
      await this.vbox(['storageattach', uuid, '--storagectl', 'SATA', '--port', '1', '--device', '0', '--type', 'dvddrive', '--medium', spec.isoPath])
      await this.vbox(['modifyvm', uuid, '--boot1', 'dvd', '--boot2', 'disk'])
    }
    return uuid
  }

  async remove(id: string): Promise<void> {
    await this.vbox(['unregistervm', id, '--delete'], 300_000)
  }

  async clone(id: string, name: string): Promise<void> {
    await this.vbox(['clonevm', id, '--name', name, '--register', '--mode', 'machine'], 1_800_000)
  }

  async configure(id: string, patch: VmConfigPatch): Promise<void> {
    const args = ['modifyvm', id]
    if (patch.name) args.push('--name', patch.name)
    if (patch.cpuCount) args.push('--cpus', String(patch.cpuCount))
    if (patch.memoryMB) args.push('--memory', String(patch.memoryMB))
    if (patch.notes !== undefined) args.push('--description', patch.notes)
    if (args.length > 2) await this.vbox(args)
  }

  async importVm(path: string, name?: string): Promise<void> {
    await this.vbox(['import', path, ...(name ? ['--vsys', '0', '--vmname', name] : [])], 3_600_000)
  }

  async exportVm(id: string, path: string): Promise<string> {
    const target = /\.(ova|ovf)$/i.test(path) ? path : `${path}.ova`
    await this.vbox(['export', id, '--output', target], 3_600_000)
    return target
  }

  async snapshots(id: string): Promise<Snapshot[]> {
    const r = await run(await this.resolveBin(), ['snapshot', id, 'list', '--machinereadable'], { timeoutMs: 15_000 })
    if (r.code !== 0) return []
    const kv = parseMachineReadable(r.stdout)
    const current = kv.CurrentSnapshotName
    return Object.entries(kv)
      .filter(([k]) => /^SnapshotName(-[\d-]+)?$/.test(k))
      .map(([k, v]) => ({ name: v, current: v === current, description: kv[k.replace('Name', 'Description')] }))
  }

  async snapshot(id: string, op: 'take' | 'restore' | 'delete', name: string): Promise<void> {
    await this.vbox(['snapshot', id, op, name], 600_000)
  }

  async disks(): Promise<VirtualDisk[]> {
    const blocks = parseBlocks(await this.vbox(['list', 'hdds']))
    const gb = (s: string | undefined): number | undefined => {
      if (!s) return undefined
      const m = /([\d.]+)\s*(MBytes|GBytes|KBytes|TBytes)/.exec(s)
      if (!m) return undefined
      const n = parseFloat(m[1])
      return Math.round((m[2] === 'MBytes' ? n / 1024 : m[2] === 'KBytes' ? n / 1048576 : m[2] === 'TBytes' ? n * 1024 : n) * 100) / 100
    }
    return blocks
      .filter((b) => b.UUID && b.Location)
      .map((b) => ({
        id: b.UUID,
        provider: 'virtualbox' as const,
        sourceId: 'local',
        path: b.Location,
        format: b['Storage format'] ?? b.Format,
        capacityGB: gb(b.Capacity),
        sizeOnDiskGB: gb(b['Size on disk']),
        attachedTo: b['In use by VMs'] ? [b['In use by VMs'].replace(/\s*\(UUID:.*$/, '')] : []
      }))
  }

  async disk(op: DiskOperation): Promise<void> {
    switch (op.op) {
      case 'create':
        await this.vbox(['createmedium', 'disk', '--filename', op.path, '--size', String(Math.round(op.sizeGB * 1024))], 600_000)
        return
      case 'resize':
        await this.vbox(['modifymedium', 'disk', op.disk.id, '--resize', String(Math.round(op.sizeGB * 1024))], 600_000)
        return
      case 'clone':
        await this.vbox(['clonemedium', 'disk', op.disk.id, op.target], 3_600_000)
        return
      case 'compact':
        await this.vbox(['modifymedium', 'disk', op.disk.id, '--compact'], 3_600_000)
        return
      case 'delete':
        if (op.disk.attachedTo?.length) throw new AppError('IN_USE', trMain('Le disque est attaché à une machine virtuelle'))
        await this.vbox(['closemedium', 'disk', op.disk.id, '--delete'], 300_000)
        return
    }
  }
}
