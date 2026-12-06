import { useCallback, useEffect, useState } from 'react'
import { Camera, Copy, Download, History, Pause, Play, Power, PowerOff, RotateCcw, RotateCw, Settings2, Terminal, Trash2, X } from 'lucide-react'
import type { ServerEntry, Snapshot, VmDetails, VmSummary } from '@shared/types'
import { api } from '../../lib/api'
import { useT } from '../../lib/i18n'
import { formatMB, formatUptime, gbUnit, uid } from '../../lib/util'
import { attempt, attemptOk, useSession } from '../../stores/session'
import { useVms } from '../../stores/vms'
import { Badge, Button, Callout, IconButton, Meter, Segmented, Sparkline, Spinner } from '../../components/ui'
import { ConfigureDialog } from './VmDialogs'
import { N_ } from '@shared/i18n'

const EMPTY: number[] = []

export const STATE_LABEL: Record<string, string> = {
  running: N_('En marche'),
  stopped: N_('Arrêtée'),
  paused: N_('En pause'),
  saved: N_('État enregistré'),
  starting: N_('Démarrage…'),
  stopping: N_('Arrêt…'),
  error: N_('Erreur'),
  unknown: N_('Inconnu')
}

export const PROVIDER_LABEL: Record<string, string> = { virtualbox: 'VirtualBox', vmware: 'VMware', proxmox: 'Proxmox', demo: N_('Démo') }

export function VmActions({ vm, compact }: { vm: VmSummary; compact?: boolean }) {
  const t = useT()
  const { run, pending } = useVms()
  const busy = pending[vm.key]
  const on = vm.state === 'running'
  const paused = vm.state === 'paused'
  const size = compact ? 'sm' : 'md'
  return (
    <div className="btn-group">
      {!on && !paused && (
        <Button size={size} variant="primary" icon={<Play size={14} />} loading={busy === 'start'} onClick={() => void run(vm, 'start')}>
          {t('Démarrer')}
        </Button>
      )}
      {paused && (
        <Button size={size} variant="primary" icon={<Play size={14} />} loading={busy === 'resume'} onClick={() => void run(vm, 'resume')}>
          {t('Reprendre')}
        </Button>
      )}
      {on && (
        <>
          <Button size={size} icon={<Pause size={14} />} loading={busy === 'pause'} onClick={() => void run(vm, 'pause')}>
            {t('Pause')}
          </Button>
          <Button size={size} icon={<RotateCw size={14} />} loading={busy === 'restart'} onClick={() => void run(vm, 'restart')}>
            {t('Redémarrer')}
          </Button>
          <Button size={size} icon={<Power size={14} />} loading={busy === 'shutdown'} onClick={() => void run(vm, 'shutdown')}>
            {t('Arrêter')}
          </Button>
        </>
      )}
      {(on || paused) && (
        <Button size={size} variant="danger" icon={<PowerOff size={14} />} loading={busy === 'stop'} onClick={() => void run(vm, 'stop')} title={t('Arrêt forcé')}>
          {compact ? '' : t('Forcer')}
        </Button>
      )}
    </div>
  )
}

function Snapshots({ vm }: { vm: VmDetails }) {
  const t = useT()
  const { confirm, prompt, toast } = useSession()
  const [list, setList] = useState<Snapshot[] | null>(null)
  const [busy, setBusy] = useState(false)
  const load = useCallback(() => void api.hv.snapshots(vm.key).then(setList).catch(() => setList([])), [vm.key])
  useEffect(load, [load])
  const op = async (kind: 'take' | 'restore' | 'delete', name: string): Promise<void> => {
    setBusy(true)
    const ok = await attemptOk(() => api.hv.snapshot(vm.key, kind, name), t('Instantané'))
    setBusy(false)
    if (ok) toast('success', kind === 'take' ? t('Instantané créé') : kind === 'restore' ? t('Instantané restauré') : t('Instantané supprimé'), name)
    load()
    void useVms.getState().refresh()
  }
  return (
    <div className="card">
      <h3>
        <History size={14} /> {t('Instantanés')}
        <span className="right">
          <Button
            size="sm"
            icon={<Camera size={13} />}
            loading={busy}
            onClick={async () => {
              const name = await prompt({ title: t('Nouvel instantané'), label: t('Nom'), value: `snap-${new Date().toISOString().slice(0, 16).replace(/[T:]/g, '-')}` })
              if (name) await op('take', name)
            }}
          >
            {t('Prendre')}
          </Button>
        </span>
      </h3>
      {list === null ? (
        <Spinner />
      ) : list.length === 0 ? (
        <div className="faint small">{t('Aucun instantané')}</div>
      ) : (
        <div className="col" style={{ gap: 2 }}>
          {list.map((s) => (
            <div key={s.name} className="list-item">
              <Camera size={14} className={s.current ? 'lvl-info' : 'faint'} />
              <div className="grow ellipsis">{s.name}</div>
              {s.current && <Badge tone="accent">{t('actuel')}</Badge>}
              <IconButton
                size="sm"
                title={t('Restaurer')}
                icon={<RotateCcw size={13} />}
                onClick={async () => {
                  if (
                    await confirm(
                      {
                        title: t('Restaurer « {name} » ?', { name: s.name }),
                        message: t('L’état actuel de la machine sera remplacé par celui de l’instantané. Les modifications non sauvegardées dans un instantané seront perdues.'),
                        danger: true,
                        confirmLabel: t('Restaurer')
                      },
                      true
                    )
                  )
                    await op('restore', s.name)
                }}
              />
              <IconButton
                size="sm"
                title={t('Supprimer')}
                icon={<Trash2 size={13} />}
                onClick={async () => {
                  if (await confirm({ title: t('Supprimer l’instantané « {name} » ?', { name: s.name }), message: t('Cette action est irréversible.'), danger: true }, true)) await op('delete', s.name)
                }}
              />
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export function VmDetail({ vmKey, onClose }: { vmKey: string; onClose?: () => void }) {
  const t = useT()
  const summary = useVms((s) => s.vms.find((v) => v.key === vmKey))
  const history = useVms((s) => s.history[vmKey] ?? EMPTY)
  const { confirm, prompt, openTab, notify } = useSession()
  const [vm, setVm] = useState<VmDetails | null>(null)
  const [error, setError] = useState('')
  const [tab, setTab] = useState<'overview' | 'hardware' | 'snapshots'>('overview')
  const [configuring, setConfiguring] = useState(false)
  const [busy, setBusy] = useState('')

  const load = useCallback(() => {
    api.hv
      .details(vmKey)
      .then((d) => (setVm(d), setError('')))
      .catch((e) => setError((e as Error).message))
  }, [vmKey])

  useEffect(load, [load, summary?.state])
  useEffect(() => {
    const id = setInterval(load, 8000)
    return () => clearInterval(id)
  }, [load])

  if (error && !vm) return <Callout tone="danger">{error}</Callout>
  if (!vm)
    return (
      <div className="empty">
        <Spinner />
      </div>
    )

  const live = { ...vm, ...summary }
  const memPct = live.memoryUsedMB && live.memoryMB ? (live.memoryUsedMB / live.memoryMB) * 100 : 0

  const doClone = async (): Promise<void> => {
    const name = await prompt({ title: t('Cloner la machine'), label: t('Nom du clone'), value: `${vm.name} (clone)` })
    if (!name) return
    setBusy('clone')
    const ok = await attemptOk(() => api.hv.clone(vm.key, name), t('Clonage impossible'))
    setBusy('')
    if (ok) notify('success', t('Clone créé'), name, 'vm')
    void useVms.getState().refresh()
  }

  const doExport = async (): Promise<void> => {
    let target: string | null
    if (vm.provider === 'proxmox') target = await prompt({ title: t('Sauvegarde vzdump'), label: t('Stockage Proxmox de destination'), value: 'local' })
    else target = await api.dialog.saveFile({ title: t('Exporter la machine'), defaultPath: `${vm.name}.ova`, filters: [{ name: 'OVA', extensions: ['ova'] }] })
    if (!target) return
    setBusy('export')
    const res = await attempt(() => api.hv.exportVm(vm.key, target!), t('Export impossible'))
    setBusy('')
    if (res) notify('success', t('Export terminé'), res, 'vm')
  }

  const doDelete = async (): Promise<void> => {
    const ok = await confirm(
      {
        title: t('Supprimer « {name} » ?', { name: vm.name }),
        message: t('La machine virtuelle et ses disques seront définitivement supprimés.\nCette action est irréversible.'),
        danger: true,
        confirmLabel: t('Supprimer définitivement')
      },
      true
    )
    if (!ok) return
    setBusy('delete')
    const res = await attemptOk(() => api.hv.remove(vm.key), t('Suppression impossible'))
    setBusy('')
    if (res) {
      notify('warning', t('Machine supprimée'), vm.name, 'vm')
      void useVms.getState().refresh()
      onClose?.()
    }
  }

  const openSsh = async (): Promise<void> => {
    const ip = live.ips[0]
    const servers = await api.store.get<ServerEntry[]>('servers', [])
    let srv = servers.find((s) => s.vmKey === vm.key || (ip && s.host === ip))
    if (!srv) {
      srv = {
        id: uid(),
        name: vm.name,
        host: ip ?? '',
        os: vm.osFamily === 'windows' ? 'windows' : 'linux',
        ssh: true,
        rdp: vm.osFamily === 'windows',
        sshPort: 22,
        rdpPort: 3389,
        username: vm.osFamily === 'windows' ? t('Administrateur') : 'root',
        authMethod: 'password',
        group: t('Machines virtuelles'),
        vmKey: vm.key
      }
      await api.store.set('servers', [...servers, srv])
    }
    openTab('sysadmin', { server: srv.id, edit: srv.host ? '' : '1' }, srv.name)
  }

  return (
    <div className="col anim-in" style={{ gap: 14 }}>
      <div className="vm-hero card">
        <div className="row wrap" style={{ alignItems: 'flex-start' }}>
          <div className={`os-badge os-${live.osFamily ?? 'other'}`}>{live.osFamily === 'windows' ? '⊞' : live.osFamily === 'linux' ? '🐧' : '◆'}</div>
          <div className="grow" style={{ minWidth: 200 }}>
            <div className="row" style={{ gap: 8 }}>
              <h2 style={{ margin: 0, fontSize: 20 }} className="selectable">
                {live.name}
              </h2>
              {live.provider === 'demo' && <span className="tag-demo">DÉMO</span>}
            </div>
            <div className="row small dim" style={{ gap: 10, marginTop: 4 }}>
              <span className="row" style={{ gap: 6 }}>
                <span className={`dot ${live.state}`} /> {t(STATE_LABEL[live.state])}
              </span>
              <span>{PROVIDER_LABEL[live.provider]}</span>
              {live.node && <span>{t('nœud')} {live.node}</span>}
              {live.os && <span>{live.os}</span>}
              {live.uptimeSec && <span>{t('depuis')} {formatUptime(live.uptimeSec)}</span>}
            </div>
          </div>
          {onClose && <IconButton title={t('Fermer')} icon={<X size={16} />} onClick={onClose} />}
        </div>
        <div className="row wrap" style={{ marginTop: 14, gap: 8 }}>
          <VmActions vm={live} />
          <div className="grow" />
          <Button size="md" variant="ghost" icon={<Terminal size={14} />} onClick={() => void openSsh()} title={t('Ouvrir une console SSH / RDP')}>
            {t('Console')}
          </Button>
          <IconButton title={t('Configurer')} icon={<Settings2 size={16} />} onClick={() => setConfiguring(true)} />
          <IconButton title={t('Cloner')} icon={<Copy size={16} />} loading={busy === 'clone'} onClick={() => void doClone()} />
          <IconButton title={t('Exporter')} icon={<Download size={16} />} loading={busy === 'export'} onClick={() => void doExport()} />
          <IconButton title={t('Supprimer')} icon={<Trash2 size={16} />} loading={busy === 'delete'} className="danger" onClick={() => void doDelete()} />
        </div>
      </div>

      <Segmented
        value={tab}
        onChange={setTab}
        options={[
          { value: 'overview', label: t('Vue d’ensemble') },
          { value: 'hardware', label: t('Matériel & réseau') },
          { value: 'snapshots', label: t('Instantanés') }
        ]}
      />

      {tab === 'overview' && (
        <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
          <div className="card">
            <h3>{t('Processeur')}</h3>
            <div className="metric-big">{live.cpuUsage !== undefined ? `${Math.round(live.cpuUsage)}%` : '—'}</div>
            <div className="faint small">{t('{n} vCPU', { n: live.cpuCount ?? '?' })}</div>
            <Sparkline values={history} height={44} />
          </div>
          <div className="card">
            <h3>{t('Mémoire')}</h3>
            <div className="metric-big">{live.memoryUsedMB ? formatMB(live.memoryUsedMB) : '—'}</div>
            <div className="faint small">
              {t('sur')} {formatMB(live.memoryMB)}
            </div>
            <div style={{ marginTop: 14 }}>
              <Meter value={memPct} />
            </div>
          </div>
          <div className="card">
            <h3>{t('Stockage')}</h3>
            <div className="metric-big">{live.storageTotalGB ? `${Math.round(live.storageTotalGB)} ${gbUnit()}` : `${live.disks.length}`}</div>
            <div className="faint small">{t('{n} disque(s)', { n: live.disks.length })}</div>
            {live.disks.slice(0, 2).map((d) => (
              <div key={d.name} style={{ marginTop: 8 }}>
                <div className="faint small ellipsis">{d.path ?? d.name}</div>
                {d.sizeGB && d.usedGB !== undefined && <Meter value={d.usedGB} max={d.sizeGB} />}
              </div>
            ))}
          </div>
          <div className="card">
            <h3>{t('Réseau')}</h3>
            <div className="metric-big mono" style={{ fontSize: 18 }}>
              {live.ips[0] ?? '—'}
            </div>
            <div className="faint small">{live.ips.length ? t('Adresse IP') : live.state === 'running' ? t('IP indisponible (outils invités requis)') : t('Machine arrêtée')}</div>
            {live.nics.slice(0, 2).map((n) => (
              <div key={n.name} className="small dim" style={{ marginTop: 6 }}>
                {n.name} · {n.type} <span className="faint mono">{n.mac}</span>
              </div>
            ))}
          </div>
          {live.notes && (
            <div className="card" style={{ gridColumn: '1 / -1' }}>
              <h3>{t('Notes')}</h3>
              <div className="dim selectable" style={{ whiteSpace: 'pre-wrap' }}>
                {live.notes}
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'hardware' && (
        <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))' }}>
          <div className="card">
            <h3>{t('Matériel virtuel')}</h3>
            <dl className="kv selectable">
              <dt>{t('Processeurs')}</dt>
              <dd>{live.cpuCount ?? '—'}</dd>
              <dt>{t('Mémoire')}</dt>
              <dd>{formatMB(live.memoryMB)}</dd>
              {Object.entries(live.hardware)
                .filter(([, v]) => v)
                .map(([k, v]) => (
                  <div key={k} style={{ display: 'contents' }}>
                    <dt>{t(k)}</dt>
                    <dd>{v}</dd>
                  </div>
                ))}
            </dl>
          </div>
          <div className="card">
            <h3>{t('Cartes réseau')}</h3>
            {live.nics.length === 0 && <div className="faint small">{t('Aucune carte réseau')}</div>}
            {live.nics.map((n) => (
              <dl key={n.name} className="kv selectable" style={{ marginBottom: 10 }}>
                <dt>{n.name}</dt>
                <dd>{n.type}</dd>
                <dt>MAC</dt>
                <dd className="mono">{n.mac ?? '—'}</dd>
                <dt>IP</dt>
                <dd className="mono">{n.ip ?? '—'}</dd>
              </dl>
            ))}
          </div>
          <div className="card">
            <h3>{t('Disques')}</h3>
            {live.disks.map((d) => (
              <dl key={d.name} className="kv selectable" style={{ marginBottom: 10 }}>
                <dt>{d.name}</dt>
                <dd className="mono small">{d.path}</dd>
                {d.sizeGB !== undefined && (
                  <>
                    <dt>{t('Capacité')}</dt>
                    <dd>{d.sizeGB} {gbUnit()}</dd>
                  </>
                )}
                {d.usedGB !== undefined && (
                  <>
                    <dt>{t('Utilisé')}</dt>
                    <dd>{d.usedGB} {gbUnit()}</dd>
                  </>
                )}
              </dl>
            ))}
          </div>
          <div className="card">
            <h3>{t('Autres informations')}</h3>
            <dl className="kv selectable">
              {Object.entries(live.extra)
                .filter(([, v]) => v)
                .map(([k, v]) => (
                  <div key={k} style={{ display: 'contents' }}>
                    <dt>{t(k)}</dt>
                    <dd className="small">{v}</dd>
                  </div>
                ))}
            </dl>
          </div>
        </div>
      )}

      {tab === 'snapshots' && <Snapshots vm={vm} />}

      {configuring && <ConfigureDialog vm={live} onClose={() => setConfiguring(false)} onDone={load} />}
    </div>
  )
}
