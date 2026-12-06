import { app } from 'electron'
import { join } from 'node:path'
import type { UpdatePrefs, UpdateState } from '@shared/types'
import { readJson, writeJson } from './fsutil'
import { trMain } from '@shared/i18n'

type AutoUpdater = typeof import('electron-updater').autoUpdater
type Info = { version: string; releaseNotes?: string | null | { version: string; note: string | null }[]; releaseDate?: string }

export const DEFAULT_UPDATE_PREFS: UpdatePrefs = { mode: 'notify', intervalHours: 6 }

export interface UpdaterHooks {
  state(s: UpdateState): void
  notify(level: 'info' | 'success' | 'warning' | 'error', title: string, message: string): void
  /** Copie de sécurité des données avant installation ; renvoie le chemin de la copie. */
  snapshot(version: string): Promise<string | null>
}

function notesToText(n: Info['releaseNotes']): string | undefined {
  if (!n) return undefined
  if (typeof n === 'string') return n
  return n.map((x) => `### ${x.version}\n\n${x.note ?? ''}`).join('\n\n')
}

/**
 * Mises à jour depuis les releases GitHub du projet (electron-updater).
 * - auto : vérifie périodiquement, télécharge en arrière-plan et installe à la fermeture de l'application ;
 * - notify : vérifie périodiquement et signale qu'une mise à jour est disponible ;
 * - manual : ne fait rien sans action de l'utilisateur.
 * Les données (profils, coffre, réglages) sont dans le dossier utilisateur, jamais touché par l'installateur ;
 * une copie de sécurité est en plus réalisée avant chaque installation.
 */
export class Updater {
  private state: UpdateState = { status: 'idle', currentVersion: app.getVersion() }
  private updater: AutoUpdater | null = null
  private prefs: UpdatePrefs = DEFAULT_UPDATE_PREFS
  private timer: NodeJS.Timeout | null = null
  private snapshotFor: string | null = null
  private manualCheck = false

  constructor(
    private prefsFile: string,
    private hooks: UpdaterHooks
  ) {}

  private set(patch: Partial<UpdateState>): void {
    this.state = { ...this.state, ...patch }
    this.hooks.state(this.state)
  }

  get supported(): boolean {
    return app.isPackaged && process.platform === 'win32'
  }

  async init(): Promise<void> {
    this.prefs = { ...DEFAULT_UPDATE_PREFS, ...(await readJson<Partial<UpdatePrefs>>(this.prefsFile, {})) }
    const last = await readJson<{ lastCheckAt?: number }>(this.prefsFile, {})
    if (last.lastCheckAt) this.state.lastCheckAt = last.lastCheckAt
    if (!this.supported) this.state.status = 'unsupported'
    this.schedule(15_000)
  }

  getPrefs(): UpdatePrefs {
    return this.prefs
  }

  async setPrefs(patch: Partial<UpdatePrefs>): Promise<UpdatePrefs> {
    const intervalHours = Math.min(168, Math.max(1, Math.round(patch.intervalHours ?? this.prefs.intervalHours)))
    const mode = patch.mode && ['auto', 'notify', 'manual'].includes(patch.mode) ? patch.mode : this.prefs.mode
    this.prefs = { ...this.prefs, ...patch, mode, intervalHours }
    await this.persist()
    if (this.updater) this.updater.autoInstallOnAppQuit = this.prefs.mode === 'auto'
    this.schedule(5_000)
    // Passage en automatique alors qu'une mise à jour attend : on la télécharge
    if (this.prefs.mode === 'auto' && this.state.status === 'available') void this.download().catch(() => undefined)
    return this.prefs
  }

  private async persist(): Promise<void> {
    await writeJson(this.prefsFile, { ...this.prefs, lastCheckAt: this.state.lastCheckAt })
  }

  private schedule(firstDelayMs: number): void {
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
    if (!this.supported || this.prefs.mode === 'manual') return
    const loop = (delay: number): void => {
      this.timer = setTimeout(() => {
        if (!['downloading', 'ready', 'checking'].includes(this.state.status)) void this.check(false)
        loop(this.prefs.intervalHours * 3_600_000)
      }, delay)
    }
    const due = (this.state.lastCheckAt ?? 0) + this.prefs.intervalHours * 3_600_000 - Date.now()
    loop(Math.max(firstDelayMs, Math.min(due, this.prefs.intervalHours * 3_600_000)))
  }

  private async get(): Promise<AutoUpdater> {
    if (this.updater) return this.updater
    const { autoUpdater } = await import('electron-updater')
    autoUpdater.autoDownload = false
    autoUpdater.autoInstallOnAppQuit = this.prefs.mode === 'auto'
    autoUpdater.allowDowngrade = false
    autoUpdater.on('update-available', (i: Info) => {
      const ignored = !this.manualCheck && this.prefs.skipVersion === i.version
      this.set({ status: ignored ? 'none' : 'available', version: i.version, releaseNotes: notesToText(i.releaseNotes), releaseDate: i.releaseDate, error: undefined })
      if (ignored) return
      if (this.prefs.mode === 'auto') void this.download().catch(() => undefined)
      else this.hooks.notify('info', trMain('Mise à jour disponible'), trMain('HYPERCORE Studio {version} est disponible.', { version: i.version }))
    })
    autoUpdater.on('update-not-available', () => this.set({ status: 'none', version: undefined, error: undefined }))
    autoUpdater.on('download-progress', (p) => this.set({ status: 'downloading', progress: Math.round(p.percent), speed: p.bytesPerSecond }))
    autoUpdater.on('update-downloaded', (i: Info) => {
      this.set({ status: 'ready', version: i.version, progress: 100 })
      void this.ensureSnapshot(i.version)
      this.hooks.notify(
        'success',
        trMain('Mise à jour prête'),
        this.prefs.mode === 'auto'
          ? trMain('La version {version} sera installée à la fermeture de l’application, ou dès maintenant si vous redémarrez.', { version: i.version })
          : trMain('La version {version} est téléchargée : redémarrez pour l’installer.', { version: i.version })
      )
    })
    autoUpdater.on('error', (e) => this.set({ status: 'error', error: e.message }))
    this.updater = autoUpdater
    return autoUpdater
  }

  current(): UpdateState {
    return this.state
  }

  async check(manual = true): Promise<UpdateState> {
    if (!this.supported) {
      this.set({ status: 'unsupported', error: undefined })
      return this.state
    }
    this.manualCheck = manual
    this.set({ status: 'checking', error: undefined })
    try {
      await (await this.get()).checkForUpdates()
    } catch (e) {
      this.set({ status: 'error', error: (e as Error).message })
    }
    this.set({ lastCheckAt: Date.now() })
    await this.persist()
    return this.state
  }

  async download(): Promise<void> {
    if (!this.supported) return
    this.set({ status: 'downloading', progress: 0 })
    await (await this.get()).downloadUpdate()
  }

  async skip(version: string): Promise<UpdatePrefs> {
    const prefs = await this.setPrefs({ skipVersion: version })
    this.set({ status: 'none' })
    return prefs
  }

  private async ensureSnapshot(version: string): Promise<void> {
    if (this.snapshotFor === version) return
    try {
      const path = await this.hooks.snapshot(version)
      this.snapshotFor = version
      if (path) this.set({ snapshot: path })
    } catch (e) {
      this.hooks.notify('warning', trMain('Copie de sécurité impossible'), (e as Error).message)
    }
  }

  /** Copie de sécurité des données puis installation silencieuse et redémarrage. */
  async install(): Promise<void> {
    if (this.state.status !== 'ready' || !this.state.version) throw new Error(trMain('Aucune mise à jour prête à installer'))
    await this.ensureSnapshot(this.state.version)
    ;(await this.get()).quitAndInstall(true, true)
  }

  stop(): void {
    if (this.timer) clearTimeout(this.timer)
  }
}

export const updatePrefsFile = (dataDir: string): string => join(dataDir, 'updates.json')
