import { createContext, memo, useCallback, useContext, useEffect, useMemo, useRef, useState, type DragEvent } from 'react'
import {
  Background,
  BackgroundVariant,
  Controls,
  Handle,
  MarkerType,
  MiniMap,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useEdgesState,
  useNodesState,
  useReactFlow,
  type Connection,
  type Edge,
  type Node,
  type NodeProps
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  PanelLeftClose,
  PanelLeftOpen,
  Play,
  Plus,
  Save,
  ScrollText,
  Trash2,
  Workflow,
  XCircle
} from 'lucide-react'
import { automationIssues, isCondition, isTrigger, nodeIssues } from '@shared/automation'
import type { AutoNodeType, Automation as AutomationDef, ServerEntry } from '@shared/types'
import { api } from '../../lib/api'
import { localeOf, N_, useLang, useT } from '../../lib/i18n'
import type { ModuleProps } from '../../lib/modules'
import { cx, timeAgo, uid } from '../../lib/util'
import { useSession } from '../../stores/session'
import { useVms } from '../../stores/vms'
import { useNetwork } from '../../stores/network'
import { usePlayer } from '../../stores/player'
import { Badge, Button, Empty, Field, IconButton, Modal, Spinner, Toggle } from '../../components/ui'
import { BLOCKS, CATEGORY_ICON, DAY_OPTIONS, TEMPLATES, blockDef, type BlockContext, type Category, type FieldDef } from './blocks'
import { runAutomation, useAutomations } from './engine'
import './automation.css'

type BlockData = { type: AutoNodeType; params: Record<string, string> }
type BlockNode = Node<BlockData, 'block'>

const EditorCtx = createContext<{ automationId: string; ctx: BlockContext }>({
  automationId: '',
  ctx: { vmName: () => undefined, serverName: () => undefined, deviceName: () => undefined, ambianceName: () => undefined, workspaceName: () => undefined }
})

const CATEGORY_LABEL: Record<Category, string> = { trigger: N_('Déclencheurs'), condition: N_('Conditions'), action: N_('Actions') }

/* ------------------------------------------------------------------ */
/* Conversion scénario ⇄ graphe                                        */
/* ------------------------------------------------------------------ */

const edgeStyle = (handle?: string | null): Partial<Edge> =>
  handle === 'true'
    ? { className: 'au-edge-true', label: 'oui' }
    : handle === 'false'
      ? { className: 'au-edge-false', label: 'non' }
      : { className: 'au-edge' }

function toFlow(a: AutomationDef): { nodes: BlockNode[]; edges: Edge[] } {
  return {
    nodes: a.nodes.map((n) => ({ id: n.id, type: 'block', position: { x: n.x, y: n.y }, data: { type: n.type, params: n.params } })),
    edges: a.edges.map((e) => ({ id: e.id, source: e.source, target: e.target, sourceHandle: e.sourceHandle ?? null, ...edgeStyle(e.sourceHandle) }))
  }
}

function fromFlow(nodes: BlockNode[], edges: Edge[]): Pick<AutomationDef, 'nodes' | 'edges'> {
  return {
    nodes: nodes.map((n) => ({ id: n.id, type: n.data.type, params: n.data.params, x: Math.round(n.position.x), y: Math.round(n.position.y) })),
    edges: edges.map((e) => ({ id: e.id, source: e.source, target: e.target, ...(e.sourceHandle ? { sourceHandle: e.sourceHandle } : {}) }))
  }
}

const signature = (a: Pick<AutomationDef, 'name' | 'nodes' | 'edges'>): string =>
  JSON.stringify({
    name: a.name,
    nodes: [...a.nodes].sort((x, y) => x.id.localeCompare(y.id)).map((n) => [n.id, n.type, n.params, Math.round(n.x), Math.round(n.y)]),
    edges: [...a.edges].sort((x, y) => x.id.localeCompare(y.id)).map((e) => [e.source, e.target, e.sourceHandle ?? ''])
  })

/* ------------------------------------------------------------------ */
/* Bloc sur le canevas                                                 */
/* ------------------------------------------------------------------ */

const BlockNodeView = memo(function BlockNodeView({ id, data, selected }: NodeProps<BlockNode>) {
  const t = useT()
  const { automationId, ctx } = useContext(EditorCtx)
  const active = useAutomations((s) => s.active[automationId] === id)
  const def = blockDef(data.type)
  const Icon = def.icon
  const issues = nodeIssues({ id, type: data.type, params: data.params, x: 0, y: 0 }, t)
  return (
    <div className={cx('au-node', def.category, selected && 'selected', active && 'active', issues.length > 0 && 'invalid')}>
      {def.category !== 'trigger' && <Handle type="target" position={Position.Left} className="au-handle" />}
      <div className="au-node-head">
        <Icon size={14} />
        <span className="grow">{t(def.label)}</span>
        {issues.length > 0 && (
          <span title={issues.join('\n')}>
            <AlertTriangle size={13} className="au-warn" />
          </span>
        )}
      </div>
      <div className="au-node-body">{def.summary(data.params, ctx, t)}</div>
      {def.category === 'condition' ? (
        <>
          <Handle id="true" type="source" position={Position.Right} className="au-handle yes" style={{ top: '38%' }} />
          <span className="au-branch yes">{t('oui')}</span>
          <Handle id="false" type="source" position={Position.Right} className="au-handle no" style={{ top: '76%' }} />
          <span className="au-branch no">{t('non')}</span>
        </>
      ) : (
        <Handle type="source" position={Position.Right} className="au-handle" />
      )}
    </div>
  )
})

const nodeTypes = { block: BlockNodeView }

/* ------------------------------------------------------------------ */
/* Module                                                              */
/* ------------------------------------------------------------------ */

export default function AutomationModule({ tab }: ModuleProps) {
  const t = useT()
  const lang = useLang()
  const { list, loaded, load, save, running } = useAutomations()
  const updateTab = useSession((s) => s.updateTab)
  const confirm = useSession((s) => s.confirm)
  const [creating, setCreating] = useState(false)
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('hc.automation.listCollapsed') === '1')
  const toggleList = (): void => {
    localStorage.setItem('hc.automation.listCollapsed', collapsed ? '0' : '1')
    setCollapsed(!collapsed)
  }
  const dirtyRef = useRef(false)
  const selectedId = tab.params?.id && list.some((a) => a.id === tab.params?.id) ? tab.params.id : list[0]?.id
  const current = list.find((a) => a.id === selectedId)

  useEffect(() => {
    if (!loaded) void load()
  }, [loaded, load])

  const select = async (id: string): Promise<void> => {
    if (id === selectedId) return
    if (dirtyRef.current) {
      const ok = await confirm({ title: t('Abandonner les modifications ?'), message: t('Le scénario ouvert a des modifications non enregistrées.'), confirmLabel: t('Abandonner'), danger: true }, true)
      if (!ok) return
    }
    updateTab(tab.id, { params: { ...tab.params, id } })
  }

  const create = (tplId: string, name: string): void => {
    const tpl = TEMPLATES.find((x) => x.id === tplId) ?? TEMPLATES[0]
    const a: AutomationDef = { id: uid(), name, enabled: false, ...tpl.build(uid, t) }
    save([...useAutomations.getState().list, a])
    dirtyRef.current = false
    updateTab(tab.id, { params: { ...tab.params, id: a.id } })
    setCreating(false)
  }

  if (!loaded) return <Spinner />

  return (
    <div className={cx('page flush au-page', collapsed && 'collapsed')}>
      <aside className="au-list">
        <div className="au-list-head">
          <Workflow size={17} className="accent" />
          <strong className="grow">{t('Automatisations')}</strong>
          <IconButton size="sm" title={collapsed ? t('Afficher la liste') : t('Réduire la liste')} icon={collapsed ? <PanelLeftOpen size={15} /> : <PanelLeftClose size={15} />} onClick={toggleList} />
        </div>
        <div className="au-list-items">
          {list.map((a) => (
            <button key={a.id} className={cx('au-item', a.id === selectedId && 'active')} title={collapsed ? a.name : undefined} onClick={() => void select(a.id)}>
              <span className={cx('au-dot', a.enabled ? 'on' : 'off', running[a.id] && 'run')} />
              <span className="grow" style={{ minWidth: 0 }}>
                <span className="au-item-name">{a.name}</span>
                <span className="au-item-sub">
                  {running[a.id]
                    ? t('en cours…')
                    : a.lastRunAt
                      ? `${a.lastResult === 'error' ? '✖' : '✔'} ${timeAgo(a.lastRunAt, lang)}`
                      : a.enabled
                        ? t('actif, jamais exécuté')
                        : t('désactivé')}
                </span>
              </span>
            </button>
          ))}
          {!list.length && <div className="small faint" style={{ padding: 12 }}>{t('Aucun scénario.')}</div>}
        </div>
        {collapsed ? (
          <IconButton title={t('Nouveau scénario')} icon={<Plus size={16} />} onClick={() => setCreating(true)} />
        ) : (
          <Button variant="primary" icon={<Plus size={14} />} onClick={() => setCreating(true)}>
            {t('Nouveau scénario')}
          </Button>
        )}
      </aside>

      <section className="au-main">
        {current ? (
          <ReactFlowProvider key={current.id}>
            <Editor automation={current} onDirty={(d) => {
              dirtyRef.current = d
            }} onDuplicate={(a) => updateTab(tab.id, { params: { ...tab.params, id: a.id } })} />
          </ReactFlowProvider>
        ) : (
          <Empty
            icon={<Workflow size={30} />}
            title={t('Automatisez vos tâches répétitives')}
            text={t('Assemblez des blocs : un déclencheur (heure, panne réseau…), des conditions, puis des actions sur vos VM, serveurs, la musique ou vos espaces de travail.')}
            action={
              <Button variant="primary" icon={<Plus size={14} />} onClick={() => setCreating(true)}>
                {t('Créer mon premier scénario')}
              </Button>
            }
          />
        )}
      </section>

      {creating && <NewAutomationDialog onClose={() => setCreating(false)} onCreate={create} />}
    </div>
  )
}

function NewAutomationDialog({ onClose, onCreate }: { onClose: () => void; onCreate: (tpl: string, name: string) => void }) {
  const t = useT()
  const [tpl, setTpl] = useState('blank')
  const [name, setName] = useState('')
  const chosen = TEMPLATES.find((x) => x.id === tpl)!
  return (
    <Modal
      title={t('Nouveau scénario')}
      icon={<Workflow size={18} />}
      wide
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t('Annuler')}
          </Button>
          <Button variant="primary" onClick={() => onCreate(tpl, name.trim() || t(chosen.name))}>
            {t('Créer')}
          </Button>
        </>
      }
    >
      <div className="col" style={{ gap: 14 }}>
        <Field label={t('Nom')}>
          <input className="input" autoFocus value={name} placeholder={t(chosen.name)} onChange={(e) => setName(e.target.value)} />
        </Field>
        <div className="au-templates">
          {TEMPLATES.map((x) => (
            <button key={x.id} className={cx('au-template', tpl === x.id && 'active')} onClick={() => setTpl(x.id)}>
              <strong>{t(x.name)}</strong>
              <span className="small dim">{t(x.description)}</span>
            </button>
          ))}
        </div>
      </div>
    </Modal>
  )
}

/* ------------------------------------------------------------------ */
/* Éditeur                                                             */
/* ------------------------------------------------------------------ */

function Editor({ automation, onDirty, onDuplicate }: { automation: AutomationDef; onDirty: (d: boolean) => void; onDuplicate: (a: AutomationDef) => void }) {
  const t = useT()
  const lang = useLang()
  const toast = useSession((s) => s.toast)
  const confirm = useSession((s) => s.confirm)
  const workspaces = useSession((s) => s.workspaces)
  const vms = useVms((s) => s.vms)
  const devices = useNetwork((s) => s.devices)
  const ambiances = usePlayer((s) => s.ambiances)
  const running = useAutomations((s) => !!s.running[automation.id])
  const flow = useReactFlow<BlockNode>()
  const initial = useMemo(() => toFlow(automation), [automation.id]) // eslint-disable-line react-hooks/exhaustive-deps
  const [nodes, setNodes, onNodesChange] = useNodesState<BlockNode>(initial.nodes)
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(initial.edges)
  const [name, setName] = useState(automation.name)
  const [selected, setSelected] = useState<string | null>(null)
  const [servers, setServers] = useState<ServerEntry[]>([])
  const [logsOpen, setLogsOpen] = useState(true)
  const canvas = useRef<HTMLDivElement>(null)

  useEffect(() => {
    void api.store.get<ServerEntry[]>('servers', []).then(setServers)
    const net = useNetwork.getState()
    if (!net.loaded) void net.load()
  }, [])

  const ctx: BlockContext = useMemo(
    () => ({
      vmName: (k) => vms.find((v) => v.key === k)?.name,
      serverName: (id) => servers.find((s) => s.id === id)?.name,
      deviceName: (id) => devices.find((d) => d.id === id)?.name,
      ambianceName: (id) => ambiances.find((a) => a.id === id)?.name,
      workspaceName: (id) => workspaces.find((w) => w.id === id)?.name
    }),
    [vms, servers, devices, ambiances, workspaces]
  )

  const draft: AutomationDef = useMemo(() => ({ ...automation, name: name.trim() || automation.name, ...fromFlow(nodes, edges) }), [automation, name, nodes, edges])
  const dirty = signature(draft) !== signature(automation)
  const issues = useMemo(() => automationIssues(draft, t), [draft, t])
  useEffect(() => {
    onDirty(dirty)
  }, [dirty, onDirty])

  // Recadre le graphe tant que la mise en page s'installe (le panneau de journal et l'inspecteur changent la taille du canevas).
  useEffect(() => {
    const el = canvas.current
    if (!el) return
    const until = Date.now() + 1200
    const ro = new ResizeObserver(() => {
      if (Date.now() < until) void flow.fitView({ padding: 0.2, maxZoom: 1 })
      else ro.disconnect()
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [flow])

  const persist = useCallback(
    (patch: Partial<AutomationDef> = {}): AutomationDef => {
      const st = useAutomations.getState()
      const stored = st.list.find((a) => a.id === automation.id) ?? automation
      const next: AutomationDef = { ...stored, ...fromFlow(nodes, edges), name: name.trim() || stored.name, ...patch }
      // Un scénario incomplet ne reste jamais actif.
      if (next.enabled && automationIssues(next).length) next.enabled = false
      st.save(st.list.map((a) => (a.id === next.id ? next : a)))
      return next
    },
    [automation, nodes, edges, name]
  )

  const saveNow = useCallback((): void => {
    const wasEnabled = automation.enabled
    const next = persist()
    if (wasEnabled && !next.enabled) toast('warning', t('Scénario désactivé'), t('Il reste des points à corriger avant de pouvoir l’activer.'))
    else toast('success', t('Scénario enregistré'), next.name)
  }, [automation.enabled, persist, toast, t])

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault()
        saveNow()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [saveNow])

  const addBlock = (type: AutoNodeType, pos?: { x: number; y: number }): void => {
    let position = pos
    if (!position) {
      const r = canvas.current?.getBoundingClientRect()
      position = r ? flow.screenToFlowPosition({ x: r.left + r.width / 2 - 110, y: r.top + r.height / 2 - 40 }) : { x: 200, y: 200 }
      // Décale légèrement les ajouts successifs pour qu'ils ne se recouvrent pas.
      position = { x: position.x + (nodes.length % 4) * 24, y: position.y + (nodes.length % 4) * 24 }
    }
    const id = uid()
    setNodes((ns) => [...ns.map((n) => ({ ...n, selected: false })), { id, type: 'block', position, selected: true, data: { type, params: { ...(blockDef(type).defaults ?? {}) } } }])
    setSelected(id)
  }

  const onDrop = (e: DragEvent): void => {
    e.preventDefault()
    const type = e.dataTransfer.getData('application/x-hc-block') as AutoNodeType
    if (!type) return
    const p = flow.screenToFlowPosition({ x: e.clientX, y: e.clientY })
    addBlock(type, { x: p.x - 110, y: p.y - 30 })
  }

  const isValidConnection = useCallback(
    (c: Connection | Edge): boolean => {
      if (!c.source || !c.target || c.source === c.target) return false
      const target = nodes.find((n) => n.id === c.target)
      if (!target || isTrigger(target.data.type)) return false
      return !edges.some((e) => e.source === c.source && e.target === c.target && (e.sourceHandle ?? null) === (c.sourceHandle ?? null))
    },
    [nodes, edges]
  )

  const onConnect = useCallback(
    (c: Connection) => {
      if (!isValidConnection(c)) return
      const source = nodes.find((n) => n.id === c.source)
      const handle = source && isCondition(source.data.type) ? (c.sourceHandle ?? 'true') : null
      setEdges((es) => [...es, { id: uid(), source: c.source, target: c.target, sourceHandle: handle, ...edgeStyle(handle) }])
    },
    [isValidConnection, nodes, setEdges]
  )

  const setParams = (id: string, patch: Record<string, string | undefined>): void =>
    setNodes((ns) =>
      ns.map((n) => {
        if (n.id !== id) return n
        const params = { ...n.data.params }
        for (const [k, v] of Object.entries(patch)) {
          if (v === undefined || v === '') delete params[k]
          else params[k] = v
        }
        return { ...n, data: { ...n.data, params } }
      })
    )

  const removeBlock = (id: string): void => {
    setNodes((ns) => ns.filter((n) => n.id !== id))
    setEdges((es) => es.filter((e) => e.source !== id && e.target !== id))
    setSelected(null)
  }

  const toggleEnabled = (enabled: boolean): void => {
    if (enabled && issues.length) return
    const next = persist({ enabled })
    toast(next.enabled ? 'success' : 'info', next.enabled ? t('Scénario activé') : t('Scénario désactivé'), next.name)
  }

  const run = async (): Promise<void> => {
    const next = dirty ? persist() : automation
    await runAutomation(next)
  }

  const duplicate = (): void => {
    const st = useAutomations.getState()
    const map = new Map(draft.nodes.map((n) => [n.id, uid()]))
    const copy: AutomationDef = {
      id: uid(),
      name: `${draft.name} (${t('copie')})`,
      enabled: false,
      nodes: draft.nodes.map((n) => ({ ...n, id: map.get(n.id)! })),
      edges: draft.edges.map((e) => ({ ...e, id: uid(), source: map.get(e.source)!, target: map.get(e.target)! }))
    }
    st.save([...st.list, copy])
    onDirty(false)
    onDuplicate(copy)
  }

  const remove = async (): Promise<void> => {
    const ok = await confirm({ title: t('Supprimer « {n} » ?', { n: automation.name }), message: t('Le scénario et son historique sont supprimés.'), danger: true, confirmLabel: t('Supprimer') })
    if (!ok) return
    const st = useAutomations.getState()
    onDirty(false)
    st.save(st.list.filter((a) => a.id !== automation.id))
  }

  const sel = nodes.find((n) => n.id === selected)
  const triggerCount = draft.nodes.filter((n) => isTrigger(n.type)).length

  return (
    <EditorCtx.Provider value={{ automationId: automation.id, ctx }}>
      <div className="au-editor">
        <div className="au-toolbar">
          <input className="au-name" value={name} onChange={(e) => setName(e.target.value)} placeholder={t('Nom du scénario')} />
          {dirty && <Badge tone="warning">{t('Non enregistré')}</Badge>}
          <div className="grow" />
          <label className={cx('au-enable', issues.length > 0 && !automation.enabled && 'blocked')} title={issues.length ? issues.join('\n') : undefined}>
            <Toggle value={automation.enabled} disabled={!automation.enabled && issues.length > 0} onChange={toggleEnabled} />
            <span>{automation.enabled ? t('Actif') : t('Inactif')}</span>
          </label>
          <IconButton title={t('Dupliquer')} icon={<Copy size={15} />} onClick={duplicate} />
          <IconButton title={t('Supprimer')} icon={<Trash2 size={15} />} onClick={() => void remove()} />
          <Button icon={<Save size={14} />} disabled={!dirty} onClick={saveNow} title="Ctrl+S">
            {t('Enregistrer')}
          </Button>
          <Button variant="primary" icon={<Play size={14} />} loading={running} disabled={issues.length > 0 || triggerCount === 0} onClick={() => void run()}>
            {t('Exécuter')}
          </Button>
        </div>

        <div className="au-body">
          <Palette onAdd={(type) => addBlock(type)} />

          <div className="au-canvas-col">
            <div className="au-canvas" ref={canvas} onDragOver={(e) => e.preventDefault()} onDrop={onDrop}>
              <ReactFlow<BlockNode>
                nodes={nodes}
                edges={edges}
                nodeTypes={nodeTypes}
                onNodesChange={onNodesChange}
                onEdgesChange={onEdgesChange}
                onConnect={onConnect}
                isValidConnection={isValidConnection}
                onNodeClick={(_, n) => setSelected(n.id)}
                onPaneClick={() => setSelected(null)}
                onNodesDelete={(ns) => ns.some((n) => n.id === selected) && setSelected(null)}
                defaultEdgeOptions={{ type: 'smoothstep', markerEnd: { type: MarkerType.ArrowClosed, width: 18, height: 18 } }}
                deleteKeyCode={['Delete', 'Backspace']}
                fitView
                fitViewOptions={{ padding: 0.2, maxZoom: 1 }}
                proOptions={{ hideAttribution: true }}
              >
                <Background variant={BackgroundVariant.Dots} gap={22} size={1.2} />
                <Controls showInteractive={false} />
                <MiniMap pannable zoomable style={{ width: 150, height: 96 }} nodeColor={(n) => ({ trigger: '#f6b443', condition: '#4ea8ff', action: '#7c5cff' })[blockDef((n.data as BlockData).type).category]} />
              </ReactFlow>
              {nodes.length <= 1 && (
                <div className="au-hint">{t('Glissez des blocs depuis la palette, puis reliez la sortie (à droite) d’un bloc à l’entrée (à gauche) du suivant.')}</div>
              )}
            </div>
            <LogPanel automationId={automation.id} open={logsOpen} onToggle={() => setLogsOpen(!logsOpen)} />
          </div>

          <aside className="au-inspector">
            {sel ? (
              <BlockInspector
                key={sel.id}
                node={sel}
                servers={servers}
                onChange={(patch) => setParams(sel.id, patch)}
                onRemove={() => removeBlock(sel.id)}
              />
            ) : (
              <div className="col" style={{ gap: 14 }}>
                <div>
                  <div className="au-insp-title">{t('Vue d’ensemble')}</div>
                  <div className="small dim">{t('{n} bloc(s), {e} liaison(s)', { n: draft.nodes.length, e: draft.edges.length })}</div>
                </div>
                {issues.length ? (
                  <div className="au-issues">
                    {issues.map((i) => (
                      <div key={i}>
                        <AlertTriangle size={13} /> {i}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="au-ready">
                    <CheckCircle2 size={15} /> {automation.enabled ? t('Scénario actif et prêt') : t('Scénario prêt : vous pouvez l’activer')}
                  </div>
                )}
                {automation.lastRunAt && (
                  <div className="small">
                    {automation.lastResult === 'error' ? <XCircle size={13} className="lvl-error" /> : <CheckCircle2 size={13} className="lvl-success" />}{' '}
                    {t('Dernière exécution {when}', { when: timeAgo(automation.lastRunAt, lang) })}
                  </div>
                )}
                <div className="au-tips small dim">
                  <div>{t('• Cliquez sur un bloc pour le configurer.')}</div>
                  <div>{t('• Les conditions ont deux sorties : « oui » et « non ».')}</div>
                  <div>{t('• Suppr efface la sélection, Ctrl+S enregistre.')}</div>
                  <div>{t('• Un scénario ne peut être activé que s’il est complet.')}</div>
                </div>
              </div>
            )}
          </aside>
        </div>
      </div>
    </EditorCtx.Provider>
  )
}

function Palette({ onAdd }: { onAdd: (t: AutoNodeType) => void }) {
  const t = useT()
  return (
    <aside className="au-palette">
      {(['trigger', 'condition', 'action'] as Category[]).map((cat) => {
        const CatIcon = CATEGORY_ICON[cat]
        return (
          <div key={cat} className="au-pal-group">
            <div className="au-pal-title">
              <CatIcon size={12} /> {t(CATEGORY_LABEL[cat])}
            </div>
            {BLOCKS.filter((b) => b.category === cat).map((b) => {
              const Icon = b.icon
              return (
                <button
                  key={b.type}
                  className={cx('au-pal-item', cat)}
                  draggable
                  title={t(b.description)}
                  onDragStart={(e) => {
                    e.dataTransfer.setData('application/x-hc-block', b.type)
                    e.dataTransfer.effectAllowed = 'move'
                  }}
                  onClick={() => onAdd(b.type)}
                >
                  <Icon size={14} />
                  <span>{t(b.label)}</span>
                </button>
              )
            })}
          </div>
        )
      })}
    </aside>
  )
}

function BlockInspector({ node, servers, onChange, onRemove }: { node: BlockNode; servers: ServerEntry[]; onChange: (p: Record<string, string | undefined>) => void; onRemove: () => void }) {
  const t = useT()
  const def = blockDef(node.data.type)
  const Icon = def.icon
  const p = node.data.params
  const issues = nodeIssues({ id: node.id, type: node.data.type, params: p, x: 0, y: 0 }, t)
  return (
    <div className="col" style={{ gap: 14 }}>
      <div className={cx('au-insp-head', def.category)}>
        <div className="au-insp-icon">
          <Icon size={18} />
        </div>
        <div className="grow">
          <div className="au-insp-title">{t(def.label)}</div>
          <div className="small dim">{t(def.description)}</div>
        </div>
      </div>
      {def.fields.filter((f) => !f.when || f.when(p)).length === 0 && <div className="small faint">{t('Ce bloc n’a rien à configurer.')}</div>}
      {def.fields
        .filter((f) => !f.when || f.when(p))
        .map((f) => (
          <FieldInput key={f.key} field={f} params={p} servers={servers} onChange={onChange} />
        ))}
      {issues.length > 0 && (
        <div className="au-issues">
          {issues.map((i) => (
            <div key={i}>
              <AlertTriangle size={13} /> {i}
            </div>
          ))}
        </div>
      )}
      <Button variant="ghost" icon={<Trash2 size={14} />} onClick={onRemove}>
        {t('Supprimer le bloc')}
      </Button>
    </div>
  )
}

function FieldInput({ field: f, params: p, servers, onChange }: { field: FieldDef; params: Record<string, string>; servers: ServerEntry[]; onChange: (p: Record<string, string | undefined>) => void }) {
  const t = useT()
  const vms = useVms((s) => s.vms)
  const devices = useNetwork((s) => s.devices)
  const ambiances = usePlayer((s) => s.ambiances)
  const workspaces = useSession((s) => s.workspaces)
  const v = p[f.key] ?? ''
  const set = (value: string | undefined): void => onChange({ [f.key]: value })
  const hint = f.hint ? t(f.hint) : undefined

  const select = (options: { value: string; label: string }[], empty?: string, extra?: (value: string) => Record<string, string | undefined>) => (
    <select className="select" value={v} onChange={(e) => onChange({ [f.key]: e.target.value || undefined, ...(extra?.(e.target.value) ?? {}) })}>
      {empty !== undefined && <option value="">{empty}</option>}
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  )

  let input
  switch (f.kind) {
    case 'textarea':
      input = <textarea className="input au-textarea" rows={4} value={v} placeholder={f.placeholder ? t(f.placeholder) : undefined} onChange={(e) => set(e.target.value)} />
      break
    case 'number':
      input = <input className="input" type="number" min={1} value={v} onChange={(e) => set(e.target.value)} />
      break
    case 'time':
      input = <input className="input" type="time" value={v} onChange={(e) => set(e.target.value)} />
      break
    case 'days': {
      const set0 = new Set((p.days ?? '1,2,3,4,5,6,0').split(',').filter(Boolean))
      input = (
        <div className="au-days">
          {DAY_OPTIONS.map((d) => (
            <button
              key={d.value}
              className={cx(set0.has(d.value) && 'on')}
              onClick={() => {
                const next = new Set(set0)
                if (next.has(d.value)) next.delete(d.value)
                else next.add(d.value)
                onChange({ days: DAY_OPTIONS.filter((x) => next.has(x.value)).map((x) => x.value).join(',') })
              }}
            >
              {t(d.label)}
            </button>
          ))}
        </div>
      )
      break
    }
    case 'toggle':
      return (
        <label className="au-toggle-field">
          <Toggle value={v === 'true'} onChange={(b) => set(b ? 'true' : undefined)} />
          <span>{t(f.label)}</span>
        </label>
      )
    case 'select':
      input = select((f.options ?? []).map((o) => ({ value: o.value, label: t(o.label) })))
      break
    case 'vm':
      input = select(
        vms.map((m) => ({ value: m.key, label: m.name })),
        t('— Choisir une VM —'),
        (key) => ({ vmName: vms.find((m) => m.key === key)?.name })
      )
      break
    case 'server':
      input = servers.length ? select(servers.filter((s) => s.ssh).map((s) => ({ value: s.id, label: `${s.name} (${s.host})` })), t('— Choisir un serveur —')) : <div className="small faint">{t('Aucun serveur SSH : ajoutez-en dans Administration.')}</div>
      break
    case 'device':
    case 'deviceAny':
      input = select(
        [...(f.kind === 'deviceAny' ? [{ value: 'any', label: t('N’importe quel équipement') }] : []), ...devices.map((d) => ({ value: d.id, label: `${d.name} (${d.host})` }))],
        f.kind === 'device' ? t('— Choisir un équipement —') : undefined
      )
      break
    case 'ambiance':
      input = select(ambiances.map((a) => ({ value: a.id, label: a.name })), t('— Choisir une ambiance —'))
      break
    case 'workspace':
      input = select(workspaces.map((w) => ({ value: w.id, label: w.name })), t('— Choisir un espace —'))
      break
    default:
      input = <input className="input" value={v} placeholder={f.placeholder ? t(f.placeholder) : undefined} onChange={(e) => set(e.target.value)} />
  }
  return (
    <Field label={t(f.label)} hint={hint}>
      {input}
    </Field>
  )
}

const NO_LOGS: never[] = []

function LogPanel({ automationId, open, onToggle }: { automationId: string; open: boolean; onToggle: () => void }) {
  const t = useT()
  const lang = useLang()
  const all = useAutomations((s) => s.logs) ?? NO_LOGS
  const logs = useMemo(() => all.filter((l) => l.automationId === automationId).slice(0, 80), [all, automationId])
  return (
    <div className={cx('au-logs', open && 'open')}>
      <button className="au-logs-head" onClick={onToggle}>
        <ScrollText size={13} />
        <span>{t('Journal d’exécution')}</span>
        {logs[0] && !open && <span className={cx('au-log-last', logs[0].level)}>{logs[0].message}</span>}
        <span className="grow" />
        {open ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
      </button>
      {open && (
        <div className="au-logs-body">
          {logs.length ? (
            logs.map((l, i) => (
              <div key={`${l.at}-${i}`} className={cx('au-log', l.level)}>
                <span className="faint">{new Date(l.at).toLocaleTimeString(localeOf(lang))}</span> {l.message}
              </div>
            ))
          ) : (
            <div className="faint">{t('Aucune exécution pendant cette session.')}</div>
          )}
        </div>
      )}
    </div>
  )
}
