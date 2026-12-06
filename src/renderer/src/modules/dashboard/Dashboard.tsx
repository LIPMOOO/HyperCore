import { useEffect, useMemo, useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  Bell,
  Boxes,
  Clock,
  Cpu,
  GraduationCap,
  GripVertical,
  LayoutGrid,
  MemoryStick,
  Music2,
  Network,
  Pause,
  Play,
  Plus,
  Server,
  SkipForward,
  Trash2,
  Workflow,
  Zap
} from 'lucide-react'
import type { CourseMeta, ServerEntry, ServerStatus, WidgetInstance, WidgetSize, WidgetType } from '@shared/types'
import { defaultWidgets } from '@shared/defaults'
import type { ModuleProps } from '../../lib/modules'
import { api } from '../../lib/api'
import { useLang, useT } from '../../lib/i18n'
import { cx, formatMB, formatUptime, timeAgo, uid } from '../../lib/util'
import { useActiveWorkspace, useSession } from '../../stores/session'
import { useVms } from '../../stores/vms'
import { useNetwork } from '../../stores/network'
import { usePlayer } from '../../stores/player'
import { useAutomations, runAutomation } from '../automation/engine'
import { Badge, Button, IconButton, LevelIcon, Meter, Modal, Ring, Sparkline } from '../../components/ui'
import { Cover } from '../music/PlayerBar'
import { Visualizer } from '../music/Visualizer'
import './dashboard.css'
import { N_ } from '@shared/i18n'

const WIDGETS: { type: WidgetType; label: string; icon: typeof Cpu; size: WidgetSize }[] = [
  { type: 'clock', label: N_('Horloge'), icon: Clock, size: 's' },
  { type: 'cpu', label: N_('Utilisation CPU'), icon: Cpu, size: 's' },
  { type: 'ram', label: N_('Utilisation RAM'), icon: MemoryStick, size: 's' },
  { type: 'vmCount', label: N_('VM actives'), icon: Boxes, size: 's' },
  { type: 'vmStates', label: N_('État des machines'), icon: Boxes, size: 'l' },
  { type: 'servers', label: N_('État des serveurs'), icon: Server, size: 'm' },
  { type: 'network', label: N_('Réseau'), icon: Network, size: 'm' },
  { type: 'music', label: N_('Lecteur musical'), icon: Music2, size: 'm' },
  { type: 'academy', label: N_('Academy'), icon: GraduationCap, size: 'm' },
  { type: 'notifications', label: N_('Notifications'), icon: Bell, size: 'm' },
  { type: 'automations', label: N_('Automatisations'), icon: Workflow, size: 'm' },
  { type: 'quick', label: N_('Actions rapides'), icon: Zap, size: 'm' }
]

function ClockWidget() {
  const lang = useLang()
  const [now, setNow] = useState(new Date())
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(id)
  }, [])
  const host = useVms((s) => s.host)
  return (
    <div className="w-clock">
      <div className="time">{now.toLocaleTimeString(lang, { hour: '2-digit', minute: '2-digit' })}</div>
      <div className="dim">{now.toLocaleDateString(lang, { weekday: 'long', day: 'numeric', month: 'long' })}</div>
      {host && <div className="faint small" style={{ marginTop: 6 }}>{host.hostname} · {formatUptime(host.uptimeSec)}</div>}
    </div>
  )
}

function CpuWidget() {
  const t = useT()
  const { host, hostHistory } = useVms()
  return (
    <div className="w-metric">
      <Ring value={host?.cpu ?? 0} label={`${Math.round(host?.cpu ?? 0)}%`} sub="CPU" />
      <div className="grow" style={{ minWidth: 0 }}>
        <div className="faint small ellipsis">{host?.cpuModel}</div>
        <div className="small dim">{t('{n} cœurs logiques', { n: host?.cores ?? 0 })}</div>
        <Sparkline values={hostHistory.cpu} height={36} />
      </div>
    </div>
  )
}

function RamWidget() {
  const { host, hostHistory } = useVms()
  const p = host ? (host.memUsedMB / host.memTotalMB) * 100 : 0
  return (
    <div className="w-metric">
      <Ring value={p} label={`${Math.round(p)}%`} sub="RAM" />
      <div className="grow">
        <div className="small dim">
          {formatMB(host?.memUsedMB)} / {formatMB(host?.memTotalMB)}
        </div>
        <Sparkline values={hostHistory.ram} height={36} color="#38bdf8" />
      </div>
    </div>
  )
}

function VmCountWidget() {
  const t = useT()
  const vms = useVms((s) => s.vms)
  const running = vms.filter((v) => v.state === 'running').length
  const openTab = useSession((s) => s.openTab)
  return (
    <div className="w-count" onClick={() => openTab('virtualization')}>
      <div className="big">{running}</div>
      <div className="dim">{t('machines actives sur {n}', { n: vms.length })}</div>
      <div className="row small faint" style={{ gap: 12, marginTop: 8 }}>
        <span>
          <span className="dot paused" /> {vms.filter((v) => v.state === 'paused' || v.state === 'saved').length} {t('en pause')}
        </span>
        <span>
          <span className="dot stopped" /> {vms.filter((v) => v.state === 'stopped').length} {t('arrêtées')}
        </span>
      </div>
    </div>
  )
}

function VmStatesWidget() {
  const t = useT()
  const { vms, pending, run } = useVms()
  const openTab = useSession((s) => s.openTab)
  if (!vms.length) return <div className="empty small">{t('Aucune machine virtuelle détectée')}</div>
  return (
    <div className="w-vms">
      {vms.slice(0, 8).map((vm) => (
        <div key={vm.key} className="w-vm" onClick={() => openTab('virtualization', { vm: vm.key }, vm.name)}>
          <span className={cx('dot', vm.state)} />
          <div className="grow" style={{ minWidth: 0 }}>
            <div className="ellipsis" style={{ fontWeight: 500 }}>
              {vm.name}
            </div>
            <div className="faint small ellipsis">
              {vm.provider} · {vm.os ?? '—'}
            </div>
          </div>
          {vm.state === 'running' && vm.cpuUsage !== undefined && (
            <div style={{ width: 80 }}>
              <div className="faint small">CPU {Math.round(vm.cpuUsage)}%</div>
              <Meter value={vm.cpuUsage} />
            </div>
          )}
          <IconButton
            size="sm"
            title={vm.state === 'running' ? t('Mettre en pause') : t('Démarrer')}
            loading={Boolean(pending[vm.key])}
            icon={vm.state === 'running' ? <Pause size={14} /> : <Play size={14} />}
            onClick={(e) => {
              e.stopPropagation()
              void run(vm, vm.state === 'running' ? 'pause' : 'start')
            }}
          />
        </div>
      ))}
    </div>
  )
}

function ServersWidget() {
  const t = useT()
  const [servers, setServers] = useState<ServerEntry[]>([])
  const [status, setStatus] = useState<Record<string, ServerStatus>>({})
  const openTab = useSession((s) => s.openTab)
  useEffect(() => {
    let alive = true
    const load = async (): Promise<void> => {
      const list = await api.store.get<ServerEntry[]>('servers', [])
      if (!alive) return
      setServers(list)
      const st = await api.servers.check(false).catch(() => [])
      if (alive) setStatus(Object.fromEntries(st.map((s) => [s.id, s])))
    }
    void load()
    const id = setInterval(load, 60_000)
    return () => {
      alive = false
      clearInterval(id)
    }
  }, [])
  if (!servers.length)
    return (
      <div className="empty small">
        {t('Aucun serveur enregistré')}
        <Button size="sm" onClick={() => openTab('sysadmin')}>
          {t('Ajouter un serveur')}
        </Button>
      </div>
    )
  return (
    <div className="col" style={{ gap: 4 }}>
      {servers.slice(0, 6).map((s) => {
        const st = status[s.id]
        return (
          <div key={s.id} className="list-item" onClick={() => openTab('sysadmin', { server: s.id }, s.name)}>
            <span className={cx('dot', st ? (st.reachable ? 'up' : 'down') : 'unknown')} />
            <div className="grow ellipsis">{s.name}</div>
            <span className="faint small mono">{st?.latencyMs !== undefined ? `${st.latencyMs} ms` : s.host}</span>
          </div>
        )
      })}
    </div>
  )
}

function NetworkWidget() {
  const t = useT()
  const { devices, status } = useNetwork()
  const openTab = useSession((s) => s.openTab)
  const monitored = devices.filter((d) => d.check !== 'none')
  const down = monitored.filter((d) => status[d.id]?.state === 'down')
  const up = monitored.filter((d) => status[d.id]?.state === 'up')
  return (
    <div className="col" style={{ gap: 10 }} onClick={() => openTab('network')}>
      <div className="row" style={{ gap: 18 }}>
        <div>
          <div className="big-n lvl-success">{up.length}</div>
          <div className="faint small">{t('en ligne')}</div>
        </div>
        <div>
          <div className={cx('big-n', down.length ? 'lvl-error' : 'faint')}>{down.length}</div>
          <div className="faint small">{t('injoignables')}</div>
        </div>
        <div>
          <div className="big-n">{monitored.length}</div>
          <div className="faint small">{t('surveillés')}</div>
        </div>
      </div>
      {down.slice(0, 3).map((d) => (
        <div key={d.id} className="callout danger small" style={{ padding: '8px 10px' }}>
          <LevelIcon level="error" size={15} /> {d.name} <span className="faint mono">{d.host}</span>
        </div>
      ))}
      {!down.length && monitored.length > 0 && <div className="callout success small" style={{ padding: '8px 10px' }}>{t('Tous les équipements répondent')}</div>}
    </div>
  )
}

function MusicWidget() {
  const t = useT()
  const p = usePlayer()
  const openTab = useSession((s) => s.openTab)
  const cur = p.current
  return (
    <div className="w-music">
      <div className="viz-bg">
        <Visualizer style="bars" height={110} subtle />
      </div>
      <div className="row" style={{ position: 'relative' }}>
        {cur?.kind === 'track' ? <Cover trackId={cur.track.id} hasCover={cur.track.hasCover} size={64} /> : <Cover radio={cur?.kind === 'radio' ? cur.station.favicon : undefined} size={64} />}
        <div className="grow" style={{ minWidth: 0 }}>
          <div className="ellipsis" style={{ fontWeight: 600, fontSize: 15 }}>
            {cur ? (cur.kind === 'track' ? cur.track.title : cur.station.name) : t('Rien en lecture')}
          </div>
          <div className="dim small ellipsis">{cur ? (cur.kind === 'track' ? cur.track.artist : t('Radio en direct')) : t('{n} titres dans la bibliothèque', { n: p.library.length })}</div>
          <div className="row" style={{ gap: 4, marginTop: 8 }}>
            <Button size="sm" variant="primary" iconOnly icon={p.playing ? <Pause size={14} /> : <Play size={14} />} onClick={p.toggle} title={t('Lecture')} />
            <IconButton size="sm" title={t('Suivant')} icon={<SkipForward size={14} />} onClick={() => p.next()} disabled={cur?.kind !== 'track'} />
            <Button size="sm" variant="ghost" onClick={() => openTab('music')}>
              {t('Ouvrir Music')}
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}

function AcademyWidget() {
  const t = useT()
  const [catalog, setCatalog] = useState<CourseMeta[]>([])
  const [progress, setProgress] = useState<Record<string, string[]>>({})
  const openTab = useSession((s) => s.openTab)
  const lang = useLang()
  useEffect(() => {
    void api.academy.catalog(lang).then(setCatalog).catch(() => undefined)
    void api.store.get<Record<string, string[]>>('progress', {}).then(setProgress)
  }, [lang])
  const started = catalog.filter((c) => progress[c.id]?.length).slice(0, 3)
  const list = started.length ? started : catalog.slice(0, 3)
  return (
    <div className="col" style={{ gap: 4 }}>
      <div className="faint small">{started.length ? t('Reprendre') : t('Suggestions')}</div>
      {list.map((c) => {
        const done = progress[c.id]?.length ?? 0
        return (
          <div key={c.id} className="list-item" onClick={() => openTab('academy', { course: c.id }, c.title)}>
            <GraduationCap size={16} className="faint" />
            <div className="grow" style={{ minWidth: 0 }}>
              <div className="ellipsis">{c.title}</div>
              <Meter value={done} max={c.chapters.length} />
            </div>
            <span className="faint small">
              {done}/{c.chapters.length}
            </span>
          </div>
        )
      })}
      {!catalog.length && <div className="empty small">{t('Catalogue indisponible')}</div>}
    </div>
  )
}

function NotificationsWidget() {
  const t = useT()
  const lang = useLang()
  const notifications = useSession((s) => s.notifications)
  if (!notifications.length) return <div className="empty small">{t('Aucune notification')}</div>
  return (
    <div className="col" style={{ gap: 6 }}>
      {notifications.slice(0, 5).map((n) => (
        <div key={n.id} className="row small" style={{ alignItems: 'flex-start' }}>
          <LevelIcon level={n.level} size={15} />
          <div className="grow" style={{ minWidth: 0 }}>
            <div className="ellipsis">{n.title}</div>
            <div className="faint ellipsis">{n.message}</div>
          </div>
          <span className="faint">{timeAgo(n.createdAt, lang)}</span>
        </div>
      ))}
    </div>
  )
}

function AutomationsWidget() {
  const t = useT()
  const { list, running } = useAutomations()
  const openTab = useSession((s) => s.openTab)
  if (!list.length)
    return (
      <div className="empty small">
        {t('Aucune automatisation')}
        <Button size="sm" onClick={() => openTab('automation')}>
          {t('Créer')}
        </Button>
      </div>
    )
  return (
    <div className="col" style={{ gap: 4 }}>
      {list.slice(0, 5).map((a) => (
        <div key={a.id} className="list-item">
          <Workflow size={15} className={a.enabled ? 'lvl-info' : 'faint'} />
          <div className="grow ellipsis">{a.name}</div>
          {a.lastResult && <Badge tone={a.lastResult === 'ok' ? 'success' : 'danger'}>{a.lastResult === 'ok' ? 'OK' : t('Erreur')}</Badge>}
          <IconButton size="sm" title={t('Exécuter')} loading={running[a.id]} icon={<Play size={13} />} onClick={() => void runAutomation(a)} />
        </div>
      ))}
    </div>
  )
}

function QuickWidget() {
  const t = useT()
  const openTab = useSession((s) => s.openTab)
  const items: [string, typeof Cpu, () => void][] = [
    [t('Nouvelle VM'), Boxes, () => openTab('virtualization', { create: '1' })],
    [t('Terminal SSH'), Server, () => openTab('sysadmin')],
    [t('Carte réseau'), Network, () => openTab('network')],
    [t('Reprendre un cours'), GraduationCap, () => openTab('academy')],
    [t('Ambiance musicale'), Music2, () => openTab('music')],
    [t('Automatiser'), Workflow, () => openTab('automation')]
  ]
  return (
    <div className="w-quick">
      {items.map(([label, I, fn]) => (
        <button key={label} className="quick-btn" onClick={fn}>
          <I size={18} />
          <span>{label}</span>
        </button>
      ))}
    </div>
  )
}

const RENDER: Record<WidgetType, () => React.ReactElement> = {
  clock: ClockWidget,
  cpu: CpuWidget,
  ram: RamWidget,
  vmCount: VmCountWidget,
  vmStates: VmStatesWidget,
  servers: ServersWidget,
  network: NetworkWidget,
  music: MusicWidget,
  academy: AcademyWidget,
  notifications: NotificationsWidget,
  automations: AutomationsWidget,
  quick: QuickWidget
}

export default function Dashboard(_props: ModuleProps) {
  const t = useT()
  const ws = useActiveWorkspace()
  const { setWidgets, profile } = useSession()
  const [edit, setEdit] = useState(false)
  const [adding, setAdding] = useState(false)
  const [drag, setDrag] = useState<number | null>(null)
  const widgets = ws?.widgets ?? defaultWidgets()
  const lang = useLang()
  const greeting = useMemo(() => {
    const h = new Date().getHours()
    return h < 6 ? t('Bonne nuit') : h < 18 ? t('Bonjour') : t('Bonsoir')
  }, [t])

  useEffect(() => {
    if (!useAutomations.getState().loaded) void useAutomations.getState().load()
  }, [])

  const update = (list: WidgetInstance[]): void => setWidgets(list)
  const move = (i: number, d: number): void => {
    const list = [...widgets]
    const j = i + d
    if (j < 0 || j >= list.length) return
    ;[list[i], list[j]] = [list[j], list[i]]
    update(list)
  }

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>
            {greeting}, {profile?.name}
          </h1>
          <div className="sub">
            {new Date().toLocaleDateString(lang, { weekday: 'long', day: 'numeric', month: 'long' })} · {ws?.name}
          </div>
        </div>
        <div className="actions">
          {edit && (
            <>
              <Button icon={<Plus size={15} />} onClick={() => setAdding(true)}>
                {t('Ajouter un widget')}
              </Button>
              <Button variant="ghost" onClick={() => update(defaultWidgets())}>
                {t('Réinitialiser')}
              </Button>
            </>
          )}
          <Button variant={edit ? 'primary' : 'default'} icon={<LayoutGrid size={15} />} onClick={() => setEdit(!edit)}>
            {edit ? t('Terminer') : t('Personnaliser')}
          </Button>
        </div>
      </div>

      <div className={cx('dash-grid', edit && 'editing')}>
        {widgets.map((w, i) => {
          const def = WIDGETS.find((d) => d.type === w.type)
          const R = RENDER[w.type]
          if (!def || !R) return null
          return (
            <section
              key={w.id}
              className={cx('card widget anim-in', `size-${w.size}`)}
              style={{ animationDelay: `${i * 30}ms` }}
              draggable={edit}
              onDragStart={() => setDrag(i)}
              onDragOver={(e) => edit && e.preventDefault()}
              onDrop={() => {
                if (drag === null || drag === i) return
                const list = [...widgets]
                const [x] = list.splice(drag, 1)
                list.splice(i, 0, x)
                update(list)
                setDrag(null)
              }}
            >
              <h3>
                {edit && <GripVertical size={14} style={{ cursor: 'grab' }} />}
                <def.icon size={14} />
                {t(def.label)}
                {edit && (
                  <span className="right row" style={{ gap: 2 }}>
                    <select
                      className="select"
                      style={{ height: 24, width: 'auto', padding: '0 6px', fontSize: 11 }}
                      value={w.size}
                      onChange={(e) => update(widgets.map((x) => (x.id === w.id ? { ...x, size: e.target.value as WidgetSize } : x)))}
                    >
                      <option value="s">S</option>
                      <option value="m">M</option>
                      <option value="l">L</option>
                      <option value="w">XL</option>
                    </select>
                    <IconButton size="sm" title={t('Monter')} icon={<ArrowUp size={13} />} onClick={() => move(i, -1)} />
                    <IconButton size="sm" title={t('Descendre')} icon={<ArrowDown size={13} />} onClick={() => move(i, 1)} />
                    <IconButton size="sm" title={t('Retirer')} icon={<Trash2 size={13} />} onClick={() => update(widgets.filter((x) => x.id !== w.id))} />
                  </span>
                )}
              </h3>
              <R />
            </section>
          )
        })}
      </div>

      {adding && (
        <Modal title={t('Ajouter un widget')} onClose={() => setAdding(false)} wide>
          <div className="widget-picker">
            {WIDGETS.map((w) => (
              <button
                key={w.type}
                className="quick-btn"
                onClick={() => {
                  update([...widgets, { id: uid(), type: w.type, size: w.size }])
                  setAdding(false)
                }}
              >
                <w.icon size={20} />
                <span>{t(w.label)}</span>
              </button>
            ))}
          </div>
        </Modal>
      )}
    </div>
  )
}
