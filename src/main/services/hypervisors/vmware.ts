import { promises as fs } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { homedir } from 'node:os'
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
import { run, runOk } from '../exec'
import { exists } from '../fsutil'
import { hashId } from '../ids'
import { AppError } from '../profiles'
import { osFamily, vmKey, type HypervisorProvider } from './types'
import { trMain } from '@shared/i18n'

/* ---------------- Analyse des fichiers VMware (exportées pour les tests) ---------------- */

/** Fichier .vmx / .vmls : lignes `clé = "valeur"`. */
export function parseVmx(text: string): Record<string, string> {
  const res: Record<string, string> = {}
  for (const line of text.split(/\r?\n/)) {
    const m = /^\s*([^#=\s][^=]*?)\s*=\s*"?(.*?)"?\s*$/.exec(line)
    if (m) res[m[1].toLowerCase()] = m[2]
  }
  return res
}

export function serializeVmx(entries: Record<string, string>, original: string): string {
  const lines = original.split(/\r?\n/)
  const done = new Set<string>()
  const out = lines.map((line) => {
    const m = /^\s*([^#=\s][^=]*?)\s*=/.exec(line)
    if (!m) return line
    const k = m[1].toLowerCase()
    if (k in entries) {
      done.add(k)
      return `${m[1]} = "${entries[k]}"`
    }
    return line
  })
  for (const [k, v] of Object.entries(entries)) if (!done.has(k)) out.push(`${k} = "${v}"`)
  return out.filter((l, i) => l !== '' || i < out.length - 1).join('\r\n') + '\r\n'
}

/** `vmrun list` → chemins des VMX en cours d'exécution. */
export function parseRunning(out: string): string[] {
  return out
    .split(/\r?\n/)
    .slice(1)
    .map((l) => l.trim())
    .filter((l) => /\.vmx$/i.test(l))
}

/** Inventaire VMware (inventory.vmls) → chemins des VMX connus. */
export function parseInventory(text: string): string[] {
  const kv = parseVmx(text)
  return Object.entries(kv)
    .filter(([k, v]) => /^vmlist\d+\.config$/.test(k) && /\.vmx$/i.test(v))
    .map(([, v]) => v)
}

export const VMWARE_OS: OsTypeOption[] = [
  { id: 'windows11-64', label: 'Windows 11 x64', family: 'windows' },
  { id: 'windows9-64', label: 'Windows 10 x64', family: 'windows' },
  { id: 'windows2019srvnext-64', label: 'Windows Server 2022', family: 'windows' },
  { id: 'windows2019srv-64', label: 'Windows Server 2019', family: 'windows' },
  { id: 'windows9srv-64', label: 'Windows Server 2016', family: 'windows' },
  { id: 'ubuntu-64', label: 'Ubuntu 64 bits', family: 'linux' },
  { id: 'debian12-64', label: 'Debian 12 64 bits', family: 'linux' },
  { id: 'rhel9-64', label: 'Red Hat Enterprise Linux 9', family: 'linux' },
  { id: 'centos-64', label: 'CentOS / Rocky 64 bits', family: 'linux' },
  { id: 'other6xlinux-64', label: 'Autre Linux 6.x 64 bits', family: 'linux' },
  { id: 'other-64', label: 'Autre 64 bits', family: 'other' }
]

export class VmwareProvider implements HypervisorProvider {
  readonly provider = 'vmware' as const
  readonly sourceId = 'local'
  readonly label = 'VMware Workstation'
  private vmrunBin = ''
  /** vmrun ne fournit pas l'état « en pause » : on le mémorise localement. */
  private paused = new Set<string>()

  constructor(
    private opts: { vmrunPath?: string; vdiskmanagerPath?: string; ovftoolPath?: string; startMode: 'gui' | 'nogui' },
    private registry: { list(): Promise<string[]>; add(p: string): Promise<void>; remove(p: string): Promise<void> }
  ) {}

  private installDirs(): string[] {
    return process.platform === 'win32'
      ? ['C:\\Program Files (x86)\\VMware\\VMware Workstation', 'C:\\Program Files\\VMware\\VMware Workstation']
      : ['/usr/bin', '/usr/local/bin', '/Applications/VMware Fusion.app/Contents/Library']
  }

  private async findTool(custom: string | undefined, exe: string, extraDirs: string[] = []): Promise<string> {
    if (custom && (await exists(custom))) return custom
    const name = process.platform === 'win32' ? `${exe}.exe` : exe
    for (const d of [...this.installDirs(), ...extraDirs]) {
      const p = join(d, name)
      if (await exists(p)) return p
    }
    return name
  }

  private async vmrun(args: string[], timeoutMs = 120_000): Promise<string> {
    if (!this.vmrunBin) this.vmrunBin = await this.findTool(this.opts.vmrunPath, 'vmrun')
    return runOk(this.vmrunBin, ['-T', process.platform === 'darwin' ? 'fusion' : 'ws', ...args], { timeoutMs })
  }

  async status(): Promise<ProviderStatus> {
    try {
      const out = await this.vmrun(['list'], 10_000)
      return { provider: 'vmware', sourceId: 'local', label: this.label, available: true, version: out.split(/\r?\n/)[0] }
    } catch (e) {
      return { provider: 'vmware', sourceId: 'local', label: this.label, available: false, error: (e as Error).message }
    }
  }

  private async knownVmx(): Promise<string[]> {
    const paths = new Set<string>()
    const inv =
      process.platform === 'win32'
        ? join(process.env.APPDATA ?? join(homedir(), 'AppData', 'Roaming'), 'VMware', 'inventory.vmls')
        : join(homedir(), '.vmware', 'inventory.vmls')
    try {
      for (const p of parseInventory(await fs.readFile(inv, 'utf8'))) paths.add(p)
    } catch {
      /* pas d'inventaire */
    }
    for (const p of await this.registry.list()) paths.add(p)
    return [...paths]
  }

  private id(vmx: string): string {
    return Buffer.from(vmx, 'utf8').toString('base64url')
  }

  private vmx(id: string): string {
    return Buffer.from(id, 'base64url').toString('utf8')
  }

  private async readVmx(vmx: string): Promise<{ raw: string; kv: Record<string, string> }> {
    const raw = await fs.readFile(vmx, 'utf8')
    return { raw, kv: parseVmx(raw) }
  }

  private async running(): Promise<Set<string>> {
    const out = await this.vmrun(['list'], 15_000)
    return new Set(parseRunning(out).map((p) => p.toLowerCase()))
  }

  private summary(vmx: string, kv: Record<string, string>, running: Set<string>): VmSummary {
    const id = this.id(vmx)
    const isRunning = running.has(vmx.toLowerCase())
    if (!isRunning) this.paused.delete(id)
    return {
      key: vmKey('vmware', 'local', id),
      provider: 'vmware',
      sourceId: 'local',
      id,
      name: kv.displayname ?? basename(vmx, '.vmx'),
      state: isRunning ? (this.paused.has(id) ? 'paused' : 'running') : kv['checkpoint.vmstate'] ? 'saved' : 'stopped',
      os: kv.guestos,
      osFamily: osFamily(kv.guestos),
      cpuCount: kv.numvcpus ? Number(kv.numvcpus) : 1,
      memoryMB: kv.memsize ? Number(kv.memsize) : undefined,
      kind: 'vm'
    }
  }

  async list(): Promise<VmSummary[]> {
    const [paths, running] = await Promise.all([this.knownVmx(), this.running()])
    const res: VmSummary[] = []
    for (const p of paths) {
      try {
        const { kv } = await this.readVmx(p)
        res.push(this.summary(p, kv, running))
      } catch {
        /* VMX introuvable : ignoré */
      }
    }
    return res
  }

  async details(id: string): Promise<VmDetails> {
    const vmxPath = this.vmx(id)
    const [{ kv }, running] = await Promise.all([this.readVmx(vmxPath), this.running()])
    const base = this.summary(vmxPath, kv, running)
    let ip: string | undefined
    if (base.state === 'running') {
      const r = await run(this.vmrunBin, ['-T', 'ws', 'getGuestIPAddress', vmxPath], { timeoutMs: 6000 }).catch(() => null)
      if (r && r.code === 0 && /^\d+\.\d+\.\d+\.\d+/.test(r.stdout.trim())) ip = r.stdout.trim()
    }
    const nics: VmDetails['nics'] = []
    for (let i = 0; i < 10; i++) {
      if (kv[`ethernet${i}.present`] !== 'TRUE' && kv[`ethernet${i}.present`] !== 'true') continue
      nics.push({
        name: `ethernet${i}`,
        type: kv[`ethernet${i}.connectiontype`] ?? 'bridged',
        mac: kv[`ethernet${i}.generatedaddress`] ?? kv[`ethernet${i}.address`],
        ip: i === 0 ? ip : undefined
      })
    }
    const disks: VmDetails['disks'] = []
    for (const [k, v] of Object.entries(kv)) {
      if (/^(scsi|sata|nvme|ide)\d+:\d+\.filename$/.test(k) && /\.vmdk$/i.test(v)) {
        const full = /^([a-z]:)?[\\/]/i.test(v) ? v : join(dirname(vmxPath), v)
        const st = await fs.stat(full).catch(() => null)
        disks.push({ name: k.replace('.filename', ''), path: full, usedGB: st ? Math.round((st.size / 1073741824) * 100) / 100 : undefined })
      }
    }
    return {
      ...base,
      disks,
      nics,
      ips: ip ? [ip] : [],
      notes: kv.annotation?.replace(/\|0D\|0A/g, '\n'),
      hardware: {
        'Version matérielle': kv['virtualhw.version'] ?? '',
        Firmware: kv.firmware ?? 'bios',
        'Cœurs par socket': kv['cpuid.corespersocket'] ?? '',
        'Virtualisation imbriquée': kv['vhv.enable'] ?? 'FALSE',
        'Accélération 3D': kv['mks.enable3d'] ?? 'FALSE',
        USB: kv['usb.present'] ?? '',
        Son: kv['sound.present'] ?? '',
        TPM: kv['vtpm.present'] ?? 'FALSE'
      },
      extra: { 'Fichier VMX': vmxPath, UUID: kv['uuid.bios'] ?? '' }
    }
  }

  async action(id: string, action: VmAction): Promise<void> {
    const vmxPath = this.vmx(id)
    switch (action) {
      case 'start':
        if (this.paused.has(id)) {
          await this.vmrun(['unpause', vmxPath])
          this.paused.delete(id)
        } else await this.vmrun(['start', vmxPath, this.opts.startMode])
        return
      case 'stop':
        await this.vmrun(['stop', vmxPath, 'hard'])
        return
      case 'shutdown':
        await this.vmrun(['stop', vmxPath, 'soft'])
        return
      case 'restart':
        await this.vmrun(['reset', vmxPath, 'soft'])
        return
      case 'pause':
        await this.vmrun(['pause', vmxPath])
        this.paused.add(id)
        return
      case 'resume':
        await this.vmrun(['unpause', vmxPath])
        this.paused.delete(id)
        return
      case 'save':
        await this.vmrun(['suspend', vmxPath, 'soft'])
        return
    }
  }

  async osTypes(): Promise<OsTypeOption[]> {
    return VMWARE_OS
  }

  async create(spec: VmCreateSpec): Promise<string> {
    const root = spec.folder || join(homedir(), 'Documents', 'Virtual Machines')
    const dir = join(root, spec.name)
    const vmxPath = join(dir, `${spec.name}.vmx`)
    if (await exists(vmxPath)) throw new AppError('EXISTS', trMain('Une machine portant ce nom existe déjà dans ce dossier'))
    await fs.mkdir(dir, { recursive: true })
    const vdisk = await this.findTool(this.opts.vdiskmanagerPath, 'vmware-vdiskmanager')
    await runOk(vdisk, ['-c', '-s', `${spec.diskGB}GB`, '-a', 'lsilogic', '-t', '0', join(dir, `${spec.name}.vmdk`)], { timeoutMs: 600_000 })
    const win11 = spec.osType.startsWith('windows11')
    const lines: Record<string, string> = {
      '.encoding': 'UTF-8',
      'config.version': '8',
      'virtualhw.version': '21',
      displayname: spec.name,
      guestos: spec.osType,
      memsize: String(spec.memoryMB),
      numvcpus: String(spec.cpuCount),
      'cpuid.corespersocket': String(spec.cpuCount),
      firmware: win11 || spec.osType.startsWith('windows') ? 'efi' : 'bios',
      'nvme0.present': 'TRUE',
      'nvme0:0.present': 'TRUE',
      'nvme0:0.filename': `${spec.name}.vmdk`,
      'ethernet0.present': 'TRUE',
      'ethernet0.connectiontype': 'nat',
      'ethernet0.virtualdev': 'e1000e',
      'ethernet0.addresstype': 'generated',
      'usb.present': 'TRUE',
      'ehci.present': 'TRUE',
      'sound.present': 'TRUE',
      'sound.autodetect': 'TRUE',
      'pcibridge0.present': 'TRUE',
      'pcibridge4.present': 'TRUE',
      'pcibridge4.virtualdev': 'pcieRootPort',
      'pcibridge4.functions': '8',
      'svga.present': 'TRUE',
      'tools.synctime': 'TRUE'
    }
    if (spec.isoPath) {
      Object.assign(lines, {
        'sata0.present': 'TRUE',
        'sata0:1.present': 'TRUE',
        'sata0:1.devicetype': 'cdrom-image',
        'sata0:1.filename': spec.isoPath
      })
    }
    if (win11) Object.assign(lines, { 'managedvm.autoaddvtpm': 'software', 'vtpm.present': 'TRUE' })
    const text = Object.entries(lines)
      .map(([k, v]) => `${k} = "${v}"`)
      .join('\r\n')
    await fs.writeFile(vmxPath, text + '\r\n', 'utf8')
    await this.registry.add(vmxPath)
    return this.id(vmxPath)
  }

  async remove(id: string): Promise<void> {
    const vmxPath = this.vmx(id)
    await this.vmrun(['deleteVM', vmxPath], 300_000)
    await this.registry.remove(vmxPath)
  }

  async clone(id: string, name: string): Promise<void> {
    const src = this.vmx(id)
    const dest = join(dirname(dirname(src)), name, `${name}.vmx`)
    await fs.mkdir(dirname(dest), { recursive: true })
    await this.vmrun(['clone', src, dest, 'full', `-cloneName=${name}`], 3_600_000)
    await this.registry.add(dest)
  }

  async configure(id: string, patch: VmConfigPatch): Promise<void> {
    const vmxPath = this.vmx(id)
    const { raw } = await this.readVmx(vmxPath)
    const set: Record<string, string> = {}
    if (patch.name) set.displayname = patch.name
    if (patch.cpuCount) {
      set.numvcpus = String(patch.cpuCount)
      set['cpuid.corespersocket'] = String(patch.cpuCount)
    }
    if (patch.memoryMB) set.memsize = String(patch.memoryMB)
    if (patch.notes !== undefined) set.annotation = patch.notes.replace(/\r?\n/g, '|0D|0A')
    await fs.writeFile(vmxPath, serializeVmx(set, raw), 'utf8')
  }

  private async ovftool(args: string[]): Promise<void> {
    const bin = await this.findTool(this.opts.ovftoolPath, 'ovftool', process.platform === 'win32' ? ['C:\\Program Files\\VMware\\VMware OVF Tool'] : [])
    const exeDir = this.installDirs().map((d) => join(d, 'OVFTool'))
    const resolved = (await exists(bin)) ? bin : await this.findTool(undefined, 'ovftool', exeDir)
    await runOk(resolved, args, { timeoutMs: 3_600_000 })
  }

  async importVm(path: string, name?: string): Promise<void> {
    if (/\.vmx$/i.test(path)) {
      await this.registry.add(path)
      return
    }
    const root = join(homedir(), 'Documents', 'Virtual Machines')
    const vmName = name || basename(path).replace(/\.(ova|ovf)$/i, '')
    await this.ovftool(['--acceptAllEulas', `--name=${vmName}`, path, root])
    await this.registry.add(join(root, vmName, `${vmName}.vmx`))
  }

  async exportVm(id: string, path: string): Promise<string> {
    const target = /\.(ova|ovf)$/i.test(path) ? path : `${path}.ova`
    await this.ovftool(['--acceptAllEulas', this.vmx(id), target])
    return target
  }

  async snapshots(id: string): Promise<Snapshot[]> {
    const out = await this.vmrun(['listSnapshots', this.vmx(id)], 15_000).catch(() => '')
    return out
      .split(/\r?\n/)
      .slice(1)
      .map((l) => l.trim())
      .filter(Boolean)
      .map((name) => ({ name }))
  }

  async snapshot(id: string, op: 'take' | 'restore' | 'delete', name: string): Promise<void> {
    const cmd = op === 'take' ? 'snapshot' : op === 'restore' ? 'revertToSnapshot' : 'deleteSnapshot'
    await this.vmrun([cmd, this.vmx(id), name], 600_000)
  }

  async disks(): Promise<VirtualDisk[]> {
    const res: VirtualDisk[] = []
    for (const vm of await this.list()) {
      const d = await this.details(vm.id).catch(() => null)
      for (const disk of d?.disks ?? []) {
        if (!disk.path) continue
        res.push({
          id: hashId(disk.path),
          provider: 'vmware',
          sourceId: 'local',
          path: disk.path,
          format: 'VMDK',
          sizeOnDiskGB: disk.usedGB,
          attachedTo: [vm.name]
        })
      }
    }
    return res
  }

  async disk(op: DiskOperation): Promise<void> {
    const bin = await this.findTool(this.opts.vdiskmanagerPath, 'vmware-vdiskmanager')
    const exec = (args: string[]): Promise<string> => runOk(bin, args, { timeoutMs: 3_600_000 })
    switch (op.op) {
      case 'create':
        await exec(['-c', '-s', `${op.sizeGB}GB`, '-a', 'lsilogic', '-t', '0', op.path])
        return
      case 'resize':
        await exec(['-x', `${op.sizeGB}GB`, op.disk.path])
        return
      case 'clone':
        await exec(['-r', op.disk.path, '-t', '0', op.target])
        return
      case 'compact':
        await exec(['-d', op.disk.path])
        await exec(['-k', op.disk.path])
        return
      case 'delete':
        if (op.disk.attachedTo?.length) throw new AppError('IN_USE', trMain('Le disque est attaché à une machine virtuelle'))
        await fs.rm(op.disk.path)
        return
    }
  }
}
