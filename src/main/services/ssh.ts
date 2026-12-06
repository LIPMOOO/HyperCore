import { promises as fs } from 'node:fs'
import { createHash } from 'node:crypto'
import { Client, type ClientChannel, type ConnectConfig } from 'ssh2'
import type { ExecResult, ServerEntry } from '@shared/types'
import { AppError, type ProfileService } from './profiles'
import { uid } from './ids'
import { trMain } from '@shared/i18n'

interface Session {
  id: string
  serverId: string
  client: Client
  stream?: ClientChannel
}

export interface SshEvents {
  data(sessionId: string, data: string): void
  closed(sessionId: string, reason?: string): void
}

/**
 * Sessions SSH (terminal interactif et exécution de commandes) via ssh2.
 * Vérification des clés d'hôte par « confiance à la première connexion » :
 * une empreinte modifiée bloque la connexion jusqu'à validation explicite.
 */
export class SshService {
  private sessions = new Map<string, Session>()

  constructor(
    private profiles: ProfileService,
    private events: SshEvents
  ) {}

  private async knownHosts(): Promise<Record<string, string>> {
    return this.profiles.get<Record<string, string>>('knownHosts', {})
  }

  async trustHost(host: string, port: number, fingerprint: string): Promise<void> {
    const kh = { ...(await this.knownHosts()), [`${host}:${port}`]: fingerprint }
    await this.profiles.set('knownHosts', kh)
  }

  private async config(server: ServerEntry): Promise<ConnectConfig & { verify: { mismatch?: string; fresh?: string } }> {
    const kh = await this.knownHosts()
    const hostKey = `${server.host}:${server.sshPort}`
    const verify: { mismatch?: string; fresh?: string } = {}
    const cfg: ConnectConfig & { verify: typeof verify } = {
      host: server.host,
      port: server.sshPort || 22,
      username: server.username,
      readyTimeout: 15_000,
      keepaliveInterval: 20_000,
      verify,
      hostVerifier: (key: Buffer) => {
        const fp = 'SHA256:' + createHash('sha256').update(key).digest('base64').replace(/=+$/, '')
        const known = kh[hostKey]
        if (!known) {
          verify.fresh = fp
          return true
        }
        if (known !== fp) {
          verify.mismatch = fp
          return false
        }
        return true
      }
    }
    const secret = this.profiles.getSecret(`server:${server.id}:password`)
    if (server.authMethod === 'key') {
      if (!server.keyPath) throw new AppError('NO_KEY', trMain('Aucune clé privée configurée'))
      cfg.privateKey = await fs.readFile(server.keyPath)
      const pass = this.profiles.getSecret(`server:${server.id}:passphrase`)
      if (pass) cfg.passphrase = pass
    } else {
      if (!secret) throw new AppError('NO_CREDENTIALS', trMain('Aucun mot de passe enregistré pour ce serveur'))
      cfg.password = secret
      cfg.tryKeyboard = true
    }
    return cfg
  }

  private connect(server: ServerEntry): Promise<Client> {
    return this.config(server).then(
      (cfg) =>
        new Promise<Client>((resolve, reject) => {
          const client = new Client()
          client.on('keyboard-interactive', (_n, _i, _l, prompts, finish) => finish(prompts.map(() => cfg.password ?? '')))
          client.once('ready', async () => {
            if (cfg.verify.fresh) await this.trustHost(server.host, server.sshPort, cfg.verify.fresh)
            resolve(client)
          })
          client.once('error', (err) => {
            if (cfg.verify.mismatch) {
              reject(
                new AppError(
                  'HOSTKEY_MISMATCH',
                  `${trMain('La clé de l’hôte {host} a changé (nouvelle empreinte {fp}). Vérifiez le serveur avant de lui faire confiance.', { host: server.host, fp: cfg.verify.mismatch })}|${cfg.verify.mismatch}`
                )
              )
            } else if (/authentication/i.test(err.message)) reject(new AppError('AUTH', trMain('Authentification SSH refusée')))
            else reject(new AppError('SSH', err.message))
          })
          const { verify: _v, ...connectCfg } = cfg
          client.connect(connectCfg)
        })
    )
  }

  async open(server: ServerEntry, cols: number, rows: number): Promise<string> {
    const client = await this.connect(server)
    const id = uid()
    const session: Session = { id, serverId: server.id, client }
    this.sessions.set(id, session)
    await new Promise<void>((resolve, reject) => {
      client.shell({ term: 'xterm-256color', cols, rows }, (err, stream) => {
        if (err) {
          reject(new AppError('SSH', err.message))
          return
        }
        session.stream = stream
        stream.on('data', (d: Buffer) => this.events.data(id, d.toString('utf8')))
        stream.stderr.on('data', (d: Buffer) => this.events.data(id, d.toString('utf8')))
        stream.on('close', () => this.close(id, trMain('Session terminée')))
        resolve()
      })
    })
    client.on('close', () => this.close(id, trMain('Connexion fermée')))
    return id
  }

  write(id: string, data: string): void {
    this.sessions.get(id)?.stream?.write(data)
  }

  resize(id: string, cols: number, rows: number): void {
    this.sessions.get(id)?.stream?.setWindow(rows, cols, 0, 0)
  }

  close(id: string, reason?: string): void {
    const s = this.sessions.get(id)
    if (!s) return
    this.sessions.delete(id)
    try {
      s.stream?.end()
      s.client.end()
    } catch {
      /* déjà fermé */
    }
    this.events.closed(id, reason)
  }

  closeAll(): void {
    for (const id of [...this.sessions.keys()]) this.close(id)
  }

  async exec(server: ServerEntry, command: string, timeoutMs = 60_000): Promise<ExecResult> {
    const client = await this.connect(server)
    try {
      return await new Promise<ExecResult>((resolve, reject) => {
        const timer = setTimeout(() => reject(new AppError('TIMEOUT', trMain('Délai d’exécution dépassé'))), timeoutMs)
        client.exec(command, (err, stream) => {
          if (err) {
            clearTimeout(timer)
            reject(new AppError('SSH', err.message))
            return
          }
          let stdout = ''
          let stderr = ''
          stream.on('data', (d: Buffer) => (stdout += d.toString('utf8')))
          stream.stderr.on('data', (d: Buffer) => (stderr += d.toString('utf8')))
          stream.on('close', (code: number | null) => {
            clearTimeout(timer)
            resolve({ code, stdout, stderr })
          })
        })
      })
    } finally {
      client.end()
    }
  }
}
