// Types partagés entre le processus principal, le preload et l'interface.

export type Lang = 'fr' | 'en'

/* ------------------------------------------------------------------ */
/* Profils & paramètres                                                */
/* ------------------------------------------------------------------ */

export interface Profile {
  id: string
  name: string
  color: string
  createdAt: number
}

export type ThemeId = 'hyper' | 'midnight' | 'aurora' | 'ember' | 'graphite' | 'daylight'
export type AnimationLevel = 'full' | 'reduced' | 'off'
export type VisualizerStyle = 'bars' | 'wave' | 'circle'

export interface ProxmoxHostConfig {
  id: string
  name: string
  /** ex. https://pve.lan:8006 */
  url: string
  /** ex. root@pam!hypercore */
  tokenId: string
  allowSelfSigned: boolean
  /** Empreinte SHA-256 du certificat (épinglage optionnel). */
  fingerprint?: string
}

export interface HypervisorSettings {
  virtualbox: { enabled: boolean; path?: string; startMode: 'gui' | 'headless' }
  vmware: {
    enabled: boolean
    vmrunPath?: string
    vdiskmanagerPath?: string
    ovftoolPath?: string
    startMode: 'gui' | 'nogui'
  }
  proxmox: ProxmoxHostConfig[]
}

export interface BackupSettings {
  enabled: boolean
  intervalHours: number
  destination: string
  keep: number
  lastBackupAt?: number
}

export interface Settings {
  language: Lang
  theme: ThemeId
  accent: string
  glass: boolean
  animations: AnimationLevel
  fontScale: number
  sidebarCollapsed: boolean
  nativeNotifications: boolean
  notificationSound: boolean
  demoMode: boolean
  confirmDangerous: boolean
  hypervisors: HypervisorSettings
  backup: BackupSettings
  music: { folders: string[]; volume: number; visualizer: VisualizerStyle; shuffle: boolean; repeat: 'off' | 'all' | 'one' }
  network: { monitorIntervalSec: number; monitoring: boolean }
  academy: { trackProgress: boolean }
}

/* ------------------------------------------------------------------ */
/* Virtualisation                                                      */
/* ------------------------------------------------------------------ */

export type HypervisorId = 'virtualbox' | 'vmware' | 'proxmox' | 'demo'
export type VmState = 'running' | 'stopped' | 'paused' | 'saved' | 'starting' | 'stopping' | 'error' | 'unknown'
export type VmAction = 'start' | 'stop' | 'shutdown' | 'restart' | 'pause' | 'resume' | 'save'

export interface ProviderStatus {
  provider: HypervisorId
  sourceId: string
  label: string
  available: boolean
  version?: string
  error?: string
}

export interface VmSummary {
  /** Clé unique : provider|sourceId|id */
  key: string
  provider: HypervisorId
  sourceId: string
  id: string
  name: string
  state: VmState
  os?: string
  osFamily?: 'windows' | 'linux' | 'other'
  cpuCount?: number
  memoryMB?: number
  cpuUsage?: number
  memoryUsedMB?: number
  node?: string
  kind?: 'vm' | 'container'
}

export interface VmDisk {
  name: string
  path?: string
  sizeGB?: number
  usedGB?: number
}

export interface VmNic {
  name: string
  type?: string
  mac?: string
  ip?: string
}

export interface VmDetails extends VmSummary {
  disks: VmDisk[]
  nics: VmNic[]
  ips: string[]
  storageTotalGB?: number
  uptimeSec?: number
  notes?: string
  hardware: Record<string, string>
  extra: Record<string, string>
}

export interface VmCreateSpec {
  provider: HypervisorId
  sourceId: string
  name: string
  osType: string
  cpuCount: number
  memoryMB: number
  diskGB: number
  isoPath?: string
  folder?: string
  /** Proxmox */
  node?: string
  storage?: string
  bridge?: string
}

export interface VmConfigPatch {
  name?: string
  cpuCount?: number
  memoryMB?: number
  notes?: string
}

export interface OsTypeOption {
  id: string
  label: string
  family: 'windows' | 'linux' | 'other'
}

export interface Snapshot {
  name: string
  current?: boolean
  description?: string
}

export interface VirtualDisk {
  id: string
  provider: HypervisorId
  sourceId: string
  path: string
  format?: string
  capacityGB?: number
  sizeOnDiskGB?: number
  attachedTo?: string[]
  node?: string
  storage?: string
}

export type DiskOperation =
  | { op: 'create'; provider: HypervisorId; sourceId: string; path: string; sizeGB: number }
  | { op: 'resize'; disk: VirtualDisk; sizeGB: number }
  | { op: 'clone'; disk: VirtualDisk; target: string }
  | { op: 'compact'; disk: VirtualDisk }
  | { op: 'delete'; disk: VirtualDisk }

export interface ProxmoxOptions {
  nodes: string[]
  storages: { node: string; id: string; content: string }[]
  isos: { node: string; volid: string }[]
  bridges: { node: string; id: string }[]
}

/* ------------------------------------------------------------------ */
/* Administration système                                              */
/* ------------------------------------------------------------------ */

export interface ServerEntry {
  id: string
  name: string
  host: string
  os: 'linux' | 'windows' | 'other'
  ssh: boolean
  rdp: boolean
  sshPort: number
  rdpPort: number
  username: string
  authMethod: 'password' | 'key'
  keyPath?: string
  group?: string
  notes?: string
  /** VM associée (labos Academy) */
  vmKey?: string
}

export interface ServerStatus {
  id: string
  reachable: boolean
  latencyMs?: number
  checkedAt: number
  ports: Record<number, boolean>
  info?: { uptime?: string; load?: string; memory?: string; disk?: string; os?: string }
}

export interface ExecResult {
  code: number | null
  stdout: string
  stderr: string
}

/* ------------------------------------------------------------------ */
/* Réseau                                                              */
/* ------------------------------------------------------------------ */

export type NetDeviceType =
  | 'router'
  | 'switch'
  | 'firewall'
  | 'ap'
  | 'server'
  | 'pc'
  | 'laptop'
  | 'printer'
  | 'nas'
  | 'iot'
  | 'vm'
  | 'cloud'
  | 'other'

export interface NetDevice {
  id: string
  name: string
  host: string
  type: NetDeviceType
  check: 'ping' | 'tcp' | 'none'
  port?: number
  mac?: string
  notes?: string
  x: number
  y: number
  demo?: boolean
}

export interface NetLink {
  id: string
  source: string
  target: string
  label?: string
}

export interface NetDeviceStatus {
  id: string
  state: 'up' | 'down' | 'unknown'
  latencyMs?: number
  checkedAt: number
  since: number
}

export interface ScanResult {
  host: string
  latencyMs?: number
  hostname?: string
  mac?: string
}

export type NetToolId = 'ping' | 'traceroute' | 'dns' | 'ports' | 'interfaces' | 'wol'

/* ------------------------------------------------------------------ */
/* Notifications                                                       */
/* ------------------------------------------------------------------ */

export type NotificationLevel = 'info' | 'success' | 'warning' | 'error'

export interface AppNotification {
  id: string
  level: NotificationLevel
  title: string
  message: string
  source: 'network' | 'vm' | 'automation' | 'system' | 'backup' | 'academy' | 'music'
  createdAt: number
  read: boolean
}

/* ------------------------------------------------------------------ */
/* Musique                                                             */
/* ------------------------------------------------------------------ */

export interface Track {
  id: string
  path: string
  title: string
  artist: string
  album: string
  duration: number
  trackNo?: number
  year?: number
  genre?: string
  format?: string
  hasCover: boolean
  addedAt: number
}

export interface Playlist {
  id: string
  name: string
  trackIds: string[]
  createdAt: number
}

export interface RadioStation {
  id: string
  name: string
  url: string
  tags: string[]
  country?: string
  favicon?: string
  codec?: string
  bitrate?: number
}

export interface HistoryEntry {
  kind: 'track' | 'radio'
  refId: string
  title: string
  artist: string
  playedAt: number
}

export interface Ambiance {
  id: string
  name: string
  activity: string
  accent: string
  visualizer: VisualizerStyle
  playlistId?: string
  radio?: RadioStation
}

export interface LibraryScanProgress {
  scanned: number
  found: number
  done: boolean
  current?: string
}

/* ------------------------------------------------------------------ */
/* Academy                                                             */
/* ------------------------------------------------------------------ */

export type CourseLevel = 'beginner' | 'intermediate' | 'advanced'

export interface LabCheck {
  type: 'ssh-command'
  machine: string
  command: string
  /** Expression régulière attendue dans la sortie standard. */
  expect: string
}

export interface LabStep {
  title: string
  instructions: string
  check?: LabCheck
}

export interface LabMachine {
  role: string
  os: 'windows-server' | 'windows' | 'linux' | 'any'
  minMemoryMB?: number
  description?: string
}

export interface LabDef {
  title: string
  objectives: string[]
  machines: LabMachine[]
  steps: LabStep[]
}

export interface CourseChapterMeta {
  id: string
  title: string
}

export interface CourseMeta {
  id: string
  domain: string
  level: CourseLevel
  title: string
  summary: string
  durationMin: number
  tags: string[]
  chapters: CourseChapterMeta[]
  hasLab: boolean
  resources: { title: string; url: string }[]
}

export interface Course extends CourseMeta {
  chapterContent: Record<string, string>
  lab?: LabDef
}

export interface AcademyDomain {
  id: string
  title: string
  description: string
  icon: string
}

export interface PdfDoc {
  id: string
  title: string
  fileName: string
  size: number
  importedAt: number
  domain?: string
}

export interface Note {
  id: string
  title: string
  content: string
  courseId?: string
  chapterId?: string
  pdfId?: string
  createdAt: number
  updatedAt: number
}

export interface Flashcard {
  id: string
  deck: string
  front: string
  back: string
  courseId?: string
  box: number
  dueAt: number
  createdAt: number
}

export interface LabSession {
  courseId: string
  bindings: Record<string, { vmKey?: string; serverId?: string }>
  snapshotTaken?: Record<string, string>
  stepIndex: number
  results: Record<number, { ok: boolean; output: string; at: number }>
  startedAt: number
}

/* ------------------------------------------------------------------ */
/* Espaces de travail, tableau de bord                                 */
/* ------------------------------------------------------------------ */

export type ModuleId =
  | 'dashboard'
  | 'virtualization'
  | 'storage'
  | 'sysadmin'
  | 'network'
  | 'music'
  | 'academy'
  | 'automation'
  | 'settings'

export interface Tab {
  id: string
  module: ModuleId
  title?: string
  params?: Record<string, string>
}

export type WidgetType =
  | 'clock'
  | 'cpu'
  | 'ram'
  | 'vmCount'
  | 'vmStates'
  | 'servers'
  | 'network'
  | 'music'
  | 'academy'
  | 'notifications'
  | 'automations'
  | 'quick'

export type WidgetSize = 's' | 'm' | 'l' | 'w'

export interface WidgetInstance {
  id: string
  type: WidgetType
  size: WidgetSize
}

export interface Workspace {
  id: string
  name: string
  icon: string
  color: string
  tabs: Tab[]
  activeTabId: string
  widgets: WidgetInstance[]
  /** Profil d'activité : thème/ambiance appliqués à l'ouverture. */
  activity?: { theme?: ThemeId; accent?: string; ambianceId?: string }
}

/* ------------------------------------------------------------------ */
/* Automatisation                                                      */
/* ------------------------------------------------------------------ */

export type AutoNodeType =
  | 'trigger.manual'
  | 'trigger.interval'
  | 'trigger.schedule'
  | 'trigger.startup'
  | 'trigger.networkDown'
  | 'trigger.networkUp'
  | 'condition.vmState'
  | 'condition.deviceUp'
  | 'action.vm'
  | 'action.snapshot'
  | 'action.ssh'
  | 'action.notify'
  | 'action.delay'
  | 'action.music'
  | 'action.wol'
  | 'action.workspace'

export interface AutoNode {
  id: string
  type: AutoNodeType
  params: Record<string, string>
  x: number
  y: number
}

export interface AutoEdge {
  id: string
  source: string
  target: string
  sourceHandle?: string
}

export interface Automation {
  id: string
  name: string
  enabled: boolean
  nodes: AutoNode[]
  edges: AutoEdge[]
  lastRunAt?: number
  lastResult?: 'ok' | 'error'
}

export interface AutomationLogEntry {
  at: number
  automationId: string
  level: 'info' | 'error'
  message: string
}

/* ------------------------------------------------------------------ */
/* Système                                                             */
/* ------------------------------------------------------------------ */

export interface HostMetrics {
  cpu: number
  memUsedMB: number
  memTotalMB: number
  uptimeSec: number
  hostname: string
  platform: string
  cpuModel: string
  cores: number
}

export interface BackupInfo {
  name: string
  path: string
  createdAt: number
  sizeBytes: number
}

export interface BackupDestinationInfo {
  /** Dossier où sont rangées les sauvegardes de ce profil */
  root: string
  reachable: boolean
  freeBytes?: number
  totalBytes?: number
}

export interface RestoreResult {
  /** Le coffre-fort sauvegardé était chiffré avec un ancien mot de passe : le coffre actuel a été conservé. */
  vaultKept: boolean
}

export type UpdateMode = 'auto' | 'notify' | 'manual'

/** Préférences de mise à jour (communes à tous les profils de l'installation). */
export interface UpdatePrefs {
  /** auto : téléchargement en arrière-plan puis installation à la fermeture · notify : signale seulement · manual : rien sans action */
  mode: UpdateMode
  intervalHours: number
  /** Version ignorée volontairement (plus signalée tant qu'une plus récente n'existe pas). */
  skipVersion?: string
}

export interface UpdateState {
  status: 'idle' | 'checking' | 'available' | 'none' | 'downloading' | 'ready' | 'error' | 'unsupported'
  currentVersion: string
  version?: string
  releaseNotes?: string
  releaseDate?: string
  progress?: number
  /** Octets/s pendant le téléchargement. */
  speed?: number
  error?: string
  lastCheckAt?: number
  /** Copie de sécurité des données réalisée avant installation. */
  snapshot?: string
}

export interface AppInfo {
  version: string
  platform: string
  electron: string
  dataPath: string
  isPackaged: boolean
}

/** Clés de stockage par profil autorisées pour l'interface. */
export const STORE_KEYS = [
  'settings',
  'workspaces',
  'servers',
  'network',
  'playlists',
  'history',
  'ambiances',
  'favoriteRadios',
  'notes',
  'flashcards',
  'progress',
  'labSessions',
  'automations',
  'notifications'
] as const

export type StoreKey = (typeof STORE_KEYS)[number]

export interface IpcResult<T> {
  ok: boolean
  data?: T
  error?: string
  code?: string
}
