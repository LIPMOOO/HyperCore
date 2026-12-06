import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import net from 'node:net'
import type { ServerEntry, ServerStatus } from '@shared/types'
import { launchDetached, run } from './exec'
import { AppError, type ProfileService } from './profiles'
import type { SshService } from './ssh'
import { trMain } from '@shared/i18n'

/** Test de connexion TCP : renvoie la latence en ms ou null. */
export function tcpProbe(host: string, port: number, timeoutMs = 2500): Promise<number | null> {
  return new Promise((resolve) => {
    const start = performance.now()
    const sock = net.connect({ host, port })
    const done = (v: number | null): void => {
      sock.removeAllListeners()
      sock.destroy()
      resolve(v)
    }
    sock.setTimeout(timeoutMs, () => done(null))
    sock.once('connect', () => done(Math.round(performance.now() - start)))
    sock.once('error', () => done(null))
  })
}

/** Commande d'informations système, adaptée à l'OS du serveur. */
const LINUX_INFO =
  'echo "@@os"; (. /etc/os-release 2>/dev/null && echo "$PRETTY_NAME") || uname -sr; echo "@@up"; uptime -p 2>/dev/null || uptime; echo "@@load"; cut -d" " -f1-3 /proc/loadavg 2>/dev/null; echo "@@mem"; free -m 2>/dev/null | awk \'/Mem:/ {printf "%d / %d Mo", $3, $2}\'; echo; echo "@@disk"; df -h / 2>/dev/null | awk \'NR==2 {print $3 " / " $2 " (" $5 ")"}\''
const WINDOWS_INFO =
  'powershell -NoProfile -Command "$o=Get-CimInstance Win32_OperatingSystem; \'@@os\'; $o.Caption; \'@@up\'; ((Get-Date)-$o.LastBootUpTime).ToString(\'d\\\\.hh\\\\:mm\'); \'@@load\'; (Get-CimInstance Win32_Processor | Measure-Object LoadPercentage -Average).Average; \'@@mem\'; \'{0} / {1} Mo\' -f [int](($o.TotalVisibleMemorySize-$o.FreePhysicalMemory)/1024),[int]($o.TotalVisibleMemorySize/1024); \'@@disk\'; $d=Get-CimInstance Win32_LogicalDisk -Filter \\"DeviceID=\'C:\'\\"; \'{0:N0} / {1:N0} Go\' -f (($d.Size-$d.FreeSpace)/1GB),($d.Size/1GB)"'

export function parseInfo(out: string): NonNullable<ServerStatus['info']> {
  const sections: Record<string, string> = {}
  let cur = ''
  for (const line of out.split(/\r?\n/)) {
    const m = /^@@(\w+)/.exec(line.trim())
    if (m) {
      cur = m[1]
      sections[cur] = ''
    } else if (cur && line.trim()) sections[cur] += (sections[cur] ? ' ' : '') + line.trim()
  }
  return { os: sections.os, uptime: sections.up, load: sections.load, memory: sections.mem, disk: sections.disk }
}

export class ServerService {
  constructor(
    private profiles: ProfileService,
    private ssh: SshService
  ) {}

  async check(server: ServerEntry, withInfo: boolean): Promise<ServerStatus> {
    const ports: Record<number, boolean> = {}
    const probes: Promise<void>[] = []
    let latency: number | undefined
    const probe = (port: number): Promise<void> =>
      tcpProbe(server.host, port).then((ms) => {
        ports[port] = ms !== null
        if (ms !== null && (latency === undefined || ms < latency)) latency = ms
      })
    if (server.ssh) probes.push(probe(server.sshPort))
    if (server.rdp) probes.push(probe(server.rdpPort))
    if (!server.ssh && !server.rdp) probes.push(probe(22))
    await Promise.all(probes)
    const status: ServerStatus = { id: server.id, reachable: Object.values(ports).some(Boolean), latencyMs: latency, checkedAt: Date.now(), ports }
    if (withInfo && server.ssh && ports[server.sshPort]) {
      try {
        const r = await this.ssh.exec(server, server.os === 'windows' ? WINDOWS_INFO : LINUX_INFO, 20_000)
        status.info = parseInfo(r.stdout)
      } catch {
        /* informations indisponibles */
      }
    }
    return status
  }

  async checkAll(servers: ServerEntry[], withInfo: boolean): Promise<ServerStatus[]> {
    return Promise.all(servers.map((s) => this.check(s, withInfo)))
  }

  async setCredentials(serverId: string, password?: string, passphrase?: string): Promise<void> {
    if (password !== undefined) await this.profiles.setSecret(`server:${serverId}:password`, password)
    if (passphrase !== undefined) await this.profiles.setSecret(`server:${serverId}:passphrase`, passphrase)
  }

  /**
   * Ouvre une session Bureau à distance via le client Windows (mstsc).
   * Le mot de passe éventuel est transmis au gestionnaire d'identifiants Windows (cmdkey).
   */
  async openRdp(server: ServerEntry, opts: { fullscreen: boolean; width?: number; height?: number }): Promise<void> {
    if (process.platform !== 'win32') {
      const r = await run('xfreerdp', ['--version'], { timeoutMs: 3000 }).catch(() => null)
      if (!r) throw new AppError('UNSUPPORTED', trMain('Le Bureau à distance nécessite Windows (mstsc) ou xfreerdp'))
      launchDetached('xfreerdp', [`/v:${server.host}:${server.rdpPort}`, `/u:${server.username}`, opts.fullscreen ? '/f' : '/dynamic-resolution'])
      return
    }
    const password = this.profiles.getSecret(`server:${server.id}:password`)
    if (password) {
      await run('cmdkey', [`/generic:TERMSRV/${server.host}`, `/user:${server.username}`, `/pass:${password}`], { timeoutMs: 10_000 })
    }
    const lines = [
      `full address:s:${server.host}:${server.rdpPort}`,
      `username:s:${server.username}`,
      `screen mode id:i:${opts.fullscreen ? 2 : 1}`,
      ...(opts.width && opts.height && !opts.fullscreen ? [`desktopwidth:i:${opts.width}`, `desktopheight:i:${opts.height}`] : []),
      'smart sizing:i:1',
      'dynamic resolution:i:1',
      `prompt for credentials:i:${password ? 0 : 1}`,
      'authentication level:i:2',
      'redirectclipboard:i:1',
      'audiomode:i:0'
    ]
    const dir = join(tmpdir(), 'hypercore-rdp')
    await fs.mkdir(dir, { recursive: true })
    const file = join(dir, `${server.id}.rdp`)
    await fs.writeFile(file, lines.join('\r\n'), 'utf8')
    launchDetached('mstsc', [file])
  }
}
