import { promises as dns } from 'node:dns'
import dgram from 'node:dgram'
import os from 'node:os'
import type { NetDevice, NetDeviceStatus, ScanResult } from '@shared/types'
import { run } from './exec'
import { AppError } from './profiles'
import { tcpProbe } from './servers'
import { trMain } from '@shared/i18n'

const isWin = process.platform === 'win32'
const HOST_RE = /^[a-zA-Z0-9.\-:_%]{1,253}$/

export function assertHost(host: string): void {
  if (!HOST_RE.test(host) || host.startsWith('-')) throw new AppError('INVALID', trMain('Hôte invalide : {host}', { host }))
}

/** Extrait la latence de la sortie de ping (Windows FR/EN, Linux, macOS). */
export function parsePingTime(out: string): number | null {
  const m = /(?:time|temps|zeit|tiempo)\s*[=<]\s*([\d.,]+)\s*ms/i.exec(out)
  if (m) return Math.max(1, Math.round(parseFloat(m[1].replace(',', '.'))))
  return null
}

let pingAvailable: boolean | null = null

/** Ping ICMP via la commande système, avec repli TCP (80/443/22) si ping est indisponible. */
export async function ping(host: string, timeoutMs = 1500): Promise<number | null> {
  assertHost(host)
  if (pingAvailable !== false) {
    const args = isWin ? ['-n', '1', '-w', String(timeoutMs), host] : ['-c', '1', '-W', String(Math.ceil(timeoutMs / 1000)), host]
    try {
      const r = await run('ping', args, { timeoutMs: timeoutMs + 2000 })
      pingAvailable = true
      // Sous Windows, « Impossible de joindre l'hôte » renvoie parfois 0 : on se fie à la présence d'un temps.
      return parsePingTime(r.stdout)
    } catch (e) {
      if ((e as AppError).code === 'NOT_INSTALLED') pingAvailable = false
      else return null
    }
  }
  for (const port of [443, 80, 22]) {
    const ms = await tcpProbe(host, port, timeoutMs)
    if (ms !== null) return ms
  }
  return null
}

export function* hostsInCidr(cidr: string): Generator<string> {
  const m = /^(\d+)\.(\d+)\.(\d+)\.(\d+)\/(\d+)$/.exec(cidr.trim())
  if (!m) throw new AppError('INVALID', trMain('Plage invalide (ex. 192.168.1.0/24)'))
  const bits = Number(m[5])
  if (bits < 22 || bits > 30) throw new AppError('INVALID', trMain('Le masque doit être compris entre /22 et /30'))
  const ip = m.slice(1, 5).reduce((a, o) => (a << 8) + Number(o), 0) >>> 0
  const mask = (0xffffffff << (32 - bits)) >>> 0
  const net = ip & mask
  const count = 2 ** (32 - bits)
  for (let i = 1; i < count - 1; i++) {
    const v = (net + i) >>> 0
    yield [v >>> 24, (v >>> 16) & 255, (v >>> 8) & 255, v & 255].join('.')
  }
}

/** Table ARP locale → adresses MAC. */
export function parseArp(out: string): Record<string, string> {
  const res: Record<string, string> = {}
  for (const line of out.split(/\r?\n/)) {
    const m = /(\d+\.\d+\.\d+\.\d+)\D+?(([0-9a-f]{2}[:-]){5}[0-9a-f]{2})/i.exec(line)
    if (m) res[m[1]] = m[2].replace(/-/g, ':').toLowerCase()
  }
  return res
}

export function localSubnets(): string[] {
  const res: string[] = []
  for (const list of Object.values(os.networkInterfaces())) {
    for (const a of list ?? []) {
      if (a.family === 'IPv4' && !a.internal && a.cidr) {
        const [ip] = a.cidr.split('/')
        res.push(`${ip.split('.').slice(0, 3).join('.')}.0/24`)
      }
    }
  }
  return [...new Set(res)]
}

export async function scan(cidr: string, onProgress: (done: number, total: number) => void): Promise<ScanResult[]> {
  const hosts = [...hostsInCidr(cidr)]
  const found: ScanResult[] = []
  let done = 0
  let idx = 0
  const worker = async (): Promise<void> => {
    while (idx < hosts.length) {
      const h = hosts[idx++]
      const ms = await ping(h, 800)
      if (ms !== null) found.push({ host: h, latencyMs: ms })
      done++
      if (done % 8 === 0 || done === hosts.length) onProgress(done, hosts.length)
    }
  }
  await Promise.all(Array.from({ length: 48 }, worker))
  const arp = await run('arp', ['-a'], { timeoutMs: 5000 })
    .then((r) => parseArp(r.stdout))
    .catch(() => ({}) as Record<string, string>)
  await Promise.all(
    found.map(async (f) => {
      f.mac = arp[f.host]
      f.hostname = await Promise.race([
        dns
          .reverse(f.host)
          .then((n) => n[0])
          .catch(() => undefined),
        new Promise<undefined>((r) => setTimeout(() => r(undefined), 1500))
      ])
    })
  )
  return found.sort((a, b) => a.host.localeCompare(b.host, undefined, { numeric: true }))
}

export async function traceroute(host: string): Promise<string> {
  assertHost(host)
  const r = isWin
    ? await run('tracert', ['-d', '-h', '20', '-w', '600', host], { timeoutMs: 90_000 })
    : await run('traceroute', ['-n', '-m', '20', '-w', '1', host], { timeoutMs: 90_000 }).catch(() =>
        run('tracepath', ['-n', host], { timeoutMs: 90_000 })
      )
  return (r.stdout || r.stderr).trim()
}

export async function pingTool(host: string, count = 4): Promise<string> {
  assertHost(host)
  const lines: string[] = []
  for (let i = 0; i < count; i++) {
    const ms = await ping(host)
    lines.push(ms === null ? `#${i + 1}  ${host} : ${trMain('pas de réponse')}` : `#${i + 1}  ${host} : ${ms} ms`)
  }
  return lines.join('\n')
}

export async function dnsLookup(name: string): Promise<string> {
  assertHost(name)
  const out: string[] = []
  const tryRes = async (label: string, fn: () => Promise<unknown>): Promise<void> => {
    try {
      const v = await fn()
      const arr = Array.isArray(v) ? v : [v]
      if (arr.length) out.push(`${label.padEnd(6)} ${arr.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join('\n       ')}`)
    } catch {
      /* type absent */
    }
  }
  if (/^\d+\.\d+\.\d+\.\d+$/.test(name)) await tryRes('PTR', () => dns.reverse(name))
  else {
    await tryRes('A', () => dns.resolve4(name))
    await tryRes('AAAA', () => dns.resolve6(name))
    await tryRes('CNAME', () => dns.resolveCname(name))
    await tryRes('MX', () => dns.resolveMx(name))
    await tryRes('NS', () => dns.resolveNs(name))
    await tryRes('TXT', () => dns.resolveTxt(name).then((t) => t.map((x) => x.join(''))))
  }
  return out.length ? out.join('\n') : trMain('Aucun enregistrement trouvé')
}

export const COMMON_PORTS = [21, 22, 23, 25, 53, 80, 110, 135, 139, 143, 389, 443, 445, 636, 993, 995, 1433, 3306, 3389, 5432, 5900, 5985, 8006, 8080, 8443]

export async function portScan(host: string, ports: number[] = COMMON_PORTS): Promise<string> {
  assertHost(host)
  const res = await Promise.all(ports.map(async (p) => ({ p, ms: await tcpProbe(host, p, 1500) })))
  const open = res.filter((r) => r.ms !== null)
  return [
    trMain('{open} port(s) ouvert(s) sur {total} testés', { open: open.length, total: ports.length }),
    ...open.map((r) => `  ${String(r.p).padEnd(6)} ouvert  (${r.ms} ms)`)
  ].join('\n')
}

export function interfaces(): string {
  const out: string[] = []
  for (const [name, list] of Object.entries(os.networkInterfaces())) {
    out.push(name)
    for (const a of list ?? []) out.push(`   ${a.family.padEnd(5)} ${a.cidr ?? a.address}${a.mac && a.mac !== '00:00:00:00:00:00' ? `   MAC ${a.mac}` : ''}`)
  }
  return out.join('\n')
}

export function wakeOnLan(mac: string, broadcast = '255.255.255.255'): Promise<string> {
  const hex = mac.replace(/[^0-9a-f]/gi, '')
  if (hex.length !== 12) return Promise.reject(new AppError('INVALID', trMain('Adresse MAC invalide')))
  const macBuf = Buffer.from(hex, 'hex')
  const packet = Buffer.concat([Buffer.alloc(6, 0xff), ...Array.from({ length: 16 }, () => macBuf)])
  return new Promise((resolve, reject) => {
    const sock = dgram.createSocket('udp4')
    sock.once('error', (e) => {
      sock.close()
      reject(new AppError('NETWORK', e.message))
    })
    sock.bind(() => {
      sock.setBroadcast(true)
      sock.send(packet, 9, broadcast, (err) => {
        sock.close()
        if (err) reject(new AppError('NETWORK', err.message))
        else resolve(trMain('Paquet magique envoyé à {mac}', { mac }))
      })
    })
  })
}

/* ---------------- Surveillance périodique ---------------- */

export interface MonitorEvents {
  status(list: NetDeviceStatus[]): void
  transition(device: NetDevice, from: NetDeviceStatus['state'], to: NetDeviceStatus['state']): void
}

export class NetworkMonitor {
  private devices: NetDevice[] = []
  private statuses = new Map<string, NetDeviceStatus>()
  private timer: NodeJS.Timeout | null = null
  private running = false
  private intervalSec = 30

  constructor(private events: MonitorEvents) {}

  configure(devices: NetDevice[], intervalSec: number, enabled: boolean): void {
    this.devices = devices
    this.intervalSec = Math.max(5, intervalSec)
    for (const id of [...this.statuses.keys()]) if (!devices.some((d) => d.id === id)) this.statuses.delete(id)
    if (this.timer) clearInterval(this.timer)
    this.timer = null
    if (enabled) {
      this.timer = setInterval(() => void this.tick(), this.intervalSec * 1000)
      void this.tick()
    }
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
    this.devices = []
    this.statuses.clear()
  }

  current(): NetDeviceStatus[] {
    return [...this.statuses.values()]
  }

  /** Les appareils de démonstration simulent un état (un appareil tombe de temps en temps). */
  private async probe(d: NetDevice): Promise<number | null> {
    if (d.demo) {
      if (d.type === 'printer') return Math.random() < 0.25 ? null : 4
      return Math.round(1 + Math.random() * 12)
    }
    if (d.check === 'tcp' && d.port) return tcpProbe(d.host, d.port)
    return ping(d.host)
  }

  async tick(): Promise<void> {
    if (this.running) return
    this.running = true
    try {
      const targets = this.devices.filter((d) => d.check !== 'none' && d.host)
      await Promise.all(
        targets.map(async (d) => {
          let ms: number | null = null
          try {
            ms = await this.probe(d)
          } catch {
            ms = null
          }
          const prev = this.statuses.get(d.id)
          const state: NetDeviceStatus['state'] = ms === null ? 'down' : 'up'
          const now = Date.now()
          this.statuses.set(d.id, {
            id: d.id,
            state,
            latencyMs: ms ?? undefined,
            checkedAt: now,
            since: prev && prev.state === state ? prev.since : now
          })
          if (prev && prev.state !== state) this.events.transition(d, prev.state, state)
          else if (!prev && state === 'down') this.events.transition(d, 'unknown', 'down')
        })
      )
      this.events.status(this.current())
    } finally {
      this.running = false
    }
  }
}
