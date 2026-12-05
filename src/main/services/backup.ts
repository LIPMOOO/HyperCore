import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import type { BackupInfo } from '@shared/types'
import { dirSize } from './fsutil'
import { AppError, type ProfileService } from './profiles'

const PREFIX = 'hypercore-backup-'

/**
 * Sauvegardes du profil courant : copie horodatée du dossier du profil
 * (paramètres, notes, fiches, coffre-fort chiffré, PDF…).
 */
export class BackupService {
  private timer: NodeJS.Timeout | null = null

  constructor(private profiles: ProfileService) {}

  private root(destination: string): string {
    const p = this.profiles.current()
    if (!p) throw new AppError('LOCKED_SESSION', 'Aucun profil connecté')
    if (!destination) throw new AppError('INVALID', 'Choisissez un dossier de destination')
    return join(destination, `HYPERCORE-${p.name.replace(/[^\w-]/g, '_')}`)
  }

  async create(destination: string, keep: number): Promise<BackupInfo> {
    const root = this.root(destination)
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
    const target = join(root, `${PREFIX}${stamp}`)
    await fs.mkdir(root, { recursive: true })
    await fs.cp(this.profiles.dir, target, { recursive: true, filter: (src) => !src.endsWith('.tmp') })
    await this.prune(destination, keep)
    return { name: `${PREFIX}${stamp}`, path: target, createdAt: Date.now(), sizeBytes: await dirSize(target) }
  }

  async list(destination: string): Promise<BackupInfo[]> {
    if (!destination) return []
    const root = this.root(destination)
    let names: string[] = []
    try {
      names = (await fs.readdir(root)).filter((n) => n.startsWith(PREFIX))
    } catch {
      return []
    }
    const res: BackupInfo[] = []
    for (const name of names) {
      const st = await fs.stat(join(root, name)).catch(() => null)
      if (st) res.push({ name, path: join(root, name), createdAt: st.mtimeMs, sizeBytes: await dirSize(join(root, name)) })
    }
    return res.sort((a, b) => b.createdAt - a.createdAt)
  }

  private async prune(destination: string, keep: number): Promise<void> {
    const list = await this.list(destination)
    for (const b of list.slice(Math.max(1, keep))) await fs.rm(b.path, { recursive: true, force: true })
  }

  /** Restaure une sauvegarde : le contenu actuel est d'abord mis de côté. */
  async restore(destination: string, name: string): Promise<void> {
    if (!name.startsWith(PREFIX) || /[\\/]/.test(name)) throw new AppError('INVALID', 'Sauvegarde invalide')
    const src = join(this.root(destination), name)
    const dir = this.profiles.dir
    const aside = `${dir}.before-restore`
    await fs.rm(aside, { recursive: true, force: true })
    await fs.cp(dir, aside, { recursive: true })
    try {
      await fs.rm(dir, { recursive: true, force: true })
      await fs.cp(src, dir, { recursive: true })
      await this.profiles.reloadVault()
    } catch (e) {
      await fs.rm(dir, { recursive: true, force: true })
      await fs.cp(aside, dir, { recursive: true })
      await this.profiles.reloadVault().catch(() => undefined)
      throw e
    }
  }

  schedule(enabled: boolean, intervalHours: number, run: () => void): void {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
    if (enabled && intervalHours > 0) this.timer = setInterval(run, intervalHours * 3600 * 1000)
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
  }
}
