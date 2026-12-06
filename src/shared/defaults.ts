import type { Settings, Workspace, WidgetInstance } from './types'
import { N_ } from './i18n'

export function defaultSettings(lang: 'fr' | 'en' = 'fr'): Settings {
  return {
    language: lang,
    theme: 'hyper',
    accent: '#7c5cff',
    glass: true,
    animations: 'full',
    fontScale: 1,
    sidebarCollapsed: false,
    nativeNotifications: false,
    notificationSound: false,
    demoMode: true,
    confirmDangerous: true,
    hypervisors: {
      virtualbox: { enabled: true, startMode: 'gui' },
      vmware: { enabled: true, startMode: 'gui' },
      proxmox: []
    },
    backup: { enabled: false, intervalHours: 24, destination: '', keep: 7 },
    music: { folders: [], volume: 0.7, visualizer: 'bars', shuffle: false, repeat: 'off' },
    network: { monitorIntervalSec: 30, monitoring: true },
    academy: { trackProgress: true }
  }
}

/** Fusionne profondément des paramètres stockés avec les valeurs par défaut. */
export function mergeSettings(stored: Partial<Settings> | undefined): Settings {
  const d = defaultSettings(stored?.language ?? 'fr')
  if (!stored) return d
  return {
    ...d,
    ...stored,
    hypervisors: {
      virtualbox: { ...d.hypervisors.virtualbox, ...stored.hypervisors?.virtualbox },
      vmware: { ...d.hypervisors.vmware, ...stored.hypervisors?.vmware },
      proxmox: stored.hypervisors?.proxmox ?? []
    },
    backup: { ...d.backup, ...stored.backup },
    music: { ...d.music, ...stored.music },
    network: { ...d.network, ...stored.network },
    academy: { ...d.academy, ...stored.academy }
  }
}

export function defaultWidgets(): WidgetInstance[] {
  return [
    { id: 'w-clock', type: 'clock', size: 's' },
    { id: 'w-cpu', type: 'cpu', size: 's' },
    { id: 'w-ram', type: 'ram', size: 's' },
    { id: 'w-vmcount', type: 'vmCount', size: 's' },
    { id: 'w-vmstates', type: 'vmStates', size: 'l' },
    { id: 'w-music', type: 'music', size: 'm' },
    { id: 'w-servers', type: 'servers', size: 'm' },
    { id: 'w-network', type: 'network', size: 'm' },
    { id: 'w-academy', type: 'academy', size: 'm' }
  ]
}

export function defaultWorkspaces(): Workspace[] {
  return [
    {
      id: 'ws-main',
      name: N_('Principal'),
      icon: 'LayoutDashboard',
      color: '#7c5cff',
      tabs: [{ id: 't-dash', module: 'dashboard' }],
      activeTabId: 't-dash',
      widgets: defaultWidgets()
    },
    {
      id: 'ws-lab',
      name: N_('Lab'),
      icon: 'FlaskConical',
      color: '#22c3a6',
      tabs: [
        { id: 't-lab-vm', module: 'virtualization' },
        { id: 't-lab-ac', module: 'academy' }
      ],
      activeTabId: 't-lab-vm',
      widgets: defaultWidgets(),
      activity: { theme: 'aurora', accent: '#22c3a6' }
    }
  ]
}

export const ACCENT_PRESETS = ['#7c5cff', '#3b82f6', '#22c3a6', '#10b981', '#f59e0b', '#f97316', '#ef4444', '#ec4899', '#a855f7', '#94a3b8']
