import https from 'node:https'
import http from 'node:http'
import type { PeerCertificate } from 'node:tls'
import type {
  DiskOperation,
  OsTypeOption,
  ProviderStatus,
  ProxmoxHostConfig,
  ProxmoxOptions,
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
import { N_, trMain } from '@shared/i18n'

interface PveResource {
  id: string
  vmid: number
  name?: string
  node: string
  status: string
  type: 'qemu' | 'lxc'
  maxmem?: number
  mem?: number
  maxcpu?: number
  cpu?: number
  maxdisk?: number
  disk?: number
  template?: number
  uptime?: number
}

export const PROXMOX_OS: OsTypeOption[] = [
  { id: 'win11', label: 'Windows 11 / Server 2022', family: 'windows' },
  { id: 'win10', label: 'Windows 10 / Server 2016-2019', family: 'windows' },
  { id: 'l26', label: 'Linux 2.6 – 6.x', family: 'linux' },
  { id: 'other', label: N_('Autre'), family: 'other' }
]

export function mapPveState(status: string, qmp?: string): VmState {
  if (qmp === 'paused' || qmp === 'suspended') return 'paused'
  if (status === 'running') return 'running'
  if (status === 'stopped') return 'stopped'
  return 'unknown'
}

/** Analyse une valeur de configuration Proxmox « virtio=AA:BB...,bridge=vmbr0,firewall=1 ». */
export function parsePveList(value: string): { head: string; opts: Record<string, string> } {
  const parts = value.split(',')
  const opts: Record<string, string> = {}
  let head = ''
  parts.forEach((p, i) => {
    const eq = p.indexOf('=')
    if (eq < 0) {
      if (i === 0) head = p
      return
    }
    if (i === 0) head = p
    opts[p.slice(0, eq)] = p.slice(eq + 1)
  })
  return { head, opts }
}

/** Fournisseur Proxmox VE via l'API REST (jeton d'API). */
export class ProxmoxProvider implements HypervisorProvider {
  readonly provider = 'proxmox' as const
  readonly sourceId: string
  readonly label: string

  constructor(
    private host: ProxmoxHostConfig,
    private secret: () => string | undefined
  ) {
    this.sourceId = host.id
    this.label = `Proxmox · ${host.name}`
  }

  private request<T>(method: string, path: string, body?: Record<string, string | number>): Promise<T> {
    const token = this.secret()
    if (!token) return Promise.reject(new AppError('NO_CREDENTIALS', trMain('Secret du jeton manquant pour {name}', { name: this.host.name })))
    const url = new URL(`/api2/json${path}`, this.host.url)
    const payload = body ? new URLSearchParams(Object.entries(body).map(([k, v]) => [k, String(v)])).toString() : undefined
    const lib = url.protocol === 'http:' ? http : https
    const pinned = this.host.fingerprint?.replace(/:/g, '').toUpperCase()
    return new Promise<T>((resolve, reject) => {
      const req = lib.request(
        url,
        {
          method,
          timeout: 15_000,
          headers: {
            Authorization: `PVEAPIToken=${this.host.tokenId}=${token}`,
            ...(payload ? { 'Content-Type': 'application/x-www-form-urlencoded', 'Content-Length': Buffer.byteLength(payload) } : {})
          },
          ...(lib === https
            ? {
                rejectUnauthorized: !this.host.allowSelfSigned && !pinned,
                checkServerIdentity: (_h: string, cert: PeerCertificate) => {
                  if (pinned && cert.fingerprint256.replace(/:/g, '').toUpperCase() !== pinned) {
                    return new Error(trMain('Empreinte du certificat Proxmox différente de celle épinglée'))
                  }
                  return undefined
                }
              }
            : {})
        },
        (res) => {
          const chunks: Buffer[] = []
          res.on('data', (c: Buffer) => chunks.push(c))
          res.on('end', () => {
            const text = Buffer.concat(chunks).toString('utf8')
            if ((res.statusCode ?? 500) >= 400) {
              let msg = res.statusMessage ?? 'Error'
              try {
                const j = JSON.parse(text)
                if (j.errors) msg += ' : ' + Object.values(j.errors).join(', ')
                else if (j.message) msg = j.message
              } catch {
                /* texte brut */
              }
              reject(new AppError(res.statusCode === 401 ? 'AUTH' : 'PROXMOX', `Proxmox ${res.statusCode} – ${msg}`))
              return
            }
            try {
              resolve(JSON.parse(text).data as T)
            } catch {
              reject(new AppError('PROXMOX', trMain('Réponse Proxmox invalide')))
            }
          })
        }
      )
      req.on('timeout', () => req.destroy(new AppError('TIMEOUT', trMain('Proxmox {name} ne répond pas', { name: this.host.name }))))
      req.on('error', (e) => reject(e instanceof AppError ? e : new AppError('NETWORK', e.message)))
      if (payload) req.write(payload)
      req.end()
    })
  }

  async status(): Promise<ProviderStatus> {
    try {
      const v = await this.request<{ version: string; release: string }>('GET', '/version')
      return { provider: 'proxmox', sourceId: this.sourceId, label: this.label, available: true, version: `PVE ${v.version}` }
    } catch (e) {
      return { provider: 'proxmox', sourceId: this.sourceId, label: this.label, available: false, error: (e as Error).message }
    }
  }

  private split(id: string): { node: string; type: 'qemu' | 'lxc'; vmid: string } {
    const [node, type, vmid] = id.split('/')
    return { node, type: type as 'qemu' | 'lxc', vmid }
  }

  private base(id: string): string {
    const { node, type, vmid } = this.split(id)
    return `/nodes/${encodeURIComponent(node)}/${type}/${vmid}`
  }

  private toSummary(r: PveResource): VmSummary {
    const id = `${r.node}/${r.type}/${r.vmid}`
    return {
      key: vmKey('proxmox', this.sourceId, id),
      provider: 'proxmox',
      sourceId: this.sourceId,
      id,
      name: r.name ?? `VM ${r.vmid}`,
      state: mapPveState(r.status),
      cpuCount: r.maxcpu,
      memoryMB: r.maxmem ? Math.round(r.maxmem / 1048576) : undefined,
      cpuUsage: r.status === 'running' && r.cpu !== undefined ? Math.round(r.cpu * 1000) / 10 : undefined,
      memoryUsedMB: r.status === 'running' && r.mem ? Math.round(r.mem / 1048576) : undefined,
      node: r.node,
      kind: r.type === 'lxc' ? 'container' : 'vm'
    }
  }

  async list(): Promise<VmSummary[]> {
    const res = await this.request<PveResource[]>('GET', '/cluster/resources?type=vm')
    return res.filter((r) => !r.template).map((r) => this.toSummary(r))
  }

  async details(id: string): Promise<VmDetails> {
    const { node, type, vmid } = this.split(id)
    const [cfg, st] = await Promise.all([
      this.request<Record<string, string | number>>('GET', `${this.base(id)}/config`),
      this.request<Record<string, string | number>>('GET', `${this.base(id)}/status/current`)
    ])
    const ips: string[] = []
    if (st.status === 'running') {
      try {
        if (type === 'qemu') {
          const net = await this.request<{ result: { name: string; 'ip-addresses'?: { 'ip-address': string; 'ip-address-type': string }[] }[] }>(
            'GET',
            `${this.base(id)}/agent/network-get-interfaces`
          )
          for (const itf of net.result ?? []) {
            if (itf.name === 'lo') continue
            for (const a of itf['ip-addresses'] ?? []) if (a['ip-address-type'] === 'ipv4' && !a['ip-address'].startsWith('127.')) ips.push(a['ip-address'])
          }
        } else {
          const net = await this.request<{ name: string; inet?: string }[]>('GET', `${this.base(id)}/interfaces`)
          for (const itf of net) if (itf.name !== 'lo' && itf.inet) ips.push(itf.inet.split('/')[0])
        }
      } catch {
        /* agent invité absent */
      }
    }
    const nics: VmDetails['nics'] = []
    const disks: VmDetails['disks'] = []
    for (const [k, v] of Object.entries(cfg)) {
      if (/^net\d+$/.test(k)) {
        const { head, opts } = parsePveList(String(v))
        const [model, mac] = head.split('=')
        nics.push({ name: k, type: `${opts.name ?? model}${opts.bridge ? ` · ${opts.bridge}` : ''}`, mac: opts.hwaddr ?? mac })
      }
      if (/^(scsi|virtio|sata|ide|rootfs|mp)\d*$/.test(k) && !String(v).includes('media=cdrom')) {
        const { head, opts } = parsePveList(String(v))
        const size = opts.size ? parseFloat(opts.size) * (opts.size.endsWith('T') ? 1024 : opts.size.endsWith('M') ? 1 / 1024 : 1) : undefined
        disks.push({ name: k, path: head, sizeGB: size })
      }
    }
    nics.forEach((n, i) => (n.ip = ips[i]))
    const s = this.toSummary({
      id,
      vmid: Number(vmid),
      node,
      type,
      name: String(cfg.name ?? cfg.hostname ?? `VM ${vmid}`),
      status: String(st.status),
      maxmem: Number(st.maxmem),
      mem: Number(st.mem),
      maxcpu: Number(st.cpus),
      cpu: Number(st.cpu)
    })
    s.state = mapPveState(String(st.status), String(st.qmpstatus ?? ''))
    s.os = String(cfg.ostype ?? '')
    s.osFamily = osFamily(s.os === 'l26' ? 'linux' : s.os)
    return {
      ...s,
      disks,
      nics,
      ips,
      uptimeSec: Number(st.uptime) || undefined,
      storageTotalGB: disks.reduce((a, d) => a + (d.sizeGB ?? 0), 0) || undefined,
      notes: cfg.description ? String(cfg.description) : undefined,
      hardware: {
        Sockets: String(cfg.sockets ?? 1),
        Cœurs: String(cfg.cores ?? ''),
        'Type CPU': String(cfg.cpu ?? trMain('défaut')),
        BIOS: String(cfg.bios ?? 'seabios'),
        Machine: String(cfg.machine ?? ''),
        'Contrôleur SCSI': String(cfg.scsihw ?? ''),
        'Agent invité': String(cfg.agent ?? '0'),
        Démarrage: String(cfg.boot ?? '')
      },
      extra: { Nœud: node, VMID: vmid, Type: type === 'lxc' ? trMain('Conteneur LXC') : trMain('VM QEMU'), 'Statut QMP': String(st.qmpstatus ?? '') }
    }
  }

  async action(id: string, action: VmAction): Promise<void> {
    const { type } = this.split(id)
    if (action === 'save') action = 'pause'
    const ep: Record<Exclude<VmAction, 'save'>, string> = {
      start: 'start',
      stop: 'stop',
      shutdown: 'shutdown',
      restart: 'reboot',
      pause: 'suspend',
      resume: 'resume'
    }
    if (action === 'start') {
      const st = await this.request<{ qmpstatus?: string }>('GET', `${this.base(id)}/status/current`)
      if (type === 'qemu' && (st.qmpstatus === 'paused' || st.qmpstatus === 'suspended')) {
        await this.request('POST', `${this.base(id)}/status/resume`)
        return
      }
    }
    await this.request('POST', `${this.base(id)}/status/${ep[action]}`)
  }

  async osTypes(): Promise<OsTypeOption[]> {
    return PROXMOX_OS.map((o) => ({ ...o, label: trMain(o.label) }))
  }

  async options(): Promise<ProxmoxOptions> {
    const nodes = (await this.request<{ node: string; status: string }[]>('GET', '/nodes')).filter((n) => n.status === 'online').map((n) => n.node)
    const out: ProxmoxOptions = { nodes, storages: [], isos: [], bridges: [] }
    for (const node of nodes) {
      const st = await this.request<{ storage: string; content: string; active?: number }[]>('GET', `/nodes/${node}/storage`)
      for (const s of st) {
        out.storages.push({ node, id: s.storage, content: s.content })
        if (s.content.includes('iso')) {
          const isos = await this.request<{ volid: string }[]>('GET', `/nodes/${node}/storage/${s.storage}/content?content=iso`).catch(() => [])
          for (const i of isos) out.isos.push({ node, volid: i.volid })
        }
      }
      const net = await this.request<{ iface: string; type: string }[]>('GET', `/nodes/${node}/network?type=any_bridge`).catch(() => [])
      for (const n of net) out.bridges.push({ node, id: n.iface })
    }
    return out
  }

  async create(spec: VmCreateSpec): Promise<string> {
    if (!spec.node || !spec.storage) throw new AppError('INVALID', trMain('Nœud et stockage requis pour Proxmox'))
    const vmid = await this.request<string | number>('GET', '/cluster/nextid')
    const body: Record<string, string | number> = {
      vmid,
      name: spec.name,
      memory: spec.memoryMB,
      cores: spec.cpuCount,
      sockets: 1,
      ostype: spec.osType,
      scsihw: 'virtio-scsi-single',
      scsi0: `${spec.storage}:${spec.diskGB}`,
      net0: `${spec.osType.startsWith('win') ? 'e1000' : 'virtio'},bridge=${spec.bridge || 'vmbr0'}`,
      agent: 1
    }
    if (spec.isoPath) {
      body.ide2 = `${spec.isoPath},media=cdrom`
      body.boot = 'order=scsi0;ide2'
    }
    if (spec.osType === 'win11') {
      body.bios = 'ovmf'
      body.machine = 'q35'
      body.efidisk0 = `${spec.storage}:1,efitype=4m,pre-enrolled-keys=1`
      body.tpmstate0 = `${spec.storage}:1,version=v2.0`
    }
    await this.request('POST', `/nodes/${spec.node}/qemu`, body)
    return `${spec.node}/qemu/${vmid}`
  }

  async remove(id: string): Promise<void> {
    await this.request('DELETE', `${this.base(id)}?purge=1&destroy-unreferenced-disks=1`)
  }

  async clone(id: string, name: string): Promise<void> {
    const { type } = this.split(id)
    const newid = await this.request<string | number>('GET', '/cluster/nextid')
    await this.request('POST', `${this.base(id)}/clone`, type === 'lxc' ? { newid, hostname: name, full: 1 } : { newid, name, full: 1 })
  }

  async configure(id: string, patch: VmConfigPatch): Promise<void> {
    const { type } = this.split(id)
    const body: Record<string, string | number> = {}
    if (patch.name) body[type === 'lxc' ? 'hostname' : 'name'] = patch.name
    if (patch.cpuCount) body.cores = patch.cpuCount
    if (patch.memoryMB) body.memory = patch.memoryMB
    if (patch.notes !== undefined) body.description = patch.notes
    await this.request('PUT', `${this.base(id)}/config`, body)
  }

  async importVm(): Promise<void> {
    throw new AppError(
      'UNSUPPORTED',
      trMain('Import Proxmox : restaurez une sauvegarde vzdump depuis l’interface Proxmox ou importez le disque avec « qm importdisk ».')
    )
  }

  async exportVm(id: string, path: string): Promise<string> {
    const { node, vmid } = this.split(id)
    const storage = path || 'local'
    await this.request('POST', `/nodes/${node}/vzdump`, { vmid, storage, mode: 'snapshot', compress: 'zstd' })
    return trMain('Sauvegarde vzdump lancée sur le stockage « {storage} » du nœud {node}', { storage, node })
  }

  async snapshots(id: string): Promise<Snapshot[]> {
    const list = await this.request<{ name: string; description?: string; parent?: string }[]>('GET', `${this.base(id)}/snapshot`)
    const current = list.find((s) => s.name === 'current')?.parent
    return list.filter((s) => s.name !== 'current').map((s) => ({ name: s.name, description: s.description, current: s.name === current }))
  }

  async snapshot(id: string, op: 'take' | 'restore' | 'delete', name: string): Promise<void> {
    const safe = name.replace(/[^A-Za-z0-9_-]/g, '_').replace(/^[^A-Za-z]/, 's$&')
    if (op === 'take') await this.request('POST', `${this.base(id)}/snapshot`, { snapname: safe })
    else if (op === 'restore') await this.request('POST', `${this.base(id)}/snapshot/${encodeURIComponent(name)}/rollback`)
    else await this.request('DELETE', `${this.base(id)}/snapshot/${encodeURIComponent(name)}`)
  }

  async disks(): Promise<VirtualDisk[]> {
    const nodes = (await this.request<{ node: string; status: string }[]>('GET', '/nodes')).filter((n) => n.status === 'online')
    const res: VirtualDisk[] = []
    for (const { node } of nodes) {
      const storages = await this.request<{ storage: string; content: string }[]>('GET', `/nodes/${node}/storage?content=images`)
      for (const s of storages) {
        const items = await this.request<{ volid: string; size: number; used?: number; vmid?: number; format: string }[]>(
          'GET',
          `/nodes/${node}/storage/${s.storage}/content?content=images`
        ).catch(() => [])
        for (const it of items) {
          res.push({
            id: it.volid,
            provider: 'proxmox',
            sourceId: this.sourceId,
            path: it.volid,
            format: it.format,
            capacityGB: Math.round((it.size / 1073741824) * 100) / 100,
            sizeOnDiskGB: it.used ? Math.round((it.used / 1073741824) * 100) / 100 : undefined,
            attachedTo: it.vmid ? [`VM ${it.vmid}`] : [],
            node,
            storage: s.storage
          })
        }
      }
    }
    return res
  }

  async disk(op: DiskOperation): Promise<void> {
    if (op.op === 'resize') {
      const vmid = op.disk.attachedTo?.[0]?.replace('VM ', '')
      if (!vmid || !op.disk.node) throw new AppError('INVALID', trMain('Disque non attaché : redimensionnement impossible'))
      const cfg = await this.request<Record<string, string>>('GET', `/nodes/${op.disk.node}/qemu/${vmid}/config`)
      const slot = Object.entries(cfg).find(([, v]) => String(v).startsWith(op.disk.path))?.[0]
      if (!slot) throw new AppError('NOT_FOUND', trMain('Emplacement du disque introuvable dans la configuration'))
      await this.request('PUT', `/nodes/${op.disk.node}/qemu/${vmid}/resize`, { disk: slot, size: `${op.sizeGB}G` })
      return
    }
    if (op.op === 'delete') {
      if (op.disk.attachedTo?.length) throw new AppError('IN_USE', trMain('Le disque est attaché à une machine virtuelle'))
      await this.request('DELETE', `/nodes/${op.disk.node}/storage/${op.disk.storage}/content/${encodeURIComponent(op.disk.path)}`)
      return
    }
    throw new AppError('UNSUPPORTED', trMain('Opération non prise en charge pour Proxmox (utilisez l’interface Proxmox)'))
  }
}
