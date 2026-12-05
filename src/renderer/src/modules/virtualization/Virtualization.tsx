import { useEffect, useMemo, useState } from 'react'
import { Boxes, CheckSquare, LayoutGrid, List, Pause, Play, Plus, Power, RefreshCw, Square, Upload } from 'lucide-react'
import type { VmSummary } from '@shared/types'
import type { ModuleProps } from '../../lib/modules'
import { useT } from '../../lib/i18n'
import { cx, formatMB } from '../../lib/util'
import { useSession } from '../../stores/session'
import { useVms } from '../../stores/vms'
import { Badge, Button, Callout, Empty, IconButton, Meter, SearchInput, Segmented, Spinner } from '../../components/ui'
import { PROVIDER_LABEL, STATE_LABEL, VmActions, VmDetail } from './VmDetail'
import { CreateVmDialog, ImportDialog } from './VmDialogs'
import './virtualization.css'

const EMPTY: number[] = []

function VmCard({ vm, selected, checked, onSelect, onCheck }: { vm: VmSummary; selected: boolean; checked: boolean; onSelect: () => void; onCheck: () => void }) {
  const t = useT()
  const history = useVms((s) => s.history[vm.key] ?? EMPTY)
  return (
    <div className={cx('vm-card', selected && 'selected', vm.state)} onClick={onSelect}>
      <div className="row">
        <button
          className="check"
          onClick={(e) => {
            e.stopPropagation()
            onCheck()
          }}
          aria-label={t('Sélectionner')}
        >
          {checked ? <CheckSquare size={16} color="var(--accent)" /> : <Square size={16} />}
        </button>
        <div className={`os-badge sm os-${vm.osFamily ?? 'other'}`}>{vm.osFamily === 'windows' ? '⊞' : vm.osFamily === 'linux' ? '🐧' : '◆'}</div>
        <div className="grow" style={{ minWidth: 0 }}>
          <div className="ellipsis" style={{ fontWeight: 600 }}>
            {vm.name}
          </div>
          <div className="faint small ellipsis">{vm.os ?? '—'}</div>
        </div>
      </div>
      <div className="row small" style={{ justifyContent: 'space-between', marginTop: 12 }}>
        <span className="row" style={{ gap: 6 }}>
          <span className={`dot ${vm.state}`} />
          {t(STATE_LABEL[vm.state])}
        </span>
        <span className="row" style={{ gap: 6 }}>
          {vm.provider === 'demo' && <span className="tag-demo">DÉMO</span>}
          <Badge>{PROVIDER_LABEL[vm.provider]}</Badge>
        </span>
      </div>
      <div className="vm-stats">
        <div>
          <div className="faint small">CPU</div>
          <div>{vm.cpuUsage !== undefined ? `${Math.round(vm.cpuUsage)}%` : `${vm.cpuCount ?? '?'} vCPU`}</div>
          {vm.cpuUsage !== undefined && <Meter value={vm.cpuUsage} />}
        </div>
        <div>
          <div className="faint small">RAM</div>
          <div>{vm.memoryUsedMB ? `${formatMB(vm.memoryUsedMB)}` : formatMB(vm.memoryMB)}</div>
          {vm.memoryUsedMB && vm.memoryMB ? <Meter value={vm.memoryUsedMB} max={vm.memoryMB} /> : null}
        </div>
      </div>
      {vm.state === 'running' && history.length > 2 && (
        <div className="spark">
          <svg viewBox="0 0 100 20" preserveAspectRatio="none">
            <polyline fill="none" stroke="var(--accent)" strokeWidth="1.2" vectorEffect="non-scaling-stroke" points={history.map((v, i) => `${(i / (history.length - 1)) * 100},${20 - (v / 100) * 18}`).join(' ')} />
          </svg>
        </div>
      )}
      <div className="vm-card-actions" onClick={(e) => e.stopPropagation()}>
        <VmActions vm={vm} compact />
      </div>
    </div>
  )
}

export default function Virtualization({ tab }: ModuleProps) {
  const t = useT()
  const { vms, errors, loaded, loading, refresh, run } = useVms()
  const { updateTab, confirm } = useSession()
  const [query, setQuery] = useState('')
  const [provider, setProvider] = useState<string>('all')
  const [state, setState] = useState<string>('all')
  const [view, setView] = useState<'grid' | 'list'>('grid')
  const [selected, setSelected] = useState<string | null>(tab.params?.vm ?? null)
  const [checked, setChecked] = useState<Set<string>>(new Set())
  const [creating, setCreating] = useState(tab.params?.create === '1')
  const [importing, setImporting] = useState(false)

  useEffect(() => {
    if (tab.params?.vm) setSelected(tab.params.vm)
    if (tab.params?.create === '1') setCreating(true)
  }, [tab.params?.vm, tab.params?.create])

  const providers = useMemo(() => [...new Set(vms.map((v) => v.provider))], [vms])
  const filtered = vms.filter(
    (v) =>
      (provider === 'all' || v.provider === provider) &&
      (state === 'all' || (state === 'running' ? v.state === 'running' : state === 'paused' ? v.state === 'paused' || v.state === 'saved' : v.state === 'stopped')) &&
      (!query || `${v.name} ${v.os ?? ''}`.toLowerCase().includes(query.toLowerCase()))
  )
  const checkedVms = vms.filter((v) => checked.has(v.key))

  const bulk = async (action: 'start' | 'shutdown' | 'pause'): Promise<void> => {
    const targets = checkedVms.filter((v) => (action === 'start' ? v.state !== 'running' : v.state === 'running'))
    if (!targets.length) return
    if (action === 'shutdown' && !(await confirm({ title: t('Arrêter {n} machine(s) ?', { n: targets.length }), message: targets.map((v) => `• ${v.name}`).join('\n') }))) return
    await Promise.all(targets.map((v) => run(v, action === 'start' && v.state === 'paused' ? 'resume' : action)))
  }

  const select = (key: string | null): void => {
    setSelected(key)
    updateTab(tab.id, { params: key ? { vm: key } : undefined, title: key ? vms.find((v) => v.key === key)?.name : undefined })
  }

  const counts = {
    running: vms.filter((v) => v.state === 'running').length,
    paused: vms.filter((v) => v.state === 'paused' || v.state === 'saved').length,
    stopped: vms.filter((v) => v.state === 'stopped').length
  }

  return (
    <div className="page flush">
      <div className={cx('vz-layout', selected && 'with-detail')}>
        <div className="vz-list">
          <div className="page-head">
            <div>
              <h1>{t('Virtualisation')}</h1>
              <div className="sub">
                {t('{r} en marche · {p} en pause · {s} arrêtées', { r: counts.running, p: counts.paused, s: counts.stopped })}
              </div>
            </div>
            <div className="actions">
              <IconButton title={t('Actualiser')} icon={loading ? <Spinner /> : <RefreshCw size={16} />} onClick={() => void refresh()} />
              <Button icon={<Upload size={15} />} onClick={() => setImporting(true)}>
                {t('Importer')}
              </Button>
              <Button variant="primary" icon={<Plus size={15} />} onClick={() => setCreating(true)}>
                {t('Nouvelle VM')}
              </Button>
            </div>
          </div>

          {errors.map((e) => (
            <Callout key={e.sourceId + e.provider} tone="warning">
              <b>{e.label}</b> — {e.error}
            </Callout>
          ))}

          <div className="row wrap vz-toolbar">
            <div style={{ width: 240 }}>
              <SearchInput value={query} onChange={setQuery} placeholder={t('Rechercher une machine…')} />
            </div>
            <div className="row wrap" style={{ gap: 6 }}>
              <button className={cx('chip', provider === 'all' && 'active')} onClick={() => setProvider('all')}>
                {t('Tous')}
              </button>
              {providers.map((p) => (
                <button key={p} className={cx('chip', provider === p && 'active')} onClick={() => setProvider(p)}>
                  {PROVIDER_LABEL[p]}
                </button>
              ))}
            </div>
            <select className="select" style={{ width: 150 }} value={state} onChange={(e) => setState(e.target.value)}>
              <option value="all">{t('Tous les états')}</option>
              <option value="running">{t('En marche')}</option>
              <option value="paused">{t('En pause')}</option>
              <option value="stopped">{t('Arrêtées')}</option>
            </select>
            <div className="grow" />
            <Segmented
              value={view}
              onChange={setView}
              options={[
                { value: 'grid', label: <LayoutGrid size={14} /> },
                { value: 'list', label: <List size={14} /> }
              ]}
            />
          </div>

          {checked.size > 0 && (
            <div className="bulk-bar anim-in">
              <span>{t('{n} sélectionnée(s)', { n: checked.size })}</span>
              <Button size="sm" icon={<Play size={13} />} onClick={() => void bulk('start')}>
                {t('Démarrer')}
              </Button>
              <Button size="sm" icon={<Pause size={13} />} onClick={() => void bulk('pause')}>
                {t('Pause')}
              </Button>
              <Button size="sm" icon={<Power size={13} />} onClick={() => void bulk('shutdown')}>
                {t('Arrêter')}
              </Button>
              <div className="grow" />
              <Button size="sm" variant="ghost" onClick={() => setChecked(new Set(filtered.map((v) => v.key)))}>
                {t('Tout sélectionner')}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setChecked(new Set())}>
                {t('Désélectionner')}
              </Button>
            </div>
          )}

          {!loaded ? (
            <div className="empty">
              <Spinner />
            </div>
          ) : filtered.length === 0 ? (
            <Empty
              icon={<Boxes size={26} />}
              title={vms.length ? t('Aucune machine ne correspond') : t('Aucune machine virtuelle')}
              text={vms.length ? undefined : t('Créez une machine, importez une appliance ou configurez vos hyperviseurs dans les paramètres.')}
              action={
                !vms.length && (
                  <Button variant="primary" icon={<Plus size={15} />} onClick={() => setCreating(true)}>
                    {t('Nouvelle VM')}
                  </Button>
                )
              }
            />
          ) : view === 'grid' ? (
            <div className="vm-grid">
              {filtered.map((vm) => (
                <VmCard
                  key={vm.key}
                  vm={vm}
                  selected={selected === vm.key}
                  checked={checked.has(vm.key)}
                  onSelect={() => select(vm.key)}
                  onCheck={() => {
                    const s = new Set(checked)
                    if (s.has(vm.key)) s.delete(vm.key)
                    else s.add(vm.key)
                    setChecked(s)
                  }}
                />
              ))}
            </div>
          ) : (
            <div className="card tight" style={{ padding: 0, overflow: 'hidden' }}>
              <table className="table">
                <thead>
                  <tr>
                    <th style={{ width: 30 }} />
                    <th>{t('Nom')}</th>
                    <th>{t('État')}</th>
                    <th>{t('Hyperviseur')}</th>
                    <th>CPU</th>
                    <th>RAM</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((vm) => (
                    <tr key={vm.key} className={cx('clickable', selected === vm.key && 'selected')} onClick={() => select(vm.key)}>
                      <td
                        onClick={(e) => {
                          e.stopPropagation()
                          const s = new Set(checked)
                          if (s.has(vm.key)) s.delete(vm.key)
                          else s.add(vm.key)
                          setChecked(s)
                        }}
                      >
                        {checked.has(vm.key) ? <CheckSquare size={15} color="var(--accent)" /> : <Square size={15} className="faint" />}
                      </td>
                      <td>
                        <div style={{ fontWeight: 500 }}>{vm.name}</div>
                        <div className="faint small">{vm.os}</div>
                      </td>
                      <td>
                        <span className="row" style={{ gap: 6 }}>
                          <span className={`dot ${vm.state}`} /> {t(STATE_LABEL[vm.state])}
                        </span>
                      </td>
                      <td>{PROVIDER_LABEL[vm.provider]}</td>
                      <td>{vm.cpuUsage !== undefined ? `${Math.round(vm.cpuUsage)}%` : `${vm.cpuCount ?? '?'} vCPU`}</td>
                      <td>{vm.memoryUsedMB ? `${formatMB(vm.memoryUsedMB)} / ${formatMB(vm.memoryMB)}` : formatMB(vm.memoryMB)}</td>
                      <td onClick={(e) => e.stopPropagation()}>
                        <VmActions vm={vm} compact />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
        {selected && (
          <aside className="vz-detail">
            <VmDetail key={selected} vmKey={selected} onClose={() => select(null)} />
          </aside>
        )}
      </div>
      {creating && <CreateVmDialog onClose={() => (setCreating(false), tab.params?.create && updateTab(tab.id, { params: undefined }))} />}
      {importing && <ImportDialog onClose={() => setImporting(false)} />}
    </div>
  )
}
