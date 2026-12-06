import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Background,
  BackgroundVariant,
  Controls,
  Handle,
  MiniMap,
  Position,
  ReactFlow,
  ReactFlowProvider,
  type Connection,
  type Edge,
  type Node,
  type NodeChangeset,
  type NodeProps
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import {
  Cloud,
  Cpu,
  HardDrive,
  Laptop,
  Monitor,
  Network as NetIcon,
  Plus,
  Printer,
  Radar,
  RefreshCw,
  Router,
  Server,
  Shield,
  Trash2,
  Wifi,
  Wrench,
  Box,
  CircuitBoard,
  Play
} from 'lucide-react'
import type { NetDevice, NetDeviceType, NetToolId, ScanResult } from '@shared/types'
import type { ModuleProps } from '../../lib/modules'
import { api } from '../../lib/api'
import { useT } from '../../lib/i18n'
import { cx, timeAgo, uid } from '../../lib/util'
import { attempt, useSession } from '../../stores/session'
import { useNetwork } from '../../stores/network'
import { Badge, Button, Callout, Empty, Field, IconButton, Modal, Segmented, Spinner } from '../../components/ui'
import './network.css'
import { N_ } from '@shared/i18n'

export const DEVICE_ICONS: Record<NetDeviceType, typeof Router> = {
  router: Router,
  switch: NetIcon,
  firewall: Shield,
  ap: Wifi,
  server: Server,
  pc: Monitor,
  laptop: Laptop,
  printer: Printer,
  nas: HardDrive,
  iot: CircuitBoard,
  vm: Box,
  cloud: Cloud,
  other: Cpu
}

const TYPE_LABEL: Record<NetDeviceType, string> = {
  router: N_('Routeur'),
  switch: N_('Switch'),
  firewall: 'Pare-feu',
  ap: N_('Point d’accès'),
  server: N_('Serveur'),
  pc: N_('Poste fixe'),
  laptop: N_('Portable'),
  printer: N_('Imprimante'),
  nas: 'NAS',
  iot: N_('Objet connecté'),
  vm: N_('Machine virtuelle'),
  cloud: 'Internet / Cloud',
  other: N_('Autre')
}

type DeviceNodeData = { device: NetDevice; state: 'up' | 'down' | 'unknown'; latency?: number }

function DeviceNode({ data, selected }: NodeProps<Node<DeviceNodeData>>) {
  const I = DEVICE_ICONS[data.device.type]
  return (
    <div className={cx('net-node', data.state, selected && 'selected')}>
      <Handle type="target" position={Position.Top} />
      <div className="net-ico">
        <I size={22} />
        <span className={cx('dot', data.state)} />
      </div>
      <div className="net-name">{data.device.name}</div>
      <div className="net-host mono">
        {data.device.host}
        {data.latency !== undefined && data.state === 'up' ? ` · ${data.latency} ms` : ''}
      </div>
      {data.device.demo && <span className="tag-demo">DÉMO</span>}
      <Handle type="source" position={Position.Bottom} />
    </div>
  )
}

const nodeTypes = { device: DeviceNode }

function DeviceForm({ initial, onClose }: { initial: NetDevice; onClose: () => void }) {
  const t = useT()
  const { upsertDevice, removeDevice } = useNetwork()
  const confirm = useSession((s) => s.confirm)
  const [d, setD] = useState(initial)
  const set = <K extends keyof NetDevice>(k: K, v: NetDevice[K]): void => setD((x) => ({ ...x, [k]: v }))
  const isNew = !useNetwork.getState().devices.some((x) => x.id === initial.id)
  return (
    <Modal
      title={isNew ? t('Ajouter un équipement') : t('Modifier l’équipement')}
      onClose={onClose}
      footer={
        <>
          {!isNew && (
            <Button
              variant="danger"
              icon={<Trash2 size={15} />}
              onClick={async () => {
                if (await confirm({ title: t('Supprimer « {name} » ?', { name: d.name }), message: t('L’équipement et ses liens seront retirés de la carte.'), danger: true }, true)) {
                  removeDevice(d.id)
                  onClose()
                }
              }}
            >
              {t('Supprimer')}
            </Button>
          )}
          <div className="grow" />
          <Button onClick={onClose}>{t('Annuler')}</Button>
          <Button
            variant="primary"
            disabled={!d.name.trim()}
            onClick={() => {
              upsertDevice({ ...d, demo: d.demo && d.host === initial.host ? d.demo : undefined })
              onClose()
            }}
          >
            {t('Enregistrer')}
          </Button>
        </>
      }
    >
      <div className="grid" style={{ gridTemplateColumns: '1fr 1fr' }}>
        <Field label={t('Nom')}>
          <input className="input" autoFocus value={d.name} onChange={(e) => set('name', e.target.value)} />
        </Field>
        <Field label={t('Adresse IP / nom d’hôte')}>
          <input className="input mono" value={d.host} onChange={(e) => set('host', e.target.value.trim())} />
        </Field>
      </div>
      <Field label={t('Type')}>
        <div className="row wrap" style={{ gap: 6 }}>
          {(Object.keys(DEVICE_ICONS) as NetDeviceType[]).map((k) => {
            const I = DEVICE_ICONS[k]
            return (
              <button key={k} className={cx('chip', d.type === k && 'active')} onClick={() => set('type', k)}>
                <I size={14} /> {t(TYPE_LABEL[k])}
              </button>
            )
          })}
        </div>
      </Field>
      <div className="grid" style={{ gridTemplateColumns: '1fr 1fr 1fr' }}>
        <Field label={t('Surveillance')}>
          <select className="select" value={d.check} onChange={(e) => set('check', e.target.value as NetDevice['check'])}>
            <option value="ping">Ping (ICMP)</option>
            <option value="tcp">{t('Port TCP')}</option>
            <option value="none">{t('Aucune')}</option>
          </select>
        </Field>
        <Field label={t('Port')}>
          <input className="input" type="number" disabled={d.check !== 'tcp'} value={d.port ?? ''} onChange={(e) => set('port', Number(e.target.value) || undefined)} placeholder="443" />
        </Field>
        <Field label={t('Adresse MAC')}>
          <input className="input mono" value={d.mac ?? ''} onChange={(e) => set('mac', e.target.value || undefined)} placeholder="aa:bb:cc:dd:ee:ff" />
        </Field>
      </div>
      <Field label={t('Notes')}>
        <textarea className="textarea" rows={2} value={d.notes ?? ''} onChange={(e) => set('notes', e.target.value || undefined)} />
      </Field>
    </Modal>
  )
}

function ScanDialog({ onClose }: { onClose: () => void }) {
  const t = useT()
  const { devices, upsertDevice } = useNetwork()
  const [cidr, setCidr] = useState('')
  const [subnets, setSubnets] = useState<string[]>([])
  const [results, setResults] = useState<ScanResult[] | null>(null)
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
  const [busy, setBusy] = useState(false)
  const [picked, setPicked] = useState<Set<string>>(new Set())
  useEffect(() => {
    void api.net.subnets().then((s) => {
      setSubnets(s)
      if (s[0]) setCidr(s[0])
    })
    return api.on.scanProgress(setProgress)
  }, [])
  const known = new Set(devices.map((d) => d.host))
  return (
    <Modal
      title={t('Découvrir les équipements du réseau')}
      onClose={onClose}
      wide
      icon={<Radar size={18} />}
      footer={
        <>
          <Button onClick={onClose}>{t('Fermer')}</Button>
          <Button
            variant="primary"
            disabled={!picked.size}
            onClick={() => {
              let i = 0
              for (const r of results ?? []) {
                if (!picked.has(r.host)) continue
                upsertDevice({
                  id: uid(),
                  name: r.hostname?.split('.')[0] || r.host,
                  host: r.host,
                  type: r.host.endsWith('.1') ? 'router' : 'pc',
                  check: 'ping',
                  mac: r.mac,
                  x: 80 + (i % 6) * 170,
                  y: 620 + Math.floor(i / 6) * 130
                })
                i++
              }
              onClose()
            }}
          >
            {t('Ajouter {n} équipement(s)', { n: picked.size })}
          </Button>
        </>
      }
    >
      <div className="row">
        <Field label={t('Plage à analyser')} className="grow">
          <input className="input mono" value={cidr} onChange={(e) => setCidr(e.target.value)} placeholder="192.168.1.0/24" list="subnets" />
          <datalist id="subnets">
            {subnets.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
        </Field>
        <Button
          variant="primary"
          style={{ alignSelf: 'flex-end' }}
          loading={busy}
          icon={<Radar size={15} />}
          onClick={async () => {
            setBusy(true)
            setResults(null)
            const r = await attempt(() => api.net.scan(cidr), t('Analyse impossible'))
            setBusy(false)
            setProgress(null)
            if (r) {
              setResults(r)
              setPicked(new Set(r.filter((x) => !known.has(x.host)).map((x) => x.host)))
            }
          }}
        >
          {t('Analyser')}
        </Button>
      </div>
      {busy && progress && (
        <div className="col" style={{ gap: 6 }}>
          <div className="small dim">{t('{d} / {n} adresses testées', { d: progress.done, n: progress.total })}</div>
          <div className="meter">
            <div style={{ width: `${(progress.done / progress.total) * 100}%` }} />
          </div>
        </div>
      )}
      {results && (
        <div style={{ maxHeight: 340, overflow: 'auto' }}>
          <table className="table">
            <thead>
              <tr>
                <th />
                <th>{t('Adresse')}</th>
                <th>{t('Nom')}</th>
                <th>MAC</th>
                <th>{t('Latence')}</th>
              </tr>
            </thead>
            <tbody>
              {results.map((r) => (
                <tr
                  key={r.host}
                  className="clickable"
                  onClick={() => {
                    const s = new Set(picked)
                    if (s.has(r.host)) s.delete(r.host)
                    else s.add(r.host)
                    setPicked(s)
                  }}
                >
                  <td>
                    <input type="checkbox" readOnly checked={picked.has(r.host)} />
                  </td>
                  <td className="mono">{r.host}</td>
                  <td>
                    {r.hostname ?? '—'} {known.has(r.host) && <Badge>{t('déjà sur la carte')}</Badge>}
                  </td>
                  <td className="mono small">{r.mac ?? '—'}</td>
                  <td>{r.latencyMs} ms</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!results.length && <div className="empty small">{t('Aucun équipement n’a répondu')}</div>}
        </div>
      )}
      <Callout tone="info">{t('L’analyse envoie un ping à chaque adresse de la plage. N’analysez que des réseaux dont vous avez la responsabilité.')}</Callout>
    </Modal>
  )
}

const TOOLS: { id: NetToolId; label: string; placeholder: string; needsTarget: boolean }[] = [
  { id: 'ping', label: N_('Ping'), placeholder: '192.168.1.1', needsTarget: true },
  { id: 'traceroute', label: N_('Traceroute'), placeholder: '1.1.1.1', needsTarget: true },
  { id: 'dns', label: 'DNS', placeholder: 'exemple.fr', needsTarget: true },
  { id: 'ports', label: N_('Ports'), placeholder: '192.168.1.20', needsTarget: true },
  { id: 'interfaces', label: N_('Interfaces locales'), placeholder: '', needsTarget: false },
  { id: 'wol', label: 'Wake-on-LAN', placeholder: 'aa:bb:cc:dd:ee:ff', needsTarget: true }
]

function Tools({ initialTarget }: { initialTarget?: string }) {
  const t = useT()
  const [tool, setTool] = useState<NetToolId>('ping')
  const [target, setTarget] = useState(initialTarget ?? '')
  const [out, setOut] = useState<string>('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (initialTarget) setTarget(initialTarget)
  }, [initialTarget])
  const def = TOOLS.find((x) => x.id === tool)!
  const run = async (): Promise<void> => {
    setBusy(true)
    setOut('')
    try {
      setOut(await api.net.tool(tool, target.trim()))
    } catch (e) {
      setOut(`✖ ${(e as Error).message}`)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="col" style={{ gap: 12 }}>
      <div className="row wrap" style={{ gap: 6 }}>
        {TOOLS.map((x) => (
          <button key={x.id} className={cx('chip', tool === x.id && 'active')} onClick={() => setTool(x.id)}>
            {t(x.label)}
          </button>
        ))}
      </div>
      <div className="row">
        {def.needsTarget && <input className="input mono" value={target} placeholder={def.placeholder} onChange={(e) => setTarget(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && void run()} />}
        <Button variant="primary" icon={<Play size={14} />} loading={busy} disabled={def.needsTarget && !target.trim()} onClick={() => void run()}>
          {t('Lancer')}
        </Button>
      </div>
      <pre className="tool-out selectable">{busy ? t('Exécution…') : out || t('Le résultat s’affichera ici.')}</pre>
    </div>
  )
}

function NetworkInner({ tab: _tab }: ModuleProps) {
  const t = useT()
  const { devices, links, status, loaded, save, addLink, removeLink } = useNetwork()
  const { settings, updateSettings } = useSession()
  const lang = settings.language
  const [view, setView] = useState<'map' | 'list' | 'tools'>('map')
  const [editing, setEditing] = useState<NetDevice | null>(null)
  const [scanning, setScanning] = useState(false)
  const [selected, setSelected] = useState<string | null>(null)
  const [nodes, setNodes] = useState<Node<DeviceNodeData>[]>([])

  useEffect(() => {
    setNodes((cur) =>
      devices.map((d) => {
        const st = status[d.id]
        const prev = cur.find((n) => n.id === d.id)
        return {
          id: d.id,
          type: 'device',
          position: prev?.dragging ? prev.position : { x: d.x, y: d.y },
          selected: prev?.selected,
          data: { device: d, state: d.check === 'none' ? 'unknown' : (st?.state ?? 'unknown'), latency: st?.latencyMs }
        }
      })
    )
  }, [devices, status])

  const edges: Edge[] = useMemo(
    () =>
      links.map((l) => {
        const down = status[l.source]?.state === 'down' || status[l.target]?.state === 'down'
        return {
          id: l.id,
          source: l.source,
          target: l.target,
          label: l.label,
          animated: !down,
          className: down ? 'edge-down' : 'edge-up',
          style: { strokeWidth: 2 }
        }
      }),
    [links, status]
  )

  const onNodesChange = useCallback((changeset: NodeChangeset<Node<DeviceNodeData>>) => {
    setNodes((ns) => changeset.applyTo(ns))
    const ends = changeset.toArray().filter((c) => c.type === 'position' && !c.dragging && c.position)
    if (ends.length) {
      const st = useNetwork.getState()
      const moved = st.devices.map((d) => {
        const c = ends.find((x) => x.type === 'position' && x.id === d.id)
        return c && c.type === 'position' && c.position ? { ...d, x: Math.round(c.position.x), y: Math.round(c.position.y) } : d
      })
      st.save(moved, st.links)
    }
  }, [])

  const onConnect = useCallback((c: Connection) => {
    if (c.source && c.target && c.source !== c.target) addLink({ id: uid(), source: c.source, target: c.target })
  }, [addLink])

  const monitored = devices.filter((d) => d.check !== 'none')
  const down = monitored.filter((d) => status[d.id]?.state === 'down')
  const sel = devices.find((d) => d.id === selected)

  const newDevice = (): NetDevice => ({ id: uid(), name: '', host: '', type: 'pc', check: 'ping', x: 100 + Math.random() * 400, y: 100 + Math.random() * 300 })

  return (
    <div className="page flush net-page">
      <div className="net-head">
        <div>
          <h1>{t('Supervision réseau')}</h1>
          <div className="sub">
            {t('{n} équipements · {s} surveillés', { n: devices.length, s: monitored.length })}
            {down.length > 0 ? <span className="lvl-error"> · {t('{n} injoignable(s)', { n: down.length })}</span> : monitored.length > 0 && <span className="lvl-success"> · {t('tout est en ligne')}</span>}
          </div>
        </div>
        <Segmented
          value={view}
          onChange={setView}
          options={[
            { value: 'map', label: t('Carte') },
            { value: 'list', label: t('Équipements') },
            { value: 'tools', label: t('Outils') }
          ]}
        />
        <div className="actions">
          <Button
            variant="ghost"
            title={t('Surveillance toutes les {n} s', { n: settings.network.monitorIntervalSec })}
            onClick={() => updateSettings({ network: { ...settings.network, monitoring: !settings.network.monitoring } })}
          >
            <span className={cx('dot', settings.network.monitoring ? 'up' : 'stopped')} />
            {settings.network.monitoring ? t('Surveillance active') : t('Surveillance suspendue')}
          </Button>
          <IconButton title={t('Vérifier maintenant')} icon={<RefreshCw size={16} />} onClick={() => void api.net.refresh()} />
          <Button icon={<Radar size={15} />} onClick={() => setScanning(true)}>
            {t('Découvrir')}
          </Button>
          <Button variant="primary" icon={<Plus size={15} />} onClick={() => setEditing(newDevice())}>
            {t('Équipement')}
          </Button>
        </div>
      </div>

      {view === 'map' && (
        <div className="net-map">
          {loaded && !devices.length ? (
            <Empty
              icon={<NetIcon size={26} />}
              title={t('Votre carte réseau est vide')}
              text={t('Ajoutez vos équipements ou lancez une découverte automatique. Reliez-les en glissant d’un point de connexion à un autre.')}
              action={
                <Button variant="primary" icon={<Radar size={15} />} onClick={() => setScanning(true)}>
                  {t('Découvrir le réseau')}
                </Button>
              }
            />
          ) : (
            <ReactFlow
              nodes={nodes}
              edges={edges}
              nodeTypes={nodeTypes}
              onNodesChange={onNodesChange}
              onConnect={onConnect}
              onNodeClick={(_, n) => setSelected(n.id)}
              onNodeDoubleClick={(_, n) => setEditing(devices.find((d) => d.id === n.id) ?? null)}
              onEdgesDelete={(es) => es.forEach((e) => removeLink(e.id))}
              onNodesDelete={(ns) => save(
                devices.filter((d) => !ns.some((n) => n.id === d.id)),
                links.filter((l) => !ns.some((n) => n.id === l.source || n.id === l.target))
              )}
              onPaneClick={() => setSelected(null)}
              fitView
              fitViewOptions={{ padding: 0.15, maxZoom: 1 }}
              proOptions={{ hideAttribution: true }}
              deleteKeyCode={['Delete']}
            >
              <Background variant={BackgroundVariant.Dots} gap={22} size={1.2} />
              <Controls showInteractive={false} />
              <MiniMap pannable zoomable nodeColor={(n) => ((n.data as DeviceNodeData).state === 'down' ? '#ff5c72' : (n.data as DeviceNodeData).state === 'up' ? '#2fd38c' : '#6b7089')} />
            </ReactFlow>
          )}
          {sel && (
            <div className="net-inspector card anim-in">
              <div className="row">
                <strong className="grow">{sel.name}</strong>
                <Badge>{t(TYPE_LABEL[sel.type])}</Badge>
              </div>
              <dl className="kv small selectable" style={{ marginTop: 10 }}>
                <dt>{t('Adresse')}</dt>
                <dd className="mono">{sel.host || '—'}</dd>
                <dt>{t('État')}</dt>
                <dd>
                  <span className={cx('dot', status[sel.id]?.state ?? 'unknown')} /> {status[sel.id]?.state === 'up' ? t('En ligne') : status[sel.id]?.state === 'down' ? t('Injoignable') : t('Inconnu')}
                </dd>
                {status[sel.id] && (
                  <>
                    <dt>{t('Depuis')}</dt>
                    <dd>{timeAgo(status[sel.id].since, lang)}</dd>
                  </>
                )}
                {sel.mac && (
                  <>
                    <dt>MAC</dt>
                    <dd className="mono">{sel.mac}</dd>
                  </>
                )}
              </dl>
              <div className="row" style={{ marginTop: 10, gap: 6 }}>
                <Button size="sm" onClick={() => setEditing(sel)}>
                  {t('Modifier')}
                </Button>
                <Button size="sm" icon={<Wrench size={13} />} onClick={() => setView('tools')}>
                  {t('Diagnostiquer')}
                </Button>
              </div>
            </div>
          )}
          <div className="net-hint faint small">{t('Glissez pour déplacer · reliez les points pour créer un lien · Suppr pour effacer · double-clic pour modifier')}</div>
        </div>
      )}

      {view === 'list' && (
        <div className="net-scroll">
          <div className="card tight" style={{ padding: 0, overflow: 'hidden' }}>
            <table className="table">
              <thead>
                <tr>
                  <th>{t('État')}</th>
                  <th>{t('Nom')}</th>
                  <th>{t('Type')}</th>
                  <th>{t('Adresse')}</th>
                  <th>{t('Latence')}</th>
                  <th>{t('Dernier changement')}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {devices.map((d) => {
                  const st = status[d.id]
                  const I = DEVICE_ICONS[d.type]
                  return (
                    <tr key={d.id} className="clickable" onClick={() => setEditing(d)}>
                      <td>
                        <span className={cx('dot', d.check === 'none' ? 'unknown' : (st?.state ?? 'unknown'))} />
                      </td>
                      <td>
                        <div className="row" style={{ gap: 8 }}>
                          <I size={15} className="faint" /> {d.name} {d.demo && <span className="tag-demo">DÉMO</span>}
                        </div>
                      </td>
                      <td className="dim">{t(TYPE_LABEL[d.type])}</td>
                      <td className="mono">{d.host}</td>
                      <td>{st?.latencyMs !== undefined ? `${st.latencyMs} ms` : '—'}</td>
                      <td className="faint">{st ? timeAgo(st.since, lang) : '—'}</td>
                      <td onClick={(e) => e.stopPropagation()}>
                        <IconButton size="sm" title={t('Diagnostiquer')} icon={<Wrench size={13} />} onClick={() => (setSelected(d.id), setView('tools'))} />
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            {!devices.length && <div className="empty small">{t('Aucun équipement')}</div>}
          </div>
        </div>
      )}

      {view === 'tools' && (
        <div className="net-scroll">
          <div className="card">
            <h3>
              <Wrench size={14} /> {t('Outils de diagnostic')}
            </h3>
            <Tools initialTarget={sel?.host} />
          </div>
        </div>
      )}

      {editing && <DeviceForm initial={editing} onClose={() => setEditing(null)} />}
      {scanning && <ScanDialog onClose={() => setScanning(false)} />}
      {!loaded && (
        <div className="empty">
          <Spinner />
        </div>
      )}
    </div>
  )
}

export default function NetworkModule(props: ModuleProps) {
  return (
    <ReactFlowProvider>
      <NetworkInner {...props} />
    </ReactFlowProvider>
  )
}
