import { app, BrowserWindow, dialog, ipcMain, Notification, protocol, shell, type IpcMainInvokeEvent } from 'electron'
import { createReadStream, promises as fs } from 'node:fs'
import { dirname, join } from 'node:path'
import { Readable } from 'node:stream'
import { mergeSettings } from '@shared/defaults'
import type { BackupInfo, IpcResult, NetDevice, NetLink, RestoreResult, ServerEntry, Settings, Tab, UpdatePrefs } from '@shared/types'
import { AcademyService } from './services/academy'
import { BackupService } from './services/backup'
import { HypervisorManager } from './services/hypervisors'
import { MusicService, mimeFor, searchRadios } from './services/music'
import * as netTools from './services/network'
import { NetworkMonitor } from './services/network'
import { AppError, ProfileService } from './services/profiles'
import { ServerService } from './services/servers'
import { SshService } from './services/ssh'
import { hostMetrics } from './services/system'
import { runMigrations, snapshotData } from './services/migrations'
import { Updater, updatePrefsFile } from './services/updater'
import { currentLanguage, setLanguage, trMain, type Lang } from '@shared/i18n'

/* ------------------------------------------------------------------ */
/* Initialisation                                                      */
/* ------------------------------------------------------------------ */

protocol.registerSchemesAsPrivileged([
  { scheme: 'hcmedia', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true } }
])

if (!app.requestSingleInstanceLock()) app.quit()

const DEV_URL = process.env.ELECTRON_RENDERER_URL
const dataDir = process.env.HYPERCORE_DATA_DIR || join(app.getPath('userData'), 'data')
const contentDir = app.isPackaged ? join(process.resourcesPath, 'content', 'academy') : join(app.getAppPath(), 'content', 'academy')

const windows = new Set<BrowserWindow>()
let mainWindow: BrowserWindow | null = null

const broadcast = (channel: string, ...args: unknown[]): void => {
  for (const w of windows) if (!w.isDestroyed()) w.webContents.send(channel, ...args)
}

const profiles = new ProfileService(dataDir)
const hv = new HypervisorManager(profiles)
const ssh = new SshService(profiles, {
  data: (id, data) => broadcast('ssh:data', id, data),
  closed: (id, reason) => broadcast('ssh:closed', id, reason)
})
const servers = new ServerService(profiles, ssh)
const music = new MusicService(profiles)
const academy = new AcademyService(contentDir, profiles)
const backups = new BackupService(profiles)
/** Copies de sécurité automatiques (avant mise à jour ou migration), hors du dossier de données. */
const safetyDir = join(dirname(dataDir), 'update-backups')
const updater = new Updater(updatePrefsFile(dataDir), {
  state: (s) => broadcast('update:state', s),
  notify: (level, title, message) => notify(level, title, message, 'update'),
  snapshot: (version) => snapshotData(dataDir, safetyDir, `avant-v${version}`)
})
let settings: Settings = mergeSettings(undefined)

function notify(level: 'info' | 'success' | 'warning' | 'error', title: string, message: string, source: string): void {
  broadcast('notify', { level, title, message, source })
  if (settings.nativeNotifications && Notification.isSupported()) {
    new Notification({ title: `HYPERCORE · ${title}`, body: message, silent: !settings.notificationSound }).show()
  }
}

const monitor = new NetworkMonitor({
  status: (list) => broadcast('net:status', list),
  transition: (d, _from, to) => {
    if (to === 'down') notify('error', trMain('Équipement injoignable'), trMain('{name} ({host}) ne répond plus', { name: d.name, host: d.host }), 'network')
    else if (to === 'up') notify('success', trMain('Équipement rétabli'), trMain('{name} ({host}) répond de nouveau', { name: d.name, host: d.host }), 'network')
  }
})

async function applySettings(s: Settings): Promise<void> {
  settings = s
  setLanguage(s.language)
  hv.configure(s)
  const net = await profiles.get<{ devices: NetDevice[]; links: NetLink[] }>('network', { devices: [], links: [] })
  monitor.configure(net.devices, s.network.monitorIntervalSec, s.network.monitoring)
  backups.schedule(() => settings.backup, () => runBackup(true).then(() => undefined))
}

/** Sauvegarde le profil et mémorise l'heure (dans les paramètres et auprès de l'interface). */
async function runBackup(auto: boolean): Promise<BackupInfo> {
  try {
    const info = await backups.create(settings.backup.destination, settings.backup.keep)
    const s = mergeSettings(await profiles.get<Partial<Settings>>('settings', {}))
    s.backup.lastBackupAt = info.createdAt
    await profiles.set('settings', s)
    broadcast('backup:done', info)
    if (auto) notify('success', trMain('Sauvegarde automatique'), trMain('Le profil a été sauvegardé'), 'backup')
    return info
  } catch (e) {
    if (auto) {
      // On repousse le prochain essai d'une heure pour ne pas réessayer toutes les 10 minutes.
      settings = { ...settings, backup: { ...settings.backup, lastBackupAt: Date.now() - Math.max(0, settings.backup.intervalHours - 1) * 3600_000 } }
      notify('error', trMain('Sauvegarde automatique'), (e as Error).message, 'backup')
    }
    throw e
  }
}

/** Après une restauration, tout ce qui vit en mémoire est rechargé depuis le disque. */
async function afterRestore(r: RestoreResult): Promise<RestoreResult> {
  await applySettings(mergeSettings(await profiles.get<Partial<Settings>>('settings', {})))
  await music.load()
  academy.invalidate()
  return r
}

profiles.on('login', async () => {
  await applySettings(mergeSettings(await profiles.get<Partial<Settings>>('settings', {})))
  await music.load()
  academy.invalidate()
})

profiles.on('logout', () => {
  ssh.closeAll()
  monitor.stop()
  backups.stop()
  music.unload()
  hv.configure({ ...mergeSettings(undefined), demoMode: false, hypervisors: { virtualbox: { enabled: false, startMode: 'gui' }, vmware: { enabled: false, startMode: 'gui' }, proxmox: [] } })
  broadcast('auth:locked')
})

profiles.on('change', async (key: string, value: unknown) => {
  if (key === 'settings') await applySettings(mergeSettings(value as Partial<Settings>))
  if (key === 'network') {
    const net = value as { devices: NetDevice[] }
    monitor.configure(net.devices ?? [], settings.network.monitorIntervalSec, settings.network.monitoring)
  }
})

/* ------------------------------------------------------------------ */
/* IPC                                                                 */
/* ------------------------------------------------------------------ */

function trustedSender(e: IpcMainInvokeEvent): boolean {
  const url = e.senderFrame?.url ?? ''
  return url.startsWith('file://') || (DEV_URL !== undefined && url.startsWith(DEV_URL))
}

function handle(channel: string, fn: (...args: any[]) => unknown, opts: { public?: boolean } = {}): void {
  ipcMain.handle(channel, async (e, ...args): Promise<IpcResult<unknown>> => {
    if (!trustedSender(e)) return { ok: false, error: trMain('Origine non autorisée'), code: 'FORBIDDEN' }
    try {
      if (!opts.public && !profiles.current()) throw new AppError('LOCKED_SESSION', trMain('Session verrouillée'))
      return { ok: true, data: await fn(...args) }
    } catch (err) {
      const ae = err as AppError
      return { ok: false, error: ae.message ?? String(err), code: ae.code ?? 'ERROR' }
    }
  })
}

async function serverById(id: string): Promise<ServerEntry> {
  const list = await profiles.get<ServerEntry[]>('servers', [])
  const s = list.find((x) => x.id === id)
  if (!s) throw new AppError('NOT_FOUND', trMain('Serveur introuvable'))
  return s
}

const SECRET_NAME = /^(server:[\w-]+:(password|passphrase)|proxmox:[\w-]+)$/

function registerIpc(): void {
  // Profils
  handle('auth:list', () => profiles.list(), { public: true })
  handle('auth:create', (name: string, password: string, color: string) => profiles.create(name, password, color), { public: true })
  handle('auth:login', (id: string, password: string) => profiles.login(id, password), { public: true })
  handle('auth:current', () => profiles.current(), { public: true })
  handle('auth:logout', () => profiles.logout(), { public: true })
  handle('auth:delete', (id: string, password: string) => profiles.remove(id, password), { public: true })
  handle('auth:changePassword', (o: string, n: string) => profiles.changePassword(o, n))
  handle('auth:rename', (name: string, color: string) => profiles.rename(name, color))

  // Stockage & coffre-fort
  handle('store:get', (key: string, fallback: unknown) => profiles.get(profiles.assertKey(key), fallback))
  handle('store:set', (key: string, value: unknown) => profiles.set(profiles.assertKey(key), value))
  handle('vault:set', (name: string, value: string) => {
    if (!SECRET_NAME.test(name)) throw new AppError('INVALID', trMain('Nom de secret invalide'))
    return profiles.setSecret(name, value)
  })
  handle('vault:has', (names: string[]) => profiles.hasSecrets(names.filter((n) => SECRET_NAME.test(n))))
  handle('vault:deletePrefix', (prefix: string) => {
    if (!/^(server:[\w-]+:|proxmox:[\w-]+)$/.test(prefix)) throw new AppError('INVALID', trMain('Préfixe invalide'))
    return profiles.deleteSecretsWithPrefix(prefix)
  })

  // Virtualisation
  handle('hv:statuses', () => hv.statuses())
  handle('hv:sources', () => hv.sources())
  handle('hv:list', () => hv.list())
  handle('hv:details', (key: string) => hv.details(key))
  handle('hv:action', (key: string, action) => hv.action(key, action))
  handle('hv:create', (spec) => hv.create(spec))
  handle('hv:remove', (key: string) => hv.remove(key))
  handle('hv:clone', (key: string, name: string) => hv.clone(key, name))
  handle('hv:configureVm', (key: string, patch) => hv.configureVm(key, patch))
  handle('hv:import', (provider, sourceId: string, path: string, name?: string) => hv.importVm(provider, sourceId, path, name))
  handle('hv:export', (key: string, path: string) => hv.exportVm(key, path))
  handle('hv:snapshots', (key: string) => hv.snapshots(key))
  handle('hv:snapshot', (key: string, op, name: string) => hv.snapshot(key, op, name))
  handle('hv:osTypes', (provider, sourceId: string) => hv.osTypes(provider, sourceId))
  handle('hv:proxmoxOptions', (sourceId: string) => hv.proxmoxOptions(sourceId))
  handle('hv:disks', () => hv.disks())
  handle('hv:disk', (op) => hv.disk(op))

  // SSH, RDP & serveurs
  handle('ssh:open', async (serverId: string, cols: number, rows: number) => ssh.open(await serverById(serverId), cols, rows))
  handle('ssh:write', (id: string, data: string) => ssh.write(id, data))
  handle('ssh:resize', (id: string, cols: number, rows: number) => ssh.resize(id, cols, rows))
  handle('ssh:close', (id: string) => ssh.close(id, trMain('Fermée par l’utilisateur')))
  handle('ssh:exec', async (serverId: string, command: string) => ssh.exec(await serverById(serverId), command))
  handle('ssh:trust', async (serverId: string, fingerprint: string) => {
    const s = await serverById(serverId)
    return ssh.trustHost(s.host, s.sshPort, fingerprint)
  })
  handle('servers:check', async (withInfo: boolean) => servers.checkAll(await profiles.get<ServerEntry[]>('servers', []), withInfo))
  handle('servers:checkOne', async (id: string, withInfo: boolean) => servers.check(await serverById(id), withInfo))
  handle('servers:setCredentials', (id: string, password?: string, passphrase?: string) => servers.setCredentials(id, password, passphrase))
  handle('servers:rdp', async (id: string, opts) => servers.openRdp(await serverById(id), opts))

  // Réseau
  handle('net:status', () => monitor.current())
  handle('net:refresh', () => monitor.tick())
  handle('net:subnets', () => netTools.localSubnets())
  handle('net:scan', (cidr: string) => netTools.scan(cidr, (done, total) => broadcast('net:scanProgress', { done, total })))
  handle('net:tool', (tool: string, target: string) => {
    switch (tool) {
      case 'ping':
        return netTools.pingTool(target)
      case 'traceroute':
        return netTools.traceroute(target)
      case 'dns':
        return netTools.dnsLookup(target)
      case 'ports':
        return netTools.portScan(target)
      case 'interfaces':
        return netTools.interfaces()
      case 'wol':
        return netTools.wakeOnLan(target)
      default:
        throw new AppError('INVALID', trMain('Outil inconnu'))
    }
  })

  // Musique
  handle('music:library', () => music.load())
  handle('music:scan', (folders: string[]) => music.scan(folders, (p) => broadcast('music:scan', p)))
  handle('music:addFiles', (files: string[]) => music.addFiles(files))
  handle('music:remove', (ids: string[]) => music.removeTracks(ids))
  handle('music:radios', (q) => searchRadios(q))

  // Academy
  const courseLang = (l: unknown): Lang => (l === 'en' || l === 'fr' ? l : currentLanguage())
  handle('academy:domains', (lang?: Lang) => academy.domains(courseLang(lang)))
  handle('academy:catalog', (lang?: Lang) => academy.catalog(courseLang(lang)))
  handle('academy:course', (id: string, lang?: Lang) => academy.course(id, courseLang(lang)))
  handle('academy:importCourse', (folder: string) => academy.importCourse(folder))
  handle('academy:pdfs', () => academy.pdfs())
  handle('academy:importPdfs', (files: string[]) => academy.importPdfs(files))
  handle('academy:updatePdf', (id: string, patch) => academy.updatePdf(id, patch))
  handle('academy:removePdf', (id: string) => academy.removePdf(id))
  handle('academy:readPdf', (id: string) => academy.readPdf(id))

  // Système, sauvegardes, mises à jour
  handle('system:metrics', () => hostMetrics(), { public: true })
  handle(
    'system:info',
    () => ({ version: app.getVersion(), platform: process.platform, electron: process.versions.electron, dataPath: dataDir, isPackaged: app.isPackaged }),
    { public: true }
  )
  handle('backup:create', () => runBackup(false))
  handle('backup:list', () => backups.list(settings.backup.destination))
  handle('backup:remove', (name: string) => backups.remove(settings.backup.destination, name))
  handle('backup:destination', (dest?: string) => backups.destinationInfo(dest ?? settings.backup.destination))
  handle('backup:restore', async (name: string) => afterRestore(await backups.restore(settings.backup.destination, name)))
  handle('backup:canUndo', () => backups.canUndoRestore())
  handle('backup:undo', async () => afterRestore(await backups.undoRestore()))
  handle('backup:open', async () => {
    const info = await backups.destinationInfo(settings.backup.destination)
    if (!info.reachable) throw new AppError('NOT_FOUND', trMain('Destination inaccessible'))
    await fs.mkdir(info.root, { recursive: true })
    const err = await shell.openPath(info.root)
    if (err) throw new AppError('OPEN', err)
  })
  handle('update:state', () => updater.current(), { public: true })
  handle('update:check', () => updater.check(true), { public: true })
  handle('update:prefs', () => updater.getPrefs(), { public: true })
  handle('update:setPrefs', (patch: Partial<UpdatePrefs>) => updater.setPrefs(patch), { public: true })
  handle('update:skip', (version: string) => updater.skip(String(version)), { public: true })
  handle('update:openSafetyDir', () => shell.openPath(safetyDir), { public: true })
  handle('update:download', () => updater.download(), { public: true })
  handle('update:install', () => updater.install(), { public: true })

  // Dialogues & shell
  handle('dialog:openFiles', async (opts: { title?: string; filters?: Electron.FileFilter[]; multi?: boolean }) => {
    const r = await dialog.showOpenDialog(mainWindow!, { title: opts.title, filters: opts.filters, properties: opts.multi ? ['openFile', 'multiSelections'] : ['openFile'] })
    return r.canceled ? [] : r.filePaths
  })
  handle('dialog:openFolder', async (title?: string) => {
    const r = await dialog.showOpenDialog(mainWindow!, { title, properties: ['openDirectory', 'createDirectory'] })
    return r.canceled ? null : r.filePaths[0]
  })
  handle('dialog:saveFile', async (opts: { title?: string; defaultPath?: string; filters?: Electron.FileFilter[] }) => {
    const r = await dialog.showSaveDialog(mainWindow!, opts)
    return r.canceled ? null : r.filePath
  })
  handle(
    'shell:openExternal',
    (url: string) => {
      if (!/^https?:\/\//i.test(url)) throw new AppError('INVALID', trMain('Lien non autorisé'))
      return shell.openExternal(url)
    },
    { public: true }
  )
  handle('shell:showItem', (p: string) => shell.showItemInFolder(p))

  // Fenêtres
  const win = (e: IpcMainInvokeEvent): BrowserWindow | null => BrowserWindow.fromWebContents(e.sender)
  // Le garde « will-navigate » bloque toute navigation lancée par la page, y compris location.reload().
  ipcMain.on('window:reload', (e) => win(e)?.webContents.reload())
  // Langue choisie sur l'écran de connexion, avant que les réglages du profil soient lus.
  ipcMain.on('app:language', (e, lang: unknown) => {
    if (trustedSender(e) && (lang === 'fr' || lang === 'en')) setLanguage(lang)
  })
  ipcMain.on('window:minimize', (e) => win(e)?.minimize())
  ipcMain.on('window:maximize', (e) => {
    const w = win(e)
    if (w) w.isMaximized() ? w.unmaximize() : w.maximize()
  })
  ipcMain.on('window:close', (e) => win(e)?.close())
  ipcMain.on('window:fullscreen', (e) => {
    const w = win(e)
    if (w) w.setFullScreen(!w.isFullScreen())
  })
  ipcMain.on('window:detach', (_e, tab: Tab) => createWindow(tab))
}

/* ------------------------------------------------------------------ */
/* Protocole hcmedia:// (pistes locales, pochettes, flux radio)        */
/* ------------------------------------------------------------------ */

function registerMediaProtocol(): void {
  protocol.handle('hcmedia', async (req) => {
    const url = new URL(req.url)
    const cors = { 'Access-Control-Allow-Origin': '*' }
    try {
      if (url.hostname === 'track') {
        const path = music.trackPath(url.pathname.slice(1))
        if (!path) return new Response('Not found', { status: 404, headers: cors })
        const size = (await fs.stat(path)).size
        const range = /bytes=(\d*)-(\d*)/.exec(req.headers.get('range') ?? '')
        const headers: Record<string, string> = { ...cors, 'Content-Type': mimeFor(path), 'Accept-Ranges': 'bytes' }
        if (range) {
          const start = range[1] ? Number(range[1]) : 0
          const end = range[2] ? Math.min(Number(range[2]), size - 1) : size - 1
          headers['Content-Range'] = `bytes ${start}-${end}/${size}`
          headers['Content-Length'] = String(end - start + 1)
          return new Response(Readable.toWeb(createReadStream(path, { start, end })) as ReadableStream, { status: 206, headers })
        }
        headers['Content-Length'] = String(size)
        return new Response(Readable.toWeb(createReadStream(path)) as ReadableStream, { status: 200, headers })
      }
      if (url.hostname === 'cover') {
        const data = await fs.readFile(music.coverPath(url.pathname.slice(1)))
        return new Response(data, { headers: { ...cors, 'Content-Type': 'image/jpeg', 'Cache-Control': 'max-age=86400' } })
      }
      if (url.hostname === 'radio') {
        const target = url.searchParams.get('u') ?? ''
        if (!/^https?:\/\//i.test(target)) return new Response('Bad request', { status: 400, headers: cors })
        const upstream = await fetch(target, { headers: { 'User-Agent': 'HYPERCORE-Studio/0.1', 'Icy-MetaData': '0' } })
        return new Response(upstream.body, {
          status: upstream.status,
          headers: { ...cors, 'Content-Type': upstream.headers.get('content-type') ?? 'audio/mpeg' }
        })
      }
    } catch {
      return new Response('Not found', { status: 404, headers: cors })
    }
    return new Response('Not found', { status: 404, headers: cors })
  })
}

/* ------------------------------------------------------------------ */
/* Fenêtres                                                            */
/* ------------------------------------------------------------------ */

function createWindow(detachedTab?: Tab): BrowserWindow {
  const w = new BrowserWindow({
    width: detachedTab ? 1100 : 1440,
    height: detachedTab ? 760 : 900,
    minWidth: 960,
    minHeight: 620,
    frame: false,
    show: false,
    backgroundColor: '#0b0d14',
    title: 'HYPERCORE Studio',
    icon: join(__dirname, '../../resources/icon.png'),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false
    }
  })
  windows.add(w)
  if (!detachedTab) mainWindow = w
  w.once('ready-to-show', () => w.show())
  w.on('closed', () => {
    windows.delete(w)
    if (w === mainWindow) {
      mainWindow = null
      for (const other of windows) other.close()
    }
  })
  const sendState = (): void => w.webContents.send('window:state', { maximized: w.isMaximized(), fullscreen: w.isFullScreen() })
  w.on('maximize', sendState)
  w.on('unmaximize', sendState)
  w.on('enter-full-screen', sendState)
  w.on('leave-full-screen', sendState)
  w.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) void shell.openExternal(url)
    return { action: 'deny' }
  })
  w.webContents.on('will-navigate', (e, url) => {
    if (!(DEV_URL && url.startsWith(DEV_URL))) e.preventDefault()
  })
  w.webContents.on('before-input-event', (_e, input) => {
    if (input.type === 'keyDown' && input.key === 'F11') w.setFullScreen(!w.isFullScreen())
  })
  const hash = detachedTab ? `detached=${encodeURIComponent(JSON.stringify(detachedTab))}` : ''
  if (DEV_URL) void w.loadURL(`${DEV_URL}${hash ? `#${hash}` : ''}`)
  else void w.loadFile(join(__dirname, '../renderer/index.html'), { hash })
  return w
}

app.on('second-instance', () => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore()
    mainWindow.focus()
  }
})

app.whenReady().then(async () => {
  app.setAppUserModelId('com.hypercore.studio')
  try {
    const m = await runMigrations(dataDir, app.getVersion(), (reason) => snapshotData(dataDir, safetyDir, reason))
    if (m.newerData) console.warn(`Données au format v${m.from}, plus récent que cette version de l'application : elles sont laissées intactes.`)
  } catch (e) {
    console.error('Migration des données impossible', e)
  }
  void updater.init()
  registerIpc()
  registerMediaProtocol()
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  ssh.closeAll()
  if (process.platform !== 'darwin') app.quit()
})
