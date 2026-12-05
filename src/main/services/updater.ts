import { app } from 'electron'
import type { UpdateState } from '@shared/types'

/**
 * Mises à jour manuelles : rien n'est vérifié ni téléchargé sans action de l'utilisateur.
 * Utilise electron-updater (publication GitHub configurée dans electron-builder.yml).
 */
export class Updater {
  private state: UpdateState = { status: 'idle' }
  private updater: typeof import('electron-updater').autoUpdater | null = null

  constructor(private emit: (s: UpdateState) => void) {}

  private set(s: UpdateState): void {
    this.state = s
    this.emit(s)
  }

  private async get(): Promise<typeof import('electron-updater').autoUpdater> {
    if (this.updater) return this.updater
    const { autoUpdater } = await import('electron-updater')
    autoUpdater.autoDownload = false
    autoUpdater.autoInstallOnAppQuit = false
    autoUpdater.on('update-available', (i) => this.set({ status: 'available', version: i.version }))
    autoUpdater.on('update-not-available', () => this.set({ status: 'none' }))
    autoUpdater.on('download-progress', (p) => this.set({ ...this.state, status: 'downloading', progress: Math.round(p.percent) }))
    autoUpdater.on('update-downloaded', (i) => this.set({ status: 'ready', version: i.version }))
    autoUpdater.on('error', (e) => this.set({ status: 'error', error: e.message }))
    this.updater = autoUpdater
    return autoUpdater
  }

  current(): UpdateState {
    return this.state
  }

  async check(): Promise<UpdateState> {
    if (!app.isPackaged) {
      this.set({ status: 'error', error: 'Vérification disponible uniquement dans la version installée' })
      return this.state
    }
    this.set({ status: 'checking' })
    try {
      await (await this.get()).checkForUpdates()
    } catch (e) {
      this.set({ status: 'error', error: (e as Error).message })
    }
    return this.state
  }

  async download(): Promise<void> {
    this.set({ ...this.state, status: 'downloading', progress: 0 })
    await (await this.get()).downloadUpdate()
  }

  async install(): Promise<void> {
    ;(await this.get()).quitAndInstall()
  }
}
