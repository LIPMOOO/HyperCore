import type {
  AcademyDomain,
  AppInfo,
  BackupDestinationInfo,
  BackupInfo,
  Course,
  CourseMeta,
  DiskOperation,
  ExecResult,
  HostMetrics,
  HypervisorId,
  IpcResult,
  LibraryScanProgress,
  NetDeviceStatus,
  NetToolId,
  OsTypeOption,
  PdfDoc,
  Profile,
  ProviderStatus,
  ProxmoxOptions,
  RestoreResult,
  RadioStation,
  ScanResult,
  ServerStatus,
  Snapshot,
  StoreKey,
  Tab,
  Track,
  UpdatePrefs,
  UpdateState,
  VirtualDisk,
  VmAction,
  VmConfigPatch,
  VmCreateSpec,
  VmDetails,
  VmSummary
} from '@shared/types'

export class ApiError extends Error {
  constructor(
    message: string,
    public code: string
  ) {
    super(message)
  }
}

async function call<T>(channel: string, ...args: unknown[]): Promise<T> {
  const res = (await window.hc.invoke(channel, ...args)) as IpcResult<T>
  if (!res.ok) throw new ApiError(res.error ?? 'Error', res.code ?? 'ERROR')
  return res.data as T
}

export type VmListResult = {
  vms: VmSummary[]
  errors: { provider: HypervisorId; sourceId: string; label: string; error: string }[]
}

export const api = {
  auth: {
    list: () => call<Profile[]>('auth:list'),
    create: (name: string, password: string, color: string) => call<Profile>('auth:create', name, password, color),
    login: (id: string, password: string) => call<Profile>('auth:login', id, password),
    current: () => call<Profile | null>('auth:current'),
    logout: () => call<void>('auth:logout'),
    remove: (id: string, password: string) => call<void>('auth:delete', id, password),
    changePassword: (oldPw: string, newPw: string) => call<void>('auth:changePassword', oldPw, newPw),
    rename: (name: string, color: string) => call<Profile>('auth:rename', name, color)
  },
  store: {
    get: <T>(key: StoreKey, fallback: T) => call<T>('store:get', key, fallback),
    set: (key: StoreKey, value: unknown) => call<void>('store:set', key, value)
  },
  vault: {
    set: (name: string, value: string) => call<void>('vault:set', name, value),
    has: (names: string[]) => call<Record<string, boolean>>('vault:has', names),
    deletePrefix: (prefix: string) => call<void>('vault:deletePrefix', prefix)
  },
  hv: {
    statuses: () => call<ProviderStatus[]>('hv:statuses'),
    sources: () => call<{ provider: HypervisorId; sourceId: string; label: string }[]>('hv:sources'),
    list: () => call<VmListResult>('hv:list'),
    details: (key: string) => call<VmDetails>('hv:details', key),
    action: (key: string, action: VmAction) => call<void>('hv:action', key, action),
    create: (spec: VmCreateSpec) => call<string>('hv:create', spec),
    remove: (key: string) => call<void>('hv:remove', key),
    clone: (key: string, name: string) => call<void>('hv:clone', key, name),
    configure: (key: string, patch: VmConfigPatch) => call<void>('hv:configureVm', key, patch),
    importVm: (provider: HypervisorId, sourceId: string, path: string, name?: string) => call<void>('hv:import', provider, sourceId, path, name),
    exportVm: (key: string, path: string) => call<string>('hv:export', key, path),
    snapshots: (key: string) => call<Snapshot[]>('hv:snapshots', key),
    snapshot: (key: string, op: 'take' | 'restore' | 'delete', name: string) => call<void>('hv:snapshot', key, op, name),
    osTypes: (provider: HypervisorId, sourceId: string) => call<OsTypeOption[]>('hv:osTypes', provider, sourceId),
    proxmoxOptions: (sourceId: string) => call<ProxmoxOptions>('hv:proxmoxOptions', sourceId),
    disks: () => call<{ disks: VirtualDisk[]; errors: VmListResult['errors'] }>('hv:disks'),
    disk: (op: DiskOperation) => call<void>('hv:disk', op)
  },
  ssh: {
    open: (serverId: string, cols: number, rows: number) => call<string>('ssh:open', serverId, cols, rows),
    write: (id: string, data: string) => call<void>('ssh:write', id, data),
    resize: (id: string, cols: number, rows: number) => call<void>('ssh:resize', id, cols, rows),
    close: (id: string) => call<void>('ssh:close', id),
    exec: (serverId: string, command: string) => call<ExecResult>('ssh:exec', serverId, command),
    trust: (serverId: string, fingerprint: string) => call<void>('ssh:trust', serverId, fingerprint)
  },
  servers: {
    check: (withInfo: boolean) => call<ServerStatus[]>('servers:check', withInfo),
    checkOne: (id: string, withInfo: boolean) => call<ServerStatus>('servers:checkOne', id, withInfo),
    setCredentials: (id: string, password?: string, passphrase?: string) => call<void>('servers:setCredentials', id, password, passphrase),
    rdp: (id: string, opts: { fullscreen: boolean; width?: number; height?: number }) => call<void>('servers:rdp', id, opts)
  },
  net: {
    status: () => call<NetDeviceStatus[]>('net:status'),
    refresh: () => call<void>('net:refresh'),
    subnets: () => call<string[]>('net:subnets'),
    scan: (cidr: string) => call<ScanResult[]>('net:scan', cidr),
    tool: (tool: NetToolId, target: string) => call<string>('net:tool', tool, target)
  },
  music: {
    library: () => call<Track[]>('music:library'),
    scan: (folders: string[]) => call<Track[]>('music:scan', folders),
    addFiles: (files: string[]) => call<Track[]>('music:addFiles', files),
    remove: (ids: string[]) => call<Track[]>('music:remove', ids),
    radios: (q: { tag?: string; name?: string; limit?: number }) => call<RadioStation[]>('music:radios', q)
  },
  academy: {
    domains: (lang?: 'fr' | 'en') => call<AcademyDomain[]>('academy:domains', lang),
    catalog: (lang?: 'fr' | 'en') => call<CourseMeta[]>('academy:catalog', lang),
    course: (id: string, lang?: 'fr' | 'en') => call<Course>('academy:course', id, lang),
    importCourse: (folder: string) => call<CourseMeta>('academy:importCourse', folder),
    pdfs: () => call<PdfDoc[]>('academy:pdfs'),
    importPdfs: (files: string[]) => call<PdfDoc[]>('academy:importPdfs', files),
    updatePdf: (id: string, patch: Partial<Pick<PdfDoc, 'title' | 'domain'>>) => call<PdfDoc[]>('academy:updatePdf', id, patch),
    removePdf: (id: string) => call<PdfDoc[]>('academy:removePdf', id),
    readPdf: (id: string) => call<Uint8Array>('academy:readPdf', id)
  },
  system: {
    metrics: () => call<HostMetrics>('system:metrics'),
    info: () => call<AppInfo>('system:info')
  },
  backup: {
    create: () => call<BackupInfo>('backup:create'),
    list: () => call<BackupInfo[]>('backup:list'),
    restore: (name: string) => call<RestoreResult>('backup:restore', name),
    remove: (name: string) => call<void>('backup:remove', name),
    destination: (dest?: string) => call<BackupDestinationInfo>('backup:destination', dest),
    canUndo: () => call<number | null>('backup:canUndo'),
    undo: () => call<RestoreResult>('backup:undo'),
    open: () => call<void>('backup:open')
  },
  update: {
    state: () => call<UpdateState>('update:state'),
    check: () => call<UpdateState>('update:check'),
    prefs: () => call<UpdatePrefs>('update:prefs'),
    setPrefs: (patch: Partial<UpdatePrefs>) => call<UpdatePrefs>('update:setPrefs', patch),
    skip: (version: string) => call<UpdatePrefs>('update:skip', version),
    openSafetyDir: () => call<string>('update:openSafetyDir'),
    download: () => call<void>('update:download'),
    install: () => call<void>('update:install')
  },
  dialog: {
    openFiles: (opts: { title?: string; filters?: { name: string; extensions: string[] }[]; multi?: boolean }) => call<string[]>('dialog:openFiles', opts),
    openFolder: (title?: string) => call<string | null>('dialog:openFolder', title),
    saveFile: (opts: { title?: string; defaultPath?: string; filters?: { name: string; extensions: string[] }[] }) => call<string | null>('dialog:saveFile', opts)
  },
  shell: {
    openExternal: (url: string) => call<void>('shell:openExternal', url),
    showItem: (path: string) => call<void>('shell:showItem', path)
  },
  window: {
    reload: () => window.hc.send('window:reload'),
    /** Langue des messages produits par le processus principal. */
    language: (lang: 'fr' | 'en') => window.hc.send('app:language', lang),
    minimize: () => window.hc.send('window:minimize'),
    maximize: () => window.hc.send('window:maximize'),
    close: () => window.hc.send('window:close'),
    fullscreen: () => window.hc.send('window:fullscreen'),
    detach: (tab: Tab) => window.hc.send('window:detach', tab)
  },
  on: {
    sshData: (cb: (id: string, data: string) => void) => window.hc.on('ssh:data', cb),
    sshClosed: (cb: (id: string, reason?: string) => void) => window.hc.on('ssh:closed', cb),
    netStatus: (cb: (list: NetDeviceStatus[]) => void) => window.hc.on('net:status', cb),
    scanProgress: (cb: (p: { done: number; total: number }) => void) => window.hc.on('net:scanProgress', cb),
    notify: (cb: (n: { level: 'info' | 'success' | 'warning' | 'error'; title: string; message: string; source: string }) => void) => window.hc.on('notify', cb),
    musicScan: (cb: (p: LibraryScanProgress) => void) => window.hc.on('music:scan', cb),
    updateState: (cb: (s: UpdateState) => void) => window.hc.on('update:state', cb),
    windowState: (cb: (s: { maximized: boolean; fullscreen: boolean }) => void) => window.hc.on('window:state', cb),
    locked: (cb: () => void) => window.hc.on('auth:locked', cb),
    backupDone: (cb: (b: BackupInfo) => void) => window.hc.on('backup:done', cb)
  }
}

export const mediaUrl = {
  track: (id: string) => `hcmedia://track/${id}`,
  cover: (id: string) => `hcmedia://cover/${id}`,
  radio: (url: string) => `hcmedia://radio/?u=${encodeURIComponent(url)}`
}
