import { promises as fs } from 'node:fs'
import { join, sep } from 'node:path'
import type { BackupDestinationInfo, BackupInfo, RestoreResult } from '@shared/types'
import { decrypt } from './crypto'
import { dirSize, exists } from './fsutil'
import { AppError, type ProfileService } from './profiles'
import { trMain } from '@shared/i18n'

const PREFIX = 'hypercore-backup-'
/** Dossiers du profil reconstruits automatiquement : ni sauvegardés, ni écrasés à la restauration. */
const REGENERABLE = ['covers']
const CHECK_EVERY_MS = 10 * 60 * 1000

export interface BackupSchedule {
  enabled: boolean
  destination: string
  intervalHours: number
  lastBackupAt?: number
}

/** Vrai si une sauvegarde planifiée est due (jamais faite, ou intervalle écoulé). */
export function backupDue(s: BackupSchedule, now = Date.now()): boolean {
  if (!s.enabled || !s.destination || !(s.intervalHours > 0)) return false
  return !s.lastBackupAt || now - s.lastBackupAt >= s.intervalHours * 3600 * 1000
}

/**
 * Sauvegardes du profil courant : copie horodatée du dossier du profil
 * (paramètres, notes, fiches, coffre-fort chiffré, PDF…).
 */
export class BackupService {
  private timer: NodeJS.Timeout | null = null
  private first: NodeJS.Timeout | null = null
  private running = false

  constructor(private profiles: ProfileService) {}

  private root(destination: string): string {
    const p = this.profiles.current()
    if (!p) throw new AppError('LOCKED_SESSION', trMain('Aucun profil connecté'))
    if (!destination) throw new AppError('INVALID', trMain('Choisissez un dossier de destination'))
    return join(destination, `HYPERCORE-${p.name.replace(/[^\w-]/g, '_')}`)
  }

  private path(destination: string, name: string): string {
    if (!name.startsWith(PREFIX) || /[\\/]|\.\./.test(name)) throw new AppError('INVALID', trMain('Sauvegarde invalide'))
    return join(this.root(destination), name)
  }

  private keep(src: string, base: string): boolean {
    if (src.endsWith('.tmp')) return false
    const rel = src.slice(base.length + 1)
    return !REGENERABLE.some((d) => rel === d || rel.startsWith(d + sep))
  }

  async create(destination: string, keep: number): Promise<BackupInfo> {
    const root = this.root(destination)
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
    const name = `${PREFIX}${stamp}`
    const target = join(root, name)
    const partial = `${target}.partial`
    const dir = this.profiles.dir
    await fs.mkdir(root, { recursive: true })
    // Copie dans un dossier temporaire puis renommage : une sauvegarde interrompue n'apparaît jamais comme valide.
    await fs.rm(partial, { recursive: true, force: true })
    try {
      await fs.cp(dir, partial, { recursive: true, filter: (src) => src === dir || this.keep(src, dir) })
      await fs.rename(partial, target)
    } catch (e) {
      await fs.rm(partial, { recursive: true, force: true })
      throw new AppError('BACKUP', `Sauvegarde impossible : ${(e as Error).message}`)
    }
    await this.prune(destination, keep)
    return { name, path: target, createdAt: Date.now(), sizeBytes: await dirSize(target) }
  }

  async list(destination: string): Promise<BackupInfo[]> {
    if (!destination) return []
    const root = this.root(destination)
    let names: string[] = []
    try {
      names = (await fs.readdir(root)).filter((n) => n.startsWith(PREFIX) && !n.endsWith('.partial'))
    } catch {
      return []
    }
    const res: BackupInfo[] = []
    for (const name of names) {
      const st = await fs.stat(join(root, name)).catch(() => null)
      if (st?.isDirectory()) res.push({ name, path: join(root, name), createdAt: stampTime(name) ?? st.mtimeMs, sizeBytes: await dirSize(join(root, name)) })
    }
    return res.sort((a, b) => b.createdAt - a.createdAt)
  }

  async remove(destination: string, name: string): Promise<void> {
    await fs.rm(this.path(destination, name), { recursive: true, force: true })
  }

  /** Espace libre de la destination et dossier racine des sauvegardes. */
  async destinationInfo(destination: string): Promise<BackupDestinationInfo> {
    if (!destination) return { root: '', reachable: false }
    const root = this.root(destination)
    try {
      const st = await fs.statfs(destination)
      return { root, reachable: true, freeBytes: st.bavail * st.bsize, totalBytes: st.blocks * st.bsize }
    } catch {
      return { root, reachable: false }
    }
  }

  private async prune(destination: string, keep: number): Promise<void> {
    const list = await this.list(destination)
    for (const b of list.slice(Math.max(1, keep))) await fs.rm(b.path, { recursive: true, force: true })
  }

  private get asideDir(): string {
    return `${this.profiles.dir}.before-restore`
  }

  async canUndoRestore(): Promise<number | null> {
    const st = await fs.stat(this.asideDir).catch(() => null)
    return st ? st.mtimeMs : null
  }

  /**
   * Restaure une sauvegarde. L'état actuel est d'abord mis de côté (annulable).
   * Si le coffre-fort sauvegardé a été chiffré avec un ancien mot de passe, on garde le coffre actuel
   * plutôt que de refuser toute la restauration.
   */
  async restore(destination: string, name: string): Promise<RestoreResult> {
    const src = this.path(destination, name)
    if (!(await exists(src))) throw new AppError('NOT_FOUND', trMain('Sauvegarde introuvable'))
    return this.replaceProfileWith(src, true)
  }

  /** Revient à l'état d'avant la dernière restauration. */
  async undoRestore(): Promise<RestoreResult> {
    const aside = this.asideDir
    if (!(await exists(aside))) throw new AppError('NOT_FOUND', trMain('Aucune restauration à annuler'))
    const tmp = `${aside}.undo`
    await fs.rm(tmp, { recursive: true, force: true })
    await fs.rename(aside, tmp)
    try {
      return await this.replaceProfileWith(tmp, false)
    } finally {
      await fs.rm(tmp, { recursive: true, force: true })
    }
  }

  private async replaceProfileWith(src: string, keepAside: boolean): Promise<RestoreResult> {
    const dir = this.profiles.dir
    const aside = this.asideDir
    const work = `${dir}.restoring`
    await fs.rm(work, { recursive: true, force: true })
    await fs.cp(src, work, { recursive: true, filter: (p) => p === src || this.keep(p, src) })

    // Les pochettes et autres caches restent ceux d'aujourd'hui.
    for (const d of REGENERABLE) {
      if (await exists(join(dir, d))) await fs.cp(join(dir, d), join(work, d), { recursive: true })
    }
    let vaultKept = false
    if (!(await this.vaultReadable(join(work, 'vault.enc')))) {
      vaultKept = true
      if (await exists(join(dir, 'vault.enc'))) await fs.copyFile(join(dir, 'vault.enc'), join(work, 'vault.enc'))
    }

    if (keepAside) {
      await fs.rm(aside, { recursive: true, force: true })
      await fs.cp(dir, aside, { recursive: true })
    }
    const old = `${dir}.old`
    await fs.rm(old, { recursive: true, force: true })
    await fs.rename(dir, old)
    try {
      await fs.rename(work, dir)
      await this.profiles.reloadVault()
    } catch (e) {
      await fs.rm(dir, { recursive: true, force: true }).catch(() => undefined)
      await fs.rename(old, dir)
      await this.profiles.reloadVault().catch(() => undefined)
      throw e
    }
    await fs.rm(old, { recursive: true, force: true })
    return { vaultKept }
  }

  private async vaultReadable(file: string): Promise<boolean> {
    try {
      JSON.parse(decrypt(this.profiles.sessionKey, await fs.readFile(file)).toString('utf8'))
      return true
    } catch {
      return false
    }
  }

  /** Vérifie régulièrement si une sauvegarde est due : fonctionne même si l'application est souvent fermée. */
  schedule(get: () => BackupSchedule, run: () => Promise<void>): void {
    this.stop()
    const tick = async (): Promise<void> => {
      if (this.running || !backupDue(get())) return
      this.running = true
      try {
        await run()
      } finally {
        this.running = false
      }
    }
    this.first = setTimeout(() => void tick(), 60_000)
    this.timer = setInterval(() => void tick(), CHECK_EVERY_MS)
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer)
    if (this.first) clearTimeout(this.first)
    this.timer = null
    this.first = null
  }
}

function stampTime(name: string): number | null {
  const m = /^hypercore-backup-(\d{4}-\d{2}-\d{2})T(\d{2})-(\d{2})-(\d{2})$/.exec(name)
  if (!m) return null
  const t = Date.parse(`${m[1]}T${m[2]}:${m[3]}:${m[4]}Z`)
  return Number.isNaN(t) ? null : t
}
