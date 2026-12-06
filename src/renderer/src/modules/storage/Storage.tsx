import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Archive,
  CalendarClock,
  Copy,
  Database,
  FolderOpen,
  HardDrive,
  History,
  Maximize2,
  Minimize2,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
  Trash2,
  TriangleAlert,
  Undo2
} from 'lucide-react'
import type { BackupDestinationInfo, BackupInfo, DiskOperation, HypervisorId, VirtualDisk } from '@shared/types'
import { api, type VmListResult } from '../../lib/api'
import { useLang, useT } from '../../lib/i18n'
import type { ModuleProps } from '../../lib/modules'
import { cx, formatBytes, gbUnit, timeAgo } from '../../lib/util'
import { attempt, attemptOk, useSession } from '../../stores/session'
import { Badge, Button, Callout, Empty, Field, IconButton, Meter, Modal, SearchInput, Segmented, Spinner, Toggle } from '../../components/ui'
import { PROVIDER_LABEL } from '../virtualization/VmDetail'
import './storage.css'

type View = 'disks' | 'backups'
type DiskAction = 'create' | 'resize' | 'clone' | 'compact' | 'delete'

/** Opérations disponibles selon l'hyperviseur (Proxmox : agrandir et supprimer seulement). */
const CAPS: Record<HypervisorId, DiskAction[]> = {
  virtualbox: ['create', 'resize', 'clone', 'compact', 'delete'],
  vmware: ['create', 'resize', 'clone', 'compact', 'delete'],
  demo: ['create', 'resize', 'clone', 'compact', 'delete'],
  proxmox: ['resize', 'delete']
}
const EXT: Partial<Record<HypervisorId, string>> = { virtualbox: 'vdi', vmware: 'vmdk', demo: 'vdi' }
const LOCAL: HypervisorId[] = ['virtualbox', 'vmware']

const GB = 1024 ** 3
const baseName = (p: string): string => p.split(/[\\/]/).pop() ?? p
const fmtGB = (gb?: number): string => (gb === undefined ? '—' : formatBytes(gb * GB))

export default function Storage({ tab }: ModuleProps) {
  const t = useT()
  const updateTab = useSession((s) => s.updateTab)
  const view = (tab.params?.view as View) || 'disks'
  return (
    <div className="page st-page">
      <div className="page-head">
        <div>
          <h1>{t('Stockage & sauvegardes')}</h1>
          <div className="sub">{t('Disques virtuels de vos hyperviseurs et copies de sécurité de votre profil.')}</div>
        </div>
        <div className="actions">
          <Segmented
            value={view}
            onChange={(v) => updateTab(tab.id, { params: { ...tab.params, view: v } })}
            options={[
              { value: 'disks' as const, label: t('Disques virtuels') },
              { value: 'backups' as const, label: t('Sauvegardes') }
            ]}
          />
        </div>
      </div>
      {view === 'backups' ? <Backups /> : <Disks />}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Disques virtuels                                                    */
/* ------------------------------------------------------------------ */

function Disks() {
  const t = useT()
  const confirm = useSession((s) => s.confirm)
  const toast = useSession((s) => s.toast)
  const [data, setData] = useState<{ disks: VirtualDisk[]; errors: VmListResult['errors'] } | null>(null)
  const [loading, setLoading] = useState(false)
  const [search, setSearch] = useState('')
  const [provider, setProvider] = useState<HypervisorId | ''>('')
  const [orphansOnly, setOrphansOnly] = useState(false)
  const [busy, setBusy] = useState<Record<string, string>>({})
  const [dialog, setDialog] = useState<{ kind: 'create' } | { kind: 'resize' | 'clone'; disk: VirtualDisk } | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    const r = await attempt(() => api.hv.disks(), t('Liste des disques indisponible'))
    if (r) setData(r)
    setLoading(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => {
    void load()
  }, [load])

  const run = async (disk: VirtualDisk | null, label: string, op: DiskOperation, done: string): Promise<boolean> => {
    const key = disk?.id ?? 'new'
    setBusy((b) => ({ ...b, [key]: label }))
    const ok = await attemptOk(() => api.hv.disk(op), t('Opération impossible'))
    setBusy(({ [key]: _, ...rest }) => rest)
    if (ok) {
      toast('success', done, disk ? baseName(disk.path) : undefined)
      await load()
      return true
    }
    return false
  }

  const disks = data?.disks ?? []
  const providers = [...new Set(disks.map((d) => d.provider))]
  const shown = useMemo(() => {
    const q = search.toLowerCase()
    return disks
      .filter((d) => (!provider || d.provider === provider) && (!orphansOnly || !d.attachedTo?.length))
      .filter((d) => !q || d.path.toLowerCase().includes(q) || d.attachedTo?.some((a) => a.toLowerCase().includes(q)))
      .sort((a, b) => (b.capacityGB ?? 0) - (a.capacityGB ?? 0))
  }, [disks, provider, orphansOnly, search])

  if (!data) return <Spinner />

  const capacity = disks.reduce((n, d) => n + (d.capacityGB ?? 0), 0)
  const used = disks.reduce((n, d) => n + (d.sizeOnDiskGB ?? 0), 0)
  const orphans = disks.filter((d) => !d.attachedTo?.length)
  const orphanGB = orphans.reduce((n, d) => n + (d.sizeOnDiskGB ?? 0), 0)

  return (
    <div className="anim-in col" style={{ gap: 16 }}>
      <div className="st-summary">
        <Summary icon={<HardDrive size={18} />} label={t('Disques')} value={disks.length} sub={t('{n} hyperviseur(s)', { n: providers.length })} />
        <Summary icon={<Database size={18} />} label={t('Capacité allouée')} value={fmtGB(capacity)} sub={t('taille maximale des disques')} />
        <Summary
          icon={<Archive size={18} />}
          label={t('Espace occupé')}
          value={fmtGB(used)}
          sub={capacity ? t('{p} % de la capacité', { p: Math.round((used / capacity) * 100) }) : '—'}
        />
        <Summary
          icon={<TriangleAlert size={18} />}
          label={t('Disques non attachés')}
          value={orphans.length}
          sub={orphans.length ? t('{s} récupérables', { s: fmtGB(orphanGB) }) : t('aucun disque orphelin')}
          tone={orphans.length ? 'warning' : undefined}
          onClick={orphans.length ? () => setOrphansOnly(true) : undefined}
        />
      </div>

      {data.errors.map((e) => (
        <Callout key={`${e.provider}-${e.sourceId}`} tone="warning">
          {PROVIDER_LABEL[e.provider]} : {e.error}
        </Callout>
      ))}

      <div className="row wrap">
        <div style={{ width: 280 }}>
          <SearchInput value={search} onChange={setSearch} placeholder={t('Rechercher un disque ou une VM…')} />
        </div>
        <select className="select" style={{ width: 200 }} value={provider} onChange={(e) => setProvider(e.target.value as HypervisorId | '')}>
          <option value="">{t('Tous les hyperviseurs')}</option>
          {providers.map((p) => (
            <option key={p} value={p}>
              {PROVIDER_LABEL[p]}
            </option>
          ))}
        </select>
        <label className="row small dim" style={{ gap: 8, cursor: 'pointer' }}>
          <Toggle value={orphansOnly} onChange={setOrphansOnly} />
          {t('Non attachés uniquement')}
        </label>
        <div className="grow" />
        <IconButton title={t('Actualiser')} icon={loading ? <Spinner /> : <RefreshCw size={15} />} onClick={() => void load()} />
        <Button variant="primary" icon={<Plus size={14} />} loading={!!busy.new} onClick={() => setDialog({ kind: 'create' })}>
          {t('Nouveau disque')}
        </Button>
      </div>

      {!disks.length ? (
        <Empty icon={<HardDrive size={30} />} title={t('Aucun disque virtuel')} text={t('Activez un hyperviseur dans les paramètres pour voir ses disques ici.')} />
      ) : (
        <div className="card" style={{ padding: 0 }}>
          <table className="table st-table">
            <thead>
              <tr>
                <th>{t('Disque')}</th>
                <th style={{ width: 130 }}>{t('Hyperviseur')}</th>
                <th style={{ width: 210 }}>{t('Occupation')}</th>
                <th style={{ width: 200 }}>{t('Attaché à')}</th>
                <th style={{ width: 170 }} />
              </tr>
            </thead>
            <tbody>
              {shown.map((d) => {
                const caps = CAPS[d.provider] ?? []
                const attached = !!d.attachedTo?.length
                const b = busy[d.id]
                return (
                  <tr key={d.id} className={cx(b && 'busy')}>
                    <td>
                      <div className="st-disk">
                        <HardDrive size={16} className="st-disk-icon" />
                        <div style={{ minWidth: 0 }}>
                          <div className="st-disk-name">
                            {baseName(d.path)} {d.format && <span className="st-format">{d.format}</span>}
                          </div>
                          <div className="small faint ellipsis mono" title={d.path}>
                            {d.node ? `${d.node} · ${d.storage ?? ''} · ` : ''}
                            {d.path}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <Badge>{PROVIDER_LABEL[d.provider]}</Badge>
                    </td>
                    <td>
                      <div className="st-usage">
                        <Meter value={d.sizeOnDiskGB ?? 0} max={d.capacityGB || 1} />
                        <span className="small dim">
                          {fmtGB(d.sizeOnDiskGB)} / {fmtGB(d.capacityGB)}
                        </span>
                      </div>
                    </td>
                    <td>
                      {attached ? (
                        <span className="small">{d.attachedTo!.join(', ')}</span>
                      ) : (
                        <Badge tone="warning">{t('Non attaché')}</Badge>
                      )}
                    </td>
                    <td>
                      {b ? (
                        <span className="row small dim" style={{ justifyContent: 'flex-end', gap: 8 }}>
                          <Spinner /> {b}
                        </span>
                      ) : (
                        <div className="row" style={{ gap: 2, justifyContent: 'flex-end' }}>
                          {caps.includes('resize') && <IconButton size="sm" title={t('Agrandir')} icon={<Maximize2 size={14} />} onClick={() => setDialog({ kind: 'resize', disk: d })} />}
                          {caps.includes('clone') && <IconButton size="sm" title={t('Cloner')} icon={<Copy size={14} />} onClick={() => setDialog({ kind: 'clone', disk: d })} />}
                          {caps.includes('compact') && (
                            <IconButton
                              size="sm"
                              title={t('Compacter (récupère l’espace libéré dans la VM)')}
                              icon={<Minimize2 size={14} />}
                              onClick={async () => {
                                const ok = await confirm(
                                  {
                                    title: t('Compacter « {n} » ?', { n: baseName(d.path) }),
                                    message: t('La machine virtuelle doit être éteinte. L’opération peut durer plusieurs minutes sur un gros disque.'),
                                    confirmLabel: t('Compacter')
                                  },
                                  true
                                )
                                if (ok) await run(d, t('Compactage…'), { op: 'compact', disk: d }, t('Disque compacté'))
                              }}
                            />
                          )}
                          {LOCAL.includes(d.provider) && <IconButton size="sm" title={t('Afficher dans l’explorateur')} icon={<FolderOpen size={14} />} onClick={() => void api.shell.showItem(d.path)} />}
                          {caps.includes('delete') && (
                            <IconButton
                              size="sm"
                              title={attached ? t('Détachez d’abord le disque de sa VM') : t('Supprimer')}
                              disabled={attached}
                              icon={<Trash2 size={14} />}
                              onClick={async () => {
                                const ok = await confirm(
                                  {
                                    title: t('Supprimer définitivement « {n} » ?', { n: baseName(d.path) }),
                                    message: t('Le fichier du disque et toutes ses données sont effacés. Cette action est irréversible.'),
                                    confirmLabel: t('Supprimer le disque'),
                                    danger: true
                                  },
                                  true
                                )
                                if (ok) await run(d, t('Suppression…'), { op: 'delete', disk: d }, t('Disque supprimé'))
                              }}
                            />
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                )
              })}
              {!shown.length && (
                <tr>
                  <td colSpan={5} className="faint small" style={{ padding: 18 }}>
                    {t('Aucun disque ne correspond.')}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {dialog?.kind === 'create' && (
        <CreateDiskDialog
          onClose={() => setDialog(null)}
          onCreate={async (op) => {
            setDialog(null)
            await run(null, t('Création…'), op, t('Disque créé'))
          }}
        />
      )}
      {dialog?.kind === 'resize' && (
        <ResizeDialog
          disk={dialog.disk}
          onClose={() => setDialog(null)}
          onResize={async (sizeGB) => {
            const d = dialog.disk
            setDialog(null)
            await run(d, t('Agrandissement…'), { op: 'resize', disk: d, sizeGB }, t('Disque agrandi'))
          }}
        />
      )}
      {dialog?.kind === 'clone' && (
        <CloneDialog
          disk={dialog.disk}
          onClose={() => setDialog(null)}
          onClone={async (target) => {
            const d = dialog.disk
            setDialog(null)
            await run(d, t('Clonage…'), { op: 'clone', disk: d, target }, t('Disque cloné'))
          }}
        />
      )}
    </div>
  )
}

function Summary({ icon, label, value, sub, tone, onClick }: { icon: React.ReactNode; label: string; value: React.ReactNode; sub: string; tone?: 'warning'; onClick?: () => void }) {
  return (
    <div className={cx('st-sum', tone, onClick && 'link')} onClick={onClick}>
      <div className="st-sum-icon">{icon}</div>
      <div>
        <div className="small faint">{label}</div>
        <div className="st-sum-value">{value}</div>
        <div className="small dim">{sub}</div>
      </div>
    </div>
  )
}

function CreateDiskDialog({ onClose, onCreate }: { onClose: () => void; onCreate: (op: DiskOperation) => void }) {
  const t = useT()
  const [sources, setSources] = useState<{ provider: HypervisorId; sourceId: string; label: string }[] | null>(null)
  const [source, setSource] = useState('')
  const [path, setPath] = useState('')
  const [size, setSize] = useState(32)

  useEffect(() => {
    void api.hv.sources().then((all) => {
      const list = all.filter((s) => CAPS[s.provider]?.includes('create'))
      setSources(list)
      if (list[0]) setSource(`${list[0].provider}|${list[0].sourceId}`)
    })
  }, [])

  const [provider, sourceId] = source.split('|') as [HypervisorId, string]
  const ext = EXT[provider] ?? 'vdi'
  const valid = !!source && path.trim().length > 0 && size >= 1 && size <= 16384

  return (
    <Modal
      title={t('Nouveau disque virtuel')}
      icon={<HardDrive size={18} />}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t('Annuler')}
          </Button>
          <Button variant="primary" disabled={!valid} onClick={() => onCreate({ op: 'create', provider, sourceId, path: path.trim(), sizeGB: size })}>
            {t('Créer le disque')}
          </Button>
        </>
      }
    >
      {!sources ? (
        <Spinner />
      ) : !sources.length ? (
        <Callout tone="info">{t('Aucun hyperviseur ne permet de créer un disque ici. Activez VirtualBox ou VMware Workstation dans les paramètres (Proxmox : utilisez son interface).')}</Callout>
      ) : (
        <div className="col" style={{ gap: 12 }}>
          <Field label={t('Hyperviseur')}>
            <select className="select" value={source} onChange={(e) => setSource(e.target.value)}>
              {sources.map((s) => (
                <option key={`${s.provider}|${s.sourceId}`} value={`${s.provider}|${s.sourceId}`}>
                  {s.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t('Fichier')} hint={t('Format {f}, alloué dynamiquement : il ne grossit qu’au fur et à mesure de l’écriture.', { f: ext.toUpperCase() })}>
            <div className="row">
              <input className="input mono" value={path} onChange={(e) => setPath(e.target.value)} placeholder={`D:\\VMs\\data.${ext}`} />
              <Button
                icon={<FolderOpen size={14} />}
                onClick={async () => {
                  const p = await api.dialog.saveFile({ title: t('Emplacement du disque'), defaultPath: `disque.${ext}`, filters: [{ name: ext.toUpperCase(), extensions: [ext] }] })
                  if (p) setPath(p)
                }}
              >
                {t('Parcourir')}
              </Button>
            </div>
          </Field>
          <Field label={t('Taille maximale : {s}', { s: fmtGB(size) })}>
            <div className="row">
              <input className="range grow" type="range" min={1} max={1024} value={Math.min(size, 1024)} onChange={(e) => setSize(Number(e.target.value))} />
              <input className="input" type="number" min={1} max={16384} style={{ width: 100 }} value={size} onChange={(e) => setSize(Number(e.target.value))} />
              <span className="small dim">{gbUnit()}</span>
            </div>
          </Field>
        </div>
      )}
    </Modal>
  )
}

function ResizeDialog({ disk, onClose, onResize }: { disk: VirtualDisk; onClose: () => void; onResize: (gb: number) => void }) {
  const t = useT()
  const current = Math.ceil(disk.capacityGB ?? 1)
  const [size, setSize] = useState(current + 16)
  const valid = size > current
  return (
    <Modal
      title={t('Agrandir « {n} »', { n: baseName(disk.path) })}
      icon={<Maximize2 size={18} />}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t('Annuler')}
          </Button>
          <Button variant="primary" disabled={!valid} onClick={() => onResize(size)}>
            {t('Agrandir')}
          </Button>
        </>
      }
    >
      <div className="col" style={{ gap: 12 }}>
        <div className="st-resize">
          <div>
            <div className="small faint">{t('Actuelle')}</div>
            <strong>{fmtGB(disk.capacityGB)}</strong>
          </div>
          <span className="faint">→</span>
          <div>
            <div className="small faint">{t('Nouvelle')}</div>
            <strong className={valid ? 'accent' : 'lvl-error'}>{fmtGB(size)}</strong>
          </div>
        </div>
        <Field label={t('Nouvelle taille (Go)')}>
          <input className="input" type="number" min={current + 1} value={size} onChange={(e) => setSize(Number(e.target.value))} />
        </Field>
        {!valid && <div className="small lvl-error">{t('Un disque ne peut qu’être agrandi : choisissez plus de {n} Go.', { n: current })}</div>}
        <Callout tone="info">{t('Il faudra ensuite étendre la partition dans le système invité (Gestion des disques sous Windows, growpart / resize2fs sous Linux).')}</Callout>
      </div>
    </Modal>
  )
}

function CloneDialog({ disk, onClose, onClone }: { disk: VirtualDisk; onClose: () => void; onClone: (target: string) => void }) {
  const t = useT()
  const ext = baseName(disk.path).split('.').pop() ?? EXT[disk.provider] ?? 'vdi'
  const [target, setTarget] = useState(disk.path.replace(/(\.[^.\\/]+)$/, `-copie$1`))
  return (
    <Modal
      title={t('Cloner « {n} »', { n: baseName(disk.path) })}
      icon={<Copy size={18} />}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t('Annuler')}
          </Button>
          <Button variant="primary" disabled={!target.trim() || target === disk.path} onClick={() => onClone(target.trim())}>
            {t('Cloner')}
          </Button>
        </>
      }
    >
      <Field label={t('Fichier de destination')} hint={t('Le clone est un disque indépendant, utilisable par une autre VM.')}>
        <div className="row">
          <input className="input mono" value={target} onChange={(e) => setTarget(e.target.value)} />
          <Button
            icon={<FolderOpen size={14} />}
            onClick={async () => {
              const p = await api.dialog.saveFile({ title: t('Destination du clone'), defaultPath: baseName(target), filters: [{ name: ext.toUpperCase(), extensions: [ext] }] })
              if (p) setTarget(p)
            }}
          >
            {t('Parcourir')}
          </Button>
        </div>
      </Field>
    </Modal>
  )
}

/* ------------------------------------------------------------------ */
/* Sauvegardes                                                         */
/* ------------------------------------------------------------------ */

const INTERVALS = [1, 6, 12, 24, 72, 168]

function Backups() {
  const t = useT()
  const lang = useLang()
  const settings = useSession((s) => s.settings)
  const updateSettings = useSession((s) => s.updateSettings)
  const confirm = useSession((s) => s.confirm)
  const toast = useSession((s) => s.toast)
  const cfg = settings.backup
  const [list, setList] = useState<BackupInfo[] | null>(null)
  const [dest, setDest] = useState<BackupDestinationInfo | null>(null)
  const [undoAt, setUndoAt] = useState<number | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [restored, setRestored] = useState<{ vaultKept: boolean; undo: boolean } | null>(null)

  const load = useCallback(async () => {
    const [l, d, u] = await Promise.all([
      api.backup.list().catch(() => [] as BackupInfo[]),
      api.backup.destination().catch(() => null),
      api.backup.canUndo().catch(() => null)
    ])
    setList(l)
    setDest(d)
    setUndoAt(u)
  }, [])
  useEffect(() => {
    void load()
  }, [load, cfg.destination, cfg.lastBackupAt])

  const setCfg = (patch: Partial<typeof cfg>): void => updateSettings((s) => ({ ...s, backup: { ...s.backup, ...patch } }))

  const backupNow = async (): Promise<void> => {
    setBusy('create')
    const b = await attempt(() => api.backup.create(), t('Sauvegarde impossible'))
    setBusy(null)
    if (b) {
      toast('success', t('Profil sauvegardé'), formatBytes(b.sizeBytes))
      void load()
    }
  }

  const restore = async (b: BackupInfo): Promise<void> => {
    const ok = await confirm(
      {
        title: t('Restaurer la sauvegarde du {d} ?', { d: new Date(b.createdAt).toLocaleString(lang) }),
        message: t('Vos paramètres, serveurs, réseau, notes, fiches, playlists et secrets reviennent à cet état. L’état actuel est mis de côté : vous pourrez annuler la restauration.'),
        confirmLabel: t('Restaurer'),
        danger: true
      },
      true
    )
    if (!ok) return
    setBusy(b.name)
    const r = await attempt(() => api.backup.restore(b.name), t('Restauration impossible'))
    setBusy(null)
    if (r) setRestored({ vaultKept: r.vaultKept, undo: false })
  }

  const undo = async (): Promise<void> => {
    const ok = await confirm({ title: t('Annuler la dernière restauration ?'), message: t('Le profil revient à l’état où il était juste avant la restauration.'), confirmLabel: t('Annuler la restauration') }, true)
    if (!ok) return
    setBusy('undo')
    const r = await attempt(() => api.backup.undo(), t('Annulation impossible'))
    setBusy(null)
    if (r) setRestored({ vaultKept: r.vaultKept, undo: true })
  }

  const next = cfg.enabled && cfg.destination ? (cfg.lastBackupAt ? cfg.lastBackupAt + cfg.intervalHours * 3600_000 : Date.now()) : null
  const total = (list ?? []).reduce((n, b) => n + b.sizeBytes, 0)
  const stale = cfg.lastBackupAt ? Date.now() - cfg.lastBackupAt > 7 * 86_400_000 : true

  return (
    <div className="anim-in col" style={{ gap: 16 }}>
      <div className={cx('st-hero', !cfg.destination ? 'none' : stale ? 'stale' : 'ok')}>
        <div className="st-hero-icon">{!cfg.destination || stale ? <TriangleAlert size={24} /> : <ShieldCheck size={24} />}</div>
        <div className="grow">
          <div className="st-hero-title">
            {!cfg.destination
              ? t('Aucune destination de sauvegarde')
              : cfg.lastBackupAt
                ? t('Dernière sauvegarde {when}', { when: timeAgo(cfg.lastBackupAt, lang) })
                : t('Aucune sauvegarde pour le moment')}
          </div>
          <div className="small dim">
            {!cfg.destination
              ? t('Choisissez un dossier, idéalement sur un autre disque ou un NAS, pour protéger votre profil.')
              : next
                ? next <= Date.now()
                  ? t('Sauvegarde automatique imminente.')
                  : t('Prochaine sauvegarde automatique : {d}', { d: new Date(next).toLocaleString(lang, { dateStyle: 'medium', timeStyle: 'short' }) })
                : t('Sauvegardes automatiques désactivées.')}
          </div>
        </div>
        <Button variant="primary" icon={<Save size={14} />} disabled={!cfg.destination} loading={busy === 'create'} onClick={() => void backupNow()}>
          {t('Sauvegarder maintenant')}
        </Button>
      </div>

      {undoAt && (
        <Callout tone="info" icon={<Undo2 size={17} />}>
          <div className="row wrap">
            <span className="grow">{t('Une restauration a été effectuée {when}. L’état précédent est conservé.', { when: timeAgo(undoAt, lang) })}</span>
            <Button size="sm" icon={<Undo2 size={13} />} loading={busy === 'undo'} onClick={() => void undo()}>
              {t('Annuler la restauration')}
            </Button>
          </div>
        </Callout>
      )}

      <div className="st-backup-grid">
        <div className="card">
          <h3>
            <CalendarClock size={14} /> {t('Planification')}
          </h3>
          <div className="col" style={{ gap: 14 }}>
            <Field label={t('Destination')}>
              <div className="row">
                <input className="input mono" readOnly value={cfg.destination} placeholder={t('Aucun dossier choisi')} />
                <Button
                  icon={<FolderOpen size={14} />}
                  onClick={async () => {
                    const f = await api.dialog.openFolder(t('Dossier des sauvegardes'))
                    if (f) setCfg({ destination: f })
                  }}
                >
                  {t('Choisir')}
                </Button>
              </div>
            </Field>
            {dest && cfg.destination && (
              <div className="small">
                {dest.reachable ? (
                  <>
                    <Meter value={(dest.totalBytes ?? 0) - (dest.freeBytes ?? 0)} max={dest.totalBytes || 1} />
                    <div className="dim" style={{ marginTop: 6 }}>
                      {t('{free} libres sur {total}', { free: formatBytes(dest.freeBytes), total: formatBytes(dest.totalBytes) })}
                    </div>
                  </>
                ) : (
                  <span className="lvl-warning">{t('Dossier inaccessible (disque débranché ou partage réseau hors ligne ?)')}</span>
                )}
              </div>
            )}
            <label className="st-switch">
              <Toggle value={cfg.enabled} onChange={(enabled) => setCfg({ enabled })} disabled={!cfg.destination} />
              <span className="grow">{t('Sauvegardes automatiques')}</span>
            </label>
            <div className="row">
              <Field label={t('Fréquence')} className="grow">
                <select className="select" value={cfg.intervalHours} disabled={!cfg.enabled} onChange={(e) => setCfg({ intervalHours: Number(e.target.value) })}>
                  {INTERVALS.map((h) => (
                    <option key={h} value={h}>
                      {h === 1 ? t('Toutes les heures') : h < 24 ? t('Toutes les {n} h', { n: h }) : h === 24 ? t('Une fois par jour') : h === 168 ? t('Une fois par semaine') : t('Tous les {n} jours', { n: h / 24 })}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={t('Conserver')} className="grow">
                <select className="select" value={cfg.keep} onChange={(e) => setCfg({ keep: Number(e.target.value) })}>
                  {[3, 5, 10, 20, 50].map((n) => (
                    <option key={n} value={n}>
                      {t('{n} dernières', { n })}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <div className="small faint">{t('La vérification a lieu toutes les 10 minutes : une sauvegarde manquée pendant que l’application était fermée est rattrapée au démarrage.')}</div>
          </div>
        </div>

        <div className="card">
          <h3>
            <ShieldCheck size={14} /> {t('Contenu d’une sauvegarde')}
          </h3>
          <ul className="st-included">
            <li className="yes">{t('Paramètres, thèmes, espaces de travail et widgets')}</li>
            <li className="yes">{t('Serveurs, carte réseau, automatisations')}</li>
            <li className="yes">{t('Coffre-fort (mots de passe chiffrés, illisibles sans votre mot de passe)')}</li>
            <li className="yes">{t('Notes, fiches de révision, progression Academy et PDF importés')}</li>
            <li className="yes">{t('Playlists, favoris, ambiances et historique d’écoute')}</li>
            <li className="no">{t('Les machines virtuelles elles-mêmes : utilisez les instantanés ou l’export OVA')}</li>
            <li className="no">{t('Vos fichiers musicaux (seule la bibliothèque est mémorisée)')}</li>
          </ul>
        </div>
      </div>

      <div className="card" style={{ padding: 0 }}>
        <div className="st-list-head">
          <History size={15} className="accent" />
          <strong className="grow">{t('Sauvegardes disponibles')}</strong>
          {list && list.length > 0 && <span className="small faint">{t('{n} · {s} au total', { n: list.length, s: formatBytes(total) })}</span>}
          {cfg.destination && (
            <Button size="sm" variant="ghost" icon={<FolderOpen size={13} />} onClick={() => void attempt(() => api.backup.open(), t('Ouverture impossible'))}>
              {t('Ouvrir le dossier')}
            </Button>
          )}
        </div>
        {!list ? (
          <div style={{ padding: 20 }}>
            <Spinner />
          </div>
        ) : !list.length ? (
          <div className="faint small" style={{ padding: '6px 18px 20px' }}>
            {cfg.destination ? t('Aucune sauvegarde dans ce dossier.') : t('Choisissez d’abord une destination.')}
          </div>
        ) : (
          <table className="table">
            <tbody>
              {list.map((b, i) => (
                <tr key={b.name}>
                  <td style={{ width: 36 }}>
                    <Archive size={16} className={i === 0 ? 'accent' : 'faint'} />
                  </td>
                  <td>
                    <div>{new Date(b.createdAt).toLocaleString(lang, { dateStyle: 'full', timeStyle: 'short' })}</div>
                    <div className="small faint">{timeAgo(b.createdAt, lang)}</div>
                  </td>
                  <td className="small dim" style={{ width: 110 }}>
                    {formatBytes(b.sizeBytes)}
                  </td>
                  <td style={{ width: 90 }}>{i === 0 && <Badge tone="success">{t('La plus récente')}</Badge>}</td>
                  <td style={{ width: 200 }}>
                    <div className="row" style={{ gap: 4, justifyContent: 'flex-end' }}>
                      <Button size="sm" icon={<RotateCcw size={13} />} loading={busy === b.name} disabled={!!busy} onClick={() => void restore(b)}>
                        {t('Restaurer')}
                      </Button>
                      <IconButton
                        size="sm"
                        title={t('Supprimer')}
                        icon={<Trash2 size={14} />}
                        disabled={!!busy}
                        onClick={async () => {
                          const ok = await confirm({ title: t('Supprimer cette sauvegarde ?'), message: new Date(b.createdAt).toLocaleString(lang), danger: true, confirmLabel: t('Supprimer') })
                          if (ok && (await attemptOk(() => api.backup.remove(b.name), t('Suppression impossible')))) void load()
                        }}
                      />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {restored && (
        <Modal
          title={restored.undo ? t('Restauration annulée') : t('Restauration terminée')}
          icon={<ShieldCheck size={18} className="lvl-success" />}
          onClose={() => api.window.reload()}
          footer={
            <Button variant="primary" icon={<RefreshCw size={14} />} onClick={() => api.window.reload()}>
              {t('Recharger l’interface')}
            </Button>
          }
        >
          <div className="col" style={{ gap: 12 }}>
            <div>{t('Les données du profil ont été remplacées. L’interface va se recharger pour les afficher.')}</div>
            {restored.vaultKept && (
              <Callout tone="warning">
                {t('Cette sauvegarde a été faite avec un ancien mot de passe : son coffre-fort n’était pas lisible, vos mots de passe enregistrés actuels ont donc été conservés.')}
              </Callout>
            )}
          </div>
        </Modal>
      )}
    </div>
  )
}
