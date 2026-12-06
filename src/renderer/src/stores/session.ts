import { create } from 'zustand'
import { defaultWidgets, defaultWorkspaces, mergeSettings } from '@shared/defaults'
import type { AppNotification, ModuleId, NotificationLevel, Profile, Settings, Tab, WidgetInstance, Workspace } from '@shared/types'
import { api } from '../lib/api'
import { uid } from '../lib/util'
import { translate } from '@shared/i18n'

export interface Toast {
  id: string
  level: NotificationLevel
  title: string
  message?: string
}

export interface ConfirmRequest {
  title: string
  message: string
  confirmLabel?: string
  danger?: boolean
  resolve: (ok: boolean) => void
}

export interface PromptRequest {
  title: string
  label: string
  value: string
  confirmLabel?: string
  resolve: (v: string | null) => void
}

interface SessionState {
  ready: boolean
  profile: Profile | null
  settings: Settings
  workspaces: Workspace[]
  activeWorkspaceId: string
  notifications: AppNotification[]
  toasts: Toast[]
  confirmReq: ConfirmRequest | null
  promptReq: PromptRequest | null
  notifOpen: boolean

  bootstrap(profile: Profile): Promise<void>
  logout(): Promise<void>
  locked(): void
  setProfile(p: Profile): void

  updateSettings(patch: Partial<Settings> | ((s: Settings) => Settings)): void

  setActiveWorkspace(id: string): void
  addWorkspace(name: string, color: string, icon: string): void
  updateWorkspace(id: string, patch: Partial<Workspace>): void
  removeWorkspace(id: string): void
  openTab(module: ModuleId, params?: Record<string, string>, title?: string, opts?: { newTab?: boolean }): void
  closeTab(id: string): void
  activateTab(id: string): void
  moveTab(from: number, to: number): void
  updateTab(id: string, patch: Partial<Tab>): void
  setWidgets(widgets: WidgetInstance[]): void

  notify(level: NotificationLevel, title: string, message: string, source: AppNotification['source'], opts?: { toast?: boolean; persist?: boolean }): void
  toast(level: NotificationLevel, title: string, message?: string): void
  dismissToast(id: string): void
  markAllRead(): void
  clearNotifications(): void
  setNotifOpen(v: boolean): void

  confirm(opts: Omit<ConfirmRequest, 'resolve'>, critical?: boolean): Promise<boolean>
  prompt(opts: Omit<PromptRequest, 'resolve'>): Promise<string | null>
}

let saveTimer: ReturnType<typeof setTimeout> | undefined
const persistWorkspaces = (ws: Workspace[], active: string): void => {
  clearTimeout(saveTimer)
  saveTimer = setTimeout(() => void api.store.set('workspaces', { list: ws, active }).catch(() => undefined), 400)
}

let notifTimer: ReturnType<typeof setTimeout> | undefined
const persistNotifications = (list: AppNotification[]): void => {
  clearTimeout(notifTimer)
  notifTimer = setTimeout(() => void api.store.set('notifications', list.slice(0, 200)).catch(() => undefined), 500)
}

export const useSession = create<SessionState>((set, get) => ({
  ready: false,
  profile: null,
  settings: mergeSettings(undefined),
  workspaces: defaultWorkspaces(),
  activeWorkspaceId: 'ws-main',
  notifications: [],
  toasts: [],
  confirmReq: null,
  promptReq: null,
  notifOpen: false,

  async bootstrap(profile) {
    const [settings, ws, notifications] = await Promise.all([
      api.store.get<Partial<Settings> | null>('settings', null),
      api.store.get<{ list: Workspace[]; active: string } | null>('workspaces', null),
      api.store.get<AppNotification[]>('notifications', [])
    ])
    const merged = mergeSettings(settings ?? undefined)
    if (!settings) await api.store.set('settings', merged)
    const list = ws?.list?.length ? ws.list : defaultWorkspaces().map((w) => ({ ...w, name: translate(merged.language, w.name) }))
    set({
      profile,
      settings: merged,
      workspaces: list,
      activeWorkspaceId: list.some((w) => w.id === ws?.active) ? ws!.active : list[0].id,
      notifications,
      ready: true
    })
  },

  async logout() {
    await api.auth.logout()
    get().locked()
  },

  locked() {
    set({ profile: null, ready: false, toasts: [], notifOpen: false })
  },

  setProfile(p) {
    set({ profile: p })
  },

  updateSettings(patch) {
    const next = typeof patch === 'function' ? patch(get().settings) : { ...get().settings, ...patch }
    set({ settings: next })
    void api.store.set('settings', next).catch((e) => get().toast('error', translate(get().settings.language, 'Enregistrement impossible'), (e as Error).message))
  },

  setActiveWorkspace(id) {
    const ws = get().workspaces.find((w) => w.id === id)
    if (!ws) return
    set({ activeWorkspaceId: id })
    if (ws.activity?.theme || ws.activity?.accent) {
      get().updateSettings({ ...(ws.activity.theme ? { theme: ws.activity.theme } : {}), ...(ws.activity.accent ? { accent: ws.activity.accent } : {}) })
    }
    persistWorkspaces(get().workspaces, id)
  },

  addWorkspace(name, color, icon) {
    const tab: Tab = { id: uid(), module: 'dashboard' }
    const ws: Workspace = { id: uid(), name, color, icon, tabs: [tab], activeTabId: tab.id, widgets: defaultWidgets() }
    const list = [...get().workspaces, ws]
    set({ workspaces: list, activeWorkspaceId: ws.id })
    persistWorkspaces(list, ws.id)
  },

  updateWorkspace(id, patch) {
    const list = get().workspaces.map((w) => (w.id === id ? { ...w, ...patch } : w))
    set({ workspaces: list })
    persistWorkspaces(list, get().activeWorkspaceId)
  },

  removeWorkspace(id) {
    const list = get().workspaces.filter((w) => w.id !== id)
    if (!list.length) return
    const active = get().activeWorkspaceId === id ? list[0].id : get().activeWorkspaceId
    set({ workspaces: list, activeWorkspaceId: active })
    persistWorkspaces(list, active)
  },

  openTab(module, params, title, opts) {
    const { workspaces, activeWorkspaceId } = get()
    const ws = workspaces.find((w) => w.id === activeWorkspaceId)
    if (!ws) return
    const same = (t: Tab): boolean => t.module === module && JSON.stringify(t.params ?? {}) === JSON.stringify(params ?? {})
    const existing = opts?.newTab ? undefined : (ws.tabs.find(same) ?? (params ? undefined : ws.tabs.find((t) => t.module === module)))
    let tabs = ws.tabs
    let activeTabId: string
    if (existing) {
      activeTabId = existing.id
      if (params && !same(existing)) tabs = tabs.map((t) => (t.id === existing.id ? { ...t, params, title } : t))
    } else {
      const tab: Tab = { id: uid(), module, params, title }
      const idx = tabs.findIndex((t) => t.id === ws.activeTabId)
      tabs = [...tabs.slice(0, idx + 1), tab, ...tabs.slice(idx + 1)]
      activeTabId = tab.id
    }
    get().updateWorkspace(ws.id, { tabs, activeTabId })
  },

  closeTab(id) {
    const ws = get().workspaces.find((w) => w.id === get().activeWorkspaceId)
    if (!ws) return
    const idx = ws.tabs.findIndex((t) => t.id === id)
    let tabs = ws.tabs.filter((t) => t.id !== id)
    if (!tabs.length) tabs = [{ id: uid(), module: 'dashboard' }]
    const activeTabId = ws.activeTabId === id ? tabs[Math.max(0, idx - 1)].id : ws.activeTabId
    get().updateWorkspace(ws.id, { tabs, activeTabId })
  },

  activateTab(id) {
    get().updateWorkspace(get().activeWorkspaceId, { activeTabId: id })
  },

  moveTab(from, to) {
    const ws = get().workspaces.find((w) => w.id === get().activeWorkspaceId)
    if (!ws || from === to) return
    const tabs = [...ws.tabs]
    const [t] = tabs.splice(from, 1)
    tabs.splice(to, 0, t)
    get().updateWorkspace(ws.id, { tabs })
  },

  updateTab(id, patch) {
    const ws = get().workspaces.find((w) => w.id === get().activeWorkspaceId)
    if (!ws) return
    get().updateWorkspace(ws.id, { tabs: ws.tabs.map((t) => (t.id === id ? { ...t, ...patch } : t)) })
  },

  setWidgets(widgets) {
    get().updateWorkspace(get().activeWorkspaceId, { widgets })
  },

  notify(level, title, message, source, opts) {
    const n: AppNotification = { id: uid(), level, title, message, source, createdAt: Date.now(), read: false }
    if (opts?.persist !== false) {
      const list = [n, ...get().notifications].slice(0, 200)
      set({ notifications: list })
      persistNotifications(list)
    }
    if (opts?.toast !== false) get().toast(level, title, message)
  },

  toast(level, title, message) {
    const t: Toast = { id: uid(), level, title, message }
    set({ toasts: [...get().toasts.slice(-3), t] })
    setTimeout(() => get().dismissToast(t.id), level === 'error' ? 7000 : 4000)
  },

  dismissToast(id) {
    set({ toasts: get().toasts.filter((t) => t.id !== id) })
  },

  markAllRead() {
    const list = get().notifications.map((n) => ({ ...n, read: true }))
    set({ notifications: list })
    persistNotifications(list)
  },

  clearNotifications() {
    set({ notifications: [] })
    persistNotifications([])
  },

  setNotifOpen(v) {
    set({ notifOpen: v })
    if (v) setTimeout(() => get().markAllRead(), 1500)
  },

  confirm(opts, critical = false) {
    if (!critical && !get().settings.confirmDangerous) return Promise.resolve(true)
    return new Promise((resolve) => set({ confirmReq: { ...opts, resolve } }))
  },

  prompt(opts) {
    return new Promise((resolve) => set({ promptReq: { ...opts, resolve } }))
  }
}))

export const useActiveWorkspace = (): Workspace | undefined =>
  useSession((s) => s.workspaces.find((w) => w.id === s.activeWorkspaceId))

/** Variante pour les opérations sans valeur de retour : vrai si elle a réussi.
 *  (Avec `attempt`, une opération réussie qui ne renvoie rien donne aussi `undefined`.) */
export async function attemptOk(fn: () => Promise<unknown>, errorTitle: string): Promise<boolean> {
  try {
    await fn()
    return true
  } catch (e) {
    useSession.getState().toast('error', errorTitle, (e as Error).message)
    return false
  }
}

/** Exécute une opération en affichant une notification d'erreur discrète en cas d'échec.
 *  Le résultat vaut `undefined` en cas d'échec : pour une opération qui ne renvoie rien, utilisez `attemptOk`. */
export async function attempt<T>(fn: () => Promise<T>, errorTitle: string): Promise<T | undefined> {
  try {
    return await fn()
  } catch (e) {
    useSession.getState().toast('error', errorTitle, (e as Error).message)
    return undefined
  }
}
