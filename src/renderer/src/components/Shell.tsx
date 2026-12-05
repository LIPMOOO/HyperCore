import { Suspense, useEffect, useState } from 'react'
import {
  Bell,
  BellOff,
  Briefcase,
  ChevronsLeft,
  ChevronsRight,
  Code2,
  Copy,
  ExternalLink,
  FlaskConical,
  GraduationCap,
  Headphones,
  LayoutDashboard,
  Lock,
  Maximize2,
  Minimize2,
  Pencil,
  Plus,
  Server,
  Trash2,
  X
} from 'lucide-react'
import type { Tab, ThemeId, Workspace } from '@shared/types'
import { ACCENT_PRESETS } from '@shared/defaults'
import { api } from '../lib/api'
import { useT } from '../lib/i18n'
import { MODULES, moduleById } from '../lib/modules'
import { cx, timeAgo } from '../lib/util'
import { useActiveWorkspace, useSession } from '../stores/session'
import { UpdateDialog, UpdateIndicator } from './Updates'
import { useVms } from '../stores/vms'
import { Button, Field, IconButton, LevelIcon, Modal, Spinner } from './ui'
import { PlayerBar } from '../modules/music/PlayerBar'

export const WS_ICONS: Record<string, typeof LayoutDashboard> = {
  LayoutDashboard,
  FlaskConical,
  Server,
  GraduationCap,
  Headphones,
  Briefcase,
  Code2
}

export function WsIcon({ name, size = 14 }: { name: string; size?: number }) {
  const I = WS_ICONS[name] ?? LayoutDashboard
  return <I size={size} />
}

function TitleBar() {
  const t = useT()
  const { workspaces, activeWorkspaceId, setActiveWorkspace, notifications, setNotifOpen, notifOpen, logout } = useSession()
  const [winState, setWinState] = useState({ maximized: false, fullscreen: false })
  const [editWs, setEditWs] = useState<Workspace | 'new' | null>(null)
  const unread = notifications.filter((n) => !n.read).length
  useEffect(() => api.on.windowState(setWinState), [])
  return (
    <div className="titlebar">
      <div className="brand">
        <div className="logo" />
        HYPERCORE <small>Studio</small>
      </div>
      <div className="ws-switcher">
        {workspaces.map((w) => (
          <button
            key={w.id}
            className={cx('ws-pill', w.id === activeWorkspaceId && 'active')}
            onClick={() => setActiveWorkspace(w.id)}
            onDoubleClick={() => setEditWs(w)}
            title={t('Double-clic pour modifier')}
          >
            <span className="dot" style={{ background: w.color }} />
            <WsIcon name={w.icon} size={13} />
            {w.name}
          </button>
        ))}
        <button className="ws-pill" title={t('Nouvel espace de travail')} onClick={() => setEditWs('new')}>
          <Plus size={13} />
        </button>
      </div>
      <div className="spacer" />
      <div className="tb-actions">
        <UpdateIndicator />
        <IconButton
          title={t('Notifications')}
          size="sm"
          icon={
            <span style={{ position: 'relative', display: 'grid' }}>
              <Bell size={16} />
              {unread > 0 && <span className="count" style={{ position: 'absolute', top: -7, right: -9, transform: 'scale(.8)' }}>{unread > 9 ? '9+' : unread}</span>}
            </span>
          }
          onClick={() => setNotifOpen(!notifOpen)}
        />
        <IconButton
          title={winState.fullscreen ? t('Quitter le plein écran (F11)') : t('Plein écran (F11)')}
          size="sm"
          icon={winState.fullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
          onClick={() => api.window.fullscreen()}
        />
        <IconButton title={t('Verrouiller')} size="sm" icon={<Lock size={15} />} onClick={() => void logout()} />
      </div>
      <div className="win-controls">
        <button onClick={() => api.window.minimize()} aria-label={t('Réduire')}>
          <svg width="10" height="10">
            <path d="M0 5h10" stroke="currentColor" />
          </svg>
        </button>
        <button onClick={() => api.window.maximize()} aria-label={t('Agrandir')}>
          {winState.maximized ? <Copy size={12} /> : <svg width="10" height="10"><rect x=".5" y=".5" width="9" height="9" fill="none" stroke="currentColor" /></svg>}
        </button>
        <button className="close" onClick={() => api.window.close()} aria-label={t('Fermer')}>
          <svg width="10" height="10">
            <path d="M0 0l10 10M10 0L0 10" stroke="currentColor" />
          </svg>
        </button>
      </div>
      {editWs && <WorkspaceDialog ws={editWs === 'new' ? null : editWs} onClose={() => setEditWs(null)} />}
    </div>
  )
}

function WorkspaceDialog({ ws, onClose }: { ws: Workspace | null; onClose: () => void }) {
  const t = useT()
  const { addWorkspace, updateWorkspace, removeWorkspace, workspaces, confirm } = useSession()
  const [name, setName] = useState(ws?.name ?? '')
  const [color, setColor] = useState(ws?.color ?? ACCENT_PRESETS[1])
  const [icon, setIcon] = useState(ws?.icon ?? 'Briefcase')
  const [theme, setTheme] = useState(ws?.activity?.theme ?? '')
  const save = (): void => {
    if (!name.trim()) return
    if (ws) updateWorkspace(ws.id, { name, color, icon, activity: { ...ws.activity, theme: (theme || undefined) as ThemeId | undefined, accent: theme ? color : undefined } })
    else addWorkspace(name, color, icon)
    onClose()
  }
  return (
    <Modal
      title={ws ? t('Modifier l’espace de travail') : t('Nouvel espace de travail')}
      onClose={onClose}
      footer={
        <>
          {ws && workspaces.length > 1 && (
            <Button
              variant="danger"
              icon={<Trash2 size={15} />}
              onClick={async () => {
                if (await confirm({ title: t('Supprimer l’espace'), message: t('Les onglets de cet espace seront fermés.'), danger: true }, true)) {
                  removeWorkspace(ws.id)
                  onClose()
                }
              }}
            >
              {t('Supprimer')}
            </Button>
          )}
          <div className="grow" />
          <Button onClick={onClose}>{t('Annuler')}</Button>
          <Button variant="primary" onClick={save} disabled={!name.trim()}>
            {t('Enregistrer')}
          </Button>
        </>
      }
    >
      <Field label={t('Nom')}>
        <input className="input" autoFocus value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && save()} />
      </Field>
      <Field label={t('Icône')}>
        <div className="row wrap" style={{ gap: 6 }}>
          {Object.keys(WS_ICONS).map((k) => (
            <button key={k} className={cx('chip', icon === k && 'active')} onClick={() => setIcon(k)}>
              <WsIcon name={k} />
            </button>
          ))}
        </div>
      </Field>
      <Field label={t('Couleur')}>
        <div className="row wrap" style={{ gap: 6 }}>
          {ACCENT_PRESETS.map((c) => (
            <button key={c} className={cx('color-swatch', c === color && 'active')} style={{ background: c }} onClick={() => setColor(c)} />
          ))}
        </div>
      </Field>
      {ws && (
        <Field label={t('Profil d’activité : thème appliqué à l’ouverture')} hint={t('Laissez vide pour conserver le thème courant.')}>
          <select className="select" value={theme} onChange={(e) => setTheme(e.target.value)}>
            <option value="">{t('Aucun')}</option>
            {['hyper', 'midnight', 'aurora', 'ember', 'graphite', 'daylight'].map((th) => (
              <option key={th} value={th}>
                {th}
              </option>
            ))}
          </select>
        </Field>
      )}
    </Modal>
  )
}

function Sidebar() {
  const t = useT()
  const ws = useActiveWorkspace()
  const { openTab, profile, settings, updateSettings, notifications } = useSession()
  const runningVms = useVms((s) => s.vms.filter((v) => v.state === 'running').length)
  const activeModule = ws?.tabs.find((tb) => tb.id === ws.activeTabId)?.module
  const netAlerts = notifications.filter((n) => !n.read && n.source === 'network' && n.level === 'error').length
  const sections: { key: 'main' | 'domains' | 'tools'; label: string }[] = [
    { key: 'main', label: '' },
    { key: 'domains', label: t('Domaines') },
    { key: 'tools', label: t('Outils') }
  ]
  return (
    <nav className="sidebar">
      {sections.map((s) => (
        <div key={s.key}>
          {s.label && <div className="section">{s.label}</div>}
          {MODULES.filter((m) => m.section === s.key).map((m) => (
            <button key={m.id} className={cx('nav-item', activeModule === m.id && 'active')} onClick={() => openTab(m.id)} title={t(m.label)}>
              <m.icon size={18} />
              <span>{t(m.label)}</span>
              {m.id === 'virtualization' && runningVms > 0 && <span className="badge success">{runningVms}</span>}
              {m.id === 'network' && netAlerts > 0 && <span className="count badge">{netAlerts}</span>}
            </button>
          ))}
        </div>
      ))}
      <div className="grow" />
      <button className="nav-item" onClick={() => updateSettings({ sidebarCollapsed: !settings.sidebarCollapsed })} title={t('Réduire le menu')}>
        {settings.sidebarCollapsed ? <ChevronsRight size={18} /> : <ChevronsLeft size={18} />}
        <span>{t('Réduire le menu')}</span>
      </button>
      {profile && (
        <div className="profile-chip">
          <div className="avatar" style={{ background: profile.color }}>
            {profile.name.slice(0, 1).toUpperCase()}
          </div>
          {!settings.sidebarCollapsed && (
            <div className="grow" style={{ minWidth: 0 }}>
              <div className="ellipsis" style={{ fontWeight: 600 }}>
                {profile.name}
              </div>
              <div className="faint small">{t('Profil local')}</div>
            </div>
          )}
        </div>
      )}
    </nav>
  )
}

function tabTitle(tab: Tab, t: (s: string) => string): string {
  return tab.title ?? t(moduleById(tab.module).label)
}

function TabBar() {
  const t = useT()
  const ws = useActiveWorkspace()
  const { activateTab, closeTab, moveTab, prompt, updateTab } = useSession()
  const [drag, setDrag] = useState<number | null>(null)
  const [over, setOver] = useState<number | null>(null)
  if (!ws) return null
  return (
    <div className="tabbar">
      {ws.tabs.map((tab, i) => {
        const M = moduleById(tab.module)
        return (
          <div
            key={tab.id}
            className={cx('tab', tab.id === ws.activeTabId && 'active', over === i && drag !== i && 'drag-over')}
            onClick={() => activateTab(tab.id)}
            onAuxClick={(e) => e.button === 1 && closeTab(tab.id)}
            draggable
            onDragStart={() => setDrag(i)}
            onDragOver={(e) => (e.preventDefault(), setOver(i))}
            onDragEnd={() => (setDrag(null), setOver(null))}
            onDrop={() => {
              if (drag !== null) moveTab(drag, i)
              setDrag(null)
              setOver(null)
            }}
            onDoubleClick={async () => {
              const v = await prompt({ title: t('Renommer l’onglet'), label: t('Titre'), value: tabTitle(tab, t) })
              if (v !== null) updateTab(tab.id, { title: v || undefined })
            }}
            title={tabTitle(tab, t)}
          >
            <M.icon size={14} />
            <span className="label">{tabTitle(tab, t)}</span>
            <button
              className="x"
              title={t('Détacher dans une fenêtre')}
              onClick={(e) => {
                e.stopPropagation()
                api.window.detach(tab)
              }}
            >
              <ExternalLink size={12} />
            </button>
            <button
              className="x"
              title={t('Fermer')}
              onClick={(e) => {
                e.stopPropagation()
                closeTab(tab.id)
              }}
            >
              <X size={13} />
            </button>
          </div>
        )
      })}
    </div>
  )
}

/** Garde montés les onglets déjà visités (sessions SSH, lecture…), n'affiche que l'onglet actif. */
function Content() {
  const { workspaces, activeWorkspaceId } = useSession()
  const [visited, setVisited] = useState<Set<string>>(new Set())
  const ws = workspaces.find((w) => w.id === activeWorkspaceId)
  const activeId = ws?.activeTabId
  useEffect(() => {
    if (activeId && !visited.has(activeId)) setVisited(new Set(visited).add(activeId))
  }, [activeId, visited])
  const all = workspaces.flatMap((w) => w.tabs.map((tab) => ({ tab, wsId: w.id })))
  return (
    <div className="content">
      {all
        .filter(({ tab }) => visited.has(tab.id) || tab.id === activeId)
        .map(({ tab, wsId }) => {
          const M = moduleById(tab.module).component
          const active = wsId === activeWorkspaceId && tab.id === activeId
          return (
            <div key={tab.id} style={{ display: active ? 'contents' : 'none' }}>
              <Suspense
                fallback={
                  <div className="page" style={{ display: 'grid', placeItems: 'center' }}>
                    <Spinner />
                  </div>
                }
              >
                <M tab={tab} active={active} />
              </Suspense>
            </div>
          )
        })}
    </div>
  )
}

export function NotificationDrawer() {
  const t = useT()
  const { notifications, notifOpen, setNotifOpen, clearNotifications, settings, updateSettings } = useSession()
  if (!notifOpen) return null
  return (
    <div className="drawer">
      <header>
        <Bell size={16} />
        <h2>{t('Notifications')}</h2>
        <IconButton
          size="sm"
          title={settings.network.monitoring ? t('Suspendre la surveillance réseau') : t('Reprendre la surveillance réseau')}
          icon={settings.network.monitoring ? <Bell size={15} /> : <BellOff size={15} />}
          onClick={() => updateSettings({ network: { ...settings.network, monitoring: !settings.network.monitoring } })}
        />
        <IconButton size="sm" title={t('Tout effacer')} icon={<Trash2 size={15} />} onClick={clearNotifications} />
        <IconButton size="sm" title={t('Fermer')} icon={<X size={15} />} onClick={() => setNotifOpen(false)} />
      </header>
      <div className="list">
        {notifications.length === 0 && <div className="empty">{t('Aucune notification')}</div>}
        {notifications.map((n) => (
          <div key={n.id} className={cx('notif', !n.read && 'unread')}>
            <LevelIcon level={n.level} />
            <div className="grow">
              <div style={{ fontWeight: 600 }}>{n.title}</div>
              <div className="dim small selectable">{n.message}</div>
              <div className="faint small" style={{ marginTop: 3 }}>
                {timeAgo(n.createdAt, settings.language)} · {n.source}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

export function Toasts() {
  const { toasts, dismissToast } = useSession()
  return (
    <div className="toasts">
      {toasts.map((tt) => (
        <div key={tt.id} className="toast" onClick={() => dismissToast(tt.id)}>
          <LevelIcon level={tt.level} />
          <div className="grow">
            <div className="t-title">{tt.title}</div>
            {tt.message && <div className="t-msg">{tt.message}</div>}
          </div>
        </div>
      ))}
    </div>
  )
}

export function Dialogs() {
  const t = useT()
  const { confirmReq, promptReq } = useSession()
  const [value, setValue] = useState('')
  useEffect(() => setValue(promptReq?.value ?? ''), [promptReq])
  const closeConfirm = (ok: boolean): void => {
    confirmReq?.resolve(ok)
    useSession.setState({ confirmReq: null })
  }
  const closePrompt = (v: string | null): void => {
    promptReq?.resolve(v)
    useSession.setState({ promptReq: null })
  }
  return (
    <>
      {confirmReq && (
        <Modal
          title={confirmReq.title}
          onClose={() => closeConfirm(false)}
          icon={<LevelIcon level={confirmReq.danger ? 'error' : 'warning'} size={20} />}
          footer={
            <>
              <Button onClick={() => closeConfirm(false)}>{t('Annuler')}</Button>
              <Button autoFocus variant={confirmReq.danger ? 'danger-solid' : 'primary'} onClick={() => closeConfirm(true)}>
                {confirmReq.confirmLabel ?? t('Confirmer')}
              </Button>
            </>
          }
        >
          <div className="dim" style={{ lineHeight: 1.55, whiteSpace: 'pre-line' }}>
            {confirmReq.message}
          </div>
        </Modal>
      )}
      {promptReq && (
        <Modal
          title={promptReq.title}
          onClose={() => closePrompt(null)}
          icon={<Pencil size={18} />}
          footer={
            <>
              <Button onClick={() => closePrompt(null)}>{t('Annuler')}</Button>
              <Button variant="primary" onClick={() => closePrompt(value)}>
                {promptReq.confirmLabel ?? t('Valider')}
              </Button>
            </>
          }
        >
          <Field label={promptReq.label}>
            <input className="input" autoFocus value={value} onChange={(e) => setValue(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && closePrompt(value)} />
          </Field>
        </Modal>
      )}
    </>
  )
}

export function Shell() {
  const collapsed = useSession((s) => s.settings.sidebarCollapsed)
  return (
    <div className="app">
      <TitleBar />
      <div className={cx('body', collapsed && 'collapsed')}>
        <Sidebar />
        <main className="main">
          <TabBar />
          <Content />
          <PlayerBar />
        </main>
      </div>
      <NotificationDrawer />
      <Toasts />
      <Dialogs />
      <UpdateDialog />
    </div>
  )
}

/** Fenêtre détachée : un seul module, sans barre latérale. */
export function DetachedShell({ tab }: { tab: Tab }) {
  const t = useT()
  const M = moduleById(tab.module)
  return (
    <div className="app">
      <div className="titlebar">
        <div className="brand">
          <div className="logo" />
          <M.icon size={15} />
          <span style={{ letterSpacing: 0, fontWeight: 600, fontSize: 13 }}>{tabTitle(tab, t)}</span>
        </div>
        <div className="spacer" />
        <div className="tb-actions">
          <IconButton title={t('Plein écran (F11)')} size="sm" icon={<Maximize2 size={15} />} onClick={() => api.window.fullscreen()} />
        </div>
        <div className="win-controls">
          <button onClick={() => api.window.minimize()}>
            <svg width="10" height="10">
              <path d="M0 5h10" stroke="currentColor" />
            </svg>
          </button>
          <button onClick={() => api.window.maximize()}>
            <svg width="10" height="10">
              <rect x=".5" y=".5" width="9" height="9" fill="none" stroke="currentColor" />
            </svg>
          </button>
          <button className="close" onClick={() => api.window.close()}>
            <svg width="10" height="10">
              <path d="M0 0l10 10M10 0L0 10" stroke="currentColor" />
            </svg>
          </button>
        </div>
      </div>
      <main className="main" style={{ gridTemplateRows: '1fr' }}>
        <div className="content">
          <Suspense fallback={<Spinner />}>
            <M.component tab={tab} active />
          </Suspense>
        </div>
      </main>
      <Toasts />
      <Dialogs />
    </div>
  )
}
