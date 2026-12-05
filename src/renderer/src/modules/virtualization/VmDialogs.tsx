import { useEffect, useMemo, useState } from 'react'
import { FolderOpen, Plus, Upload } from 'lucide-react'
import type { HypervisorId, OsTypeOption, ProxmoxOptions, VmCreateSpec, VmDetails } from '@shared/types'
import { api } from '../../lib/api'
import { useT } from '../../lib/i18n'
import { attempt, useSession } from '../../stores/session'
import { useVms } from '../../stores/vms'
import { Button, Callout, Field, Modal, Spinner } from '../../components/ui'

type Source = { provider: HypervisorId; sourceId: string; label: string }

export function useSources(): Source[] {
  const [sources, setSources] = useState<Source[]>([])
  const settings = useSession((s) => s.settings.hypervisors)
  const demo = useSession((s) => s.settings.demoMode)
  useEffect(() => {
    void api.hv.statuses().then((st) => setSources(st.filter((s) => s.available).map(({ provider, sourceId, label }) => ({ provider, sourceId, label }))))
  }, [settings, demo])
  return sources
}

export function CreateVmDialog({ onClose }: { onClose: () => void }) {
  const t = useT()
  const sources = useSources()
  const toast = useSession((s) => s.toast)
  const [src, setSrc] = useState<Source | null>(null)
  const [osTypes, setOsTypes] = useState<OsTypeOption[]>([])
  const [pve, setPve] = useState<ProxmoxOptions | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [spec, setSpec] = useState<Omit<VmCreateSpec, 'provider' | 'sourceId'>>({ name: '', osType: '', cpuCount: 2, memoryMB: 4096, diskGB: 40 })

  useEffect(() => {
    if (!src && sources.length) setSrc(sources[0])
  }, [sources, src])

  useEffect(() => {
    if (!src) return
    setOsTypes([])
    setPve(null)
    void api.hv.osTypes(src.provider, src.sourceId).then((list) => {
      setOsTypes(list)
      setSpec((s) => ({ ...s, osType: list.find((o) => /11|ubuntu/i.test(o.label))?.id ?? list[0]?.id ?? '' }))
    })
    if (src.provider === 'proxmox')
      void api.hv
        .proxmoxOptions(src.sourceId)
        .then((o) => {
          setPve(o)
          setSpec((s) => ({ ...s, node: o.nodes[0], storage: o.storages.find((x) => x.node === o.nodes[0] && x.content.includes('images'))?.id, bridge: 'vmbr0' }))
        })
        .catch((e) => setError((e as Error).message))
  }, [src])

  const groups = useMemo(() => {
    const g: Record<string, OsTypeOption[]> = { windows: [], linux: [], other: [] }
    for (const o of osTypes) g[o.family].push(o)
    return g
  }, [osTypes])

  const submit = async (): Promise<void> => {
    if (!src) return
    setBusy(true)
    setError('')
    try {
      await api.hv.create({ ...spec, provider: src.provider, sourceId: src.sourceId })
      toast('success', t('Machine créée'), spec.name)
      void useVms.getState().refresh()
      onClose()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const set = <K extends keyof typeof spec>(k: K, v: (typeof spec)[K]): void => setSpec((s) => ({ ...s, [k]: v }))

  return (
    <Modal
      title={t('Nouvelle machine virtuelle')}
      onClose={onClose}
      wide
      icon={<Plus size={18} />}
      footer={
        <>
          <Button onClick={onClose}>{t('Annuler')}</Button>
          <Button variant="primary" loading={busy} disabled={!src || !spec.name.trim() || !spec.osType} onClick={() => void submit()}>
            {t('Créer la machine')}
          </Button>
        </>
      }
    >
      {!sources.length ? (
        <Callout tone="warning">{t('Aucun hyperviseur disponible. Installez VirtualBox ou VMware Workstation, ajoutez un hôte Proxmox, ou activez le mode démo dans les paramètres.')}</Callout>
      ) : (
        <>
          <Field label={t('Hyperviseur')}>
            <div className="row wrap" style={{ gap: 6 }}>
              {sources.map((s) => (
                <button key={`${s.provider}${s.sourceId}`} className={`chip ${src?.sourceId === s.sourceId && src.provider === s.provider ? 'active' : ''}`} onClick={() => setSrc(s)}>
                  {s.label}
                </button>
              ))}
            </div>
          </Field>
          <div className="grid" style={{ gridTemplateColumns: '1fr 1fr' }}>
            <Field label={t('Nom')}>
              <input className="input" autoFocus value={spec.name} onChange={(e) => set('name', e.target.value)} placeholder="SRV-01" />
            </Field>
            <Field label={t('Système d\u2019exploitation invité')}>
              <select className="select" value={spec.osType} onChange={(e) => set('osType', e.target.value)}>
                {!osTypes.length && <option>{t('Chargement…')}</option>}
                {(['windows', 'linux', 'other'] as const).map(
                  (f) =>
                    groups[f].length > 0 && (
                      <optgroup key={f} label={f === 'windows' ? 'Windows' : f === 'linux' ? 'Linux' : t('Autres')}>
                        {groups[f].map((o) => (
                          <option key={o.id} value={o.id}>
                            {o.label}
                          </option>
                        ))}
                      </optgroup>
                    )
                )}
              </select>
            </Field>
            <Field label={t('Processeurs : {n}', { n: spec.cpuCount })}>
              <input type="range" className="range" min={1} max={16} value={spec.cpuCount} style={{ ['--p' as string]: `${(spec.cpuCount / 16) * 100}%` }} onChange={(e) => set('cpuCount', Number(e.target.value))} />
            </Field>
            <Field label={t('Mémoire : {n} Mo', { n: spec.memoryMB })}>
              <input
                type="range"
                className="range"
                min={512}
                max={32768}
                step={512}
                value={spec.memoryMB}
                style={{ ['--p' as string]: `${(spec.memoryMB / 32768) * 100}%` }}
                onChange={(e) => set('memoryMB', Number(e.target.value))}
              />
            </Field>
            <Field label={t('Disque (Go)')}>
              <input className="input" type="number" min={1} max={4096} value={spec.diskGB} onChange={(e) => set('diskGB', Number(e.target.value))} />
            </Field>
            {src?.provider === 'proxmox' ? (
              <Field label={t('Image ISO')}>
                <select className="select" value={spec.isoPath ?? ''} onChange={(e) => set('isoPath', e.target.value || undefined)}>
                  <option value="">{t('Aucune')}</option>
                  {pve?.isos
                    .filter((i) => i.node === spec.node)
                    .map((i) => (
                      <option key={i.volid} value={i.volid}>
                        {i.volid}
                      </option>
                    ))}
                </select>
              </Field>
            ) : (
              <Field label={t('Image ISO (facultatif)')}>
                <div className="row">
                  <input className="input" value={spec.isoPath ?? ''} onChange={(e) => set('isoPath', e.target.value || undefined)} placeholder="C:\\ISO\\…" />
                  <Button
                    iconOnly
                    icon={<FolderOpen size={15} />}
                    title={t('Parcourir')}
                    onClick={async () => {
                      const f = await api.dialog.openFiles({ title: t('Choisir une image ISO'), filters: [{ name: 'ISO', extensions: ['iso'] }] })
                      if (f[0]) set('isoPath', f[0])
                    }}
                  />
                </div>
              </Field>
            )}
          </div>
          {src?.provider === 'proxmox' && pve && (
            <div className="grid" style={{ gridTemplateColumns: '1fr 1fr 1fr' }}>
              <Field label={t('Nœud')}>
                <select className="select" value={spec.node} onChange={(e) => set('node', e.target.value)}>
                  {pve.nodes.map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </select>
              </Field>
              <Field label={t('Stockage')}>
                <select className="select" value={spec.storage} onChange={(e) => set('storage', e.target.value)}>
                  {pve.storages
                    .filter((s) => s.node === spec.node && s.content.includes('images'))
                    .map((s) => (
                      <option key={s.id}>{s.id}</option>
                    ))}
                </select>
              </Field>
              <Field label={t('Pont réseau')}>
                <select className="select" value={spec.bridge} onChange={(e) => set('bridge', e.target.value)}>
                  {pve.bridges
                    .filter((b) => b.node === spec.node)
                    .map((b) => (
                      <option key={b.id}>{b.id}</option>
                    ))}
                  {!pve.bridges.length && <option>vmbr0</option>}
                </select>
              </Field>
            </div>
          )}
          {src && src.provider !== 'proxmox' && (
            <Field label={t('Dossier (facultatif)')} hint={t('Par défaut : dossier des machines de l\u2019hyperviseur.')}>
              <div className="row">
                <input className="input" value={spec.folder ?? ''} onChange={(e) => set('folder', e.target.value || undefined)} />
                <Button
                  iconOnly
                  icon={<FolderOpen size={15} />}
                  title={t('Parcourir')}
                  onClick={async () => {
                    const f = await api.dialog.openFolder()
                    if (f) set('folder', f)
                  }}
                />
              </div>
            </Field>
          )}
        </>
      )}
      {error && <Callout tone="danger">{error}</Callout>}
    </Modal>
  )
}

export function ConfigureDialog({ vm, onClose, onDone }: { vm: VmDetails; onClose: () => void; onDone: () => void }) {
  const t = useT()
  const [name, setName] = useState(vm.name)
  const [cpu, setCpu] = useState(vm.cpuCount ?? 1)
  const [mem, setMem] = useState(vm.memoryMB ?? 1024)
  const [notes, setNotes] = useState(vm.notes ?? '')
  const [busy, setBusy] = useState(false)
  const running = vm.state === 'running' || vm.state === 'paused'
  const save = async (): Promise<void> => {
    setBusy(true)
    const ok = await attempt(
      () =>
        api.hv.configure(vm.key, {
          name: name !== vm.name ? name : undefined,
          cpuCount: cpu !== vm.cpuCount ? cpu : undefined,
          memoryMB: mem !== vm.memoryMB ? mem : undefined,
          notes: notes !== (vm.notes ?? '') ? notes : undefined
        }),
      t('Configuration impossible')
    )
    setBusy(false)
    if (ok !== undefined) {
      useSession.getState().toast('success', t('Configuration enregistrée'), name)
      onDone()
      onClose()
    }
  }
  return (
    <Modal
      title={t('Configurer · {name}', { name: vm.name })}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>{t('Annuler')}</Button>
          <Button variant="primary" loading={busy} onClick={() => void save()}>
            {t('Enregistrer')}
          </Button>
        </>
      }
    >
      {running && <Callout tone="warning">{t('La plupart des hyperviseurs exigent que la machine soit arrêtée pour modifier le processeur ou la mémoire.')}</Callout>}
      <Field label={t('Nom')}>
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <div className="grid" style={{ gridTemplateColumns: '1fr 1fr' }}>
        <Field label={t('Processeurs')}>
          <input className="input" type="number" min={1} max={64} value={cpu} onChange={(e) => setCpu(Number(e.target.value))} />
        </Field>
        <Field label={t('Mémoire (Mo)')}>
          <input className="input" type="number" min={256} step={256} value={mem} onChange={(e) => setMem(Number(e.target.value))} />
        </Field>
      </div>
      <Field label={t('Notes')}>
        <textarea className="textarea" rows={4} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </Field>
    </Modal>
  )
}

export function ImportDialog({ onClose }: { onClose: () => void }) {
  const t = useT()
  const sources = useSources().filter((s) => s.provider !== 'proxmox')
  const [src, setSrc] = useState<Source | null>(null)
  const [path, setPath] = useState('')
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (!src && sources.length) setSrc(sources[0])
  }, [sources, src])
  const run = async (): Promise<void> => {
    if (!src) return
    setBusy(true)
    const ok = await attempt(() => api.hv.importVm(src.provider, src.sourceId, path, name || undefined), t('Import impossible'))
    setBusy(false)
    if (ok !== undefined) {
      useSession.getState().notify('success', t('Import terminé'), name || path, 'vm')
      void useVms.getState().refresh()
      onClose()
    }
  }
  return (
    <Modal
      title={t('Importer une machine')}
      onClose={onClose}
      icon={<Upload size={18} />}
      footer={
        <>
          <Button onClick={onClose}>{t('Annuler')}</Button>
          <Button variant="primary" loading={busy} disabled={!path || !src} onClick={() => void run()}>
            {t('Importer')}
          </Button>
        </>
      }
    >
      <Field label={t('Hyperviseur cible')}>
        <div className="row wrap" style={{ gap: 6 }}>
          {sources.map((s) => (
            <button key={s.provider} className={`chip ${src?.provider === s.provider ? 'active' : ''}`} onClick={() => setSrc(s)}>
              {s.label}
            </button>
          ))}
        </div>
      </Field>
      <Field label={t('Fichier OVA / OVF') + (src?.provider === 'vmware' ? ' / VMX' : '')} hint={src?.provider === 'vmware' ? t('Un fichier .vmx existant est simplement ajouté à la liste ; OVA/OVF nécessite VMware OVF Tool.') : undefined}>
        <div className="row">
          <input className="input" value={path} onChange={(e) => setPath(e.target.value)} />
          <Button
            iconOnly
            title={t('Parcourir')}
            icon={<FolderOpen size={15} />}
            onClick={async () => {
              const f = await api.dialog.openFiles({ filters: [{ name: t('Machines virtuelles'), extensions: ['ova', 'ovf', 'vmx'] }] })
              if (f[0]) setPath(f[0])
            }}
          />
        </div>
      </Field>
      <Field label={t('Nom (facultatif)')}>
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      {busy && (
        <div className="row dim small">
          <Spinner /> {t('Import en cours, cela peut prendre plusieurs minutes…')}
        </div>
      )}
    </Modal>
  )
}
