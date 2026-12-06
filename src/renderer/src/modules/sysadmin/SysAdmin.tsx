import { useCallback, useEffect, useMemo, useState } from 'react'
import { Activity, FolderOpen, KeyRound, Monitor, Pencil, Plus, RefreshCw, Server, Terminal as TermIcon, Trash2, X } from 'lucide-react'
import type { ServerEntry, ServerStatus } from '@shared/types'
import type { ModuleProps } from '../../lib/modules'
import { api } from '../../lib/api'
import { useT } from '../../lib/i18n'
import { cx, timeAgo, uid } from '../../lib/util'
import { attempt, attemptOk, useSession } from '../../stores/session'
import { useVms } from '../../stores/vms'
import { Badge, Button, Callout, Empty, Field, IconButton, Modal, SearchInput, Spinner, Toggle } from '../../components/ui'
import { TerminalView } from './TerminalView'
import './sysadmin.css'

const blank = (): ServerEntry => ({
  id: uid(),
  name: '',
  host: '',
  os: 'linux',
  ssh: true,
  rdp: false,
  sshPort: 22,
  rdpPort: 3389,
  username: '',
  authMethod: 'password'
})

function ServerForm({ initial, onClose, onSave }: { initial: ServerEntry; onClose: () => void; onSave: (s: ServerEntry, password?: string, passphrase?: string) => Promise<void> }) {
  const t = useT()
  const vms = useVms((s) => s.vms)
  const [s, setS] = useState(initial)
  const [password, setPassword] = useState('')
  const [passphrase, setPassphrase] = useState('')
  const [hasSecret, setHasSecret] = useState(false)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    void api.vault.has([`server:${initial.id}:password`]).then((r) => setHasSecret(Boolean(r[`server:${initial.id}:password`])))
  }, [initial.id])
  const set = <K extends keyof ServerEntry>(k: K, v: ServerEntry[K]): void => setS((x) => ({ ...x, [k]: v }))
  const valid = s.name.trim() && s.host.trim() && s.username.trim() && (s.ssh || s.rdp)
  return (
    <Modal
      title={initial.name ? t('Modifier le serveur') : t('Ajouter un serveur')}
      onClose={onClose}
      wide
      icon={<Server size={18} />}
      footer={
        <>
          <Button onClick={onClose}>{t('Annuler')}</Button>
          <Button
            variant="primary"
            loading={busy}
            disabled={!valid}
            onClick={async () => {
              setBusy(true)
              await onSave(s, password || undefined, passphrase || undefined)
              setBusy(false)
            }}
          >
            {t('Enregistrer')}
          </Button>
        </>
      }
    >
      <div className="grid" style={{ gridTemplateColumns: '1fr 1fr' }}>
        <Field label={t('Nom')}>
          <input className="input" autoFocus value={s.name} onChange={(e) => set('name', e.target.value)} placeholder="SRV-WEB-01" />
        </Field>
        <Field label={t('Adresse (IP ou nom d’hôte)')}>
          <input className="input mono" value={s.host} onChange={(e) => set('host', e.target.value.trim())} placeholder="192.168.1.20" />
        </Field>
        <Field label={t('Système')}>
          <select
            className="select"
            value={s.os}
            onChange={(e) => {
              const os = e.target.value as ServerEntry['os']
              setS((x) => ({ ...x, os, rdp: os === 'windows' ? true : x.rdp }))
            }}
          >
            <option value="linux">Linux</option>
            <option value="windows">Windows</option>
            <option value="other">{t('Autre')}</option>
          </select>
        </Field>
        <Field label={t('Groupe')}>
          <input className="input" value={s.group ?? ''} onChange={(e) => set('group', e.target.value || undefined)} placeholder={t('Production, Lab…')} />
        </Field>
      </div>
      <div className="grid" style={{ gridTemplateColumns: '1fr 1fr' }}>
        <div className="card tight col">
          <div className="row">
            <TermIcon size={16} />
            <b className="grow">SSH</b>
            <Toggle value={s.ssh} onChange={(v) => set('ssh', v)} />
          </div>
          <Field label={t('Port')}>
            <input className="input" type="number" disabled={!s.ssh} value={s.sshPort} onChange={(e) => set('sshPort', Number(e.target.value))} />
          </Field>
        </div>
        <div className="card tight col">
          <div className="row">
            <Monitor size={16} />
            <b className="grow">{t('Bureau à distance (RDP)')}</b>
            <Toggle value={s.rdp} onChange={(v) => set('rdp', v)} />
          </div>
          <Field label={t('Port')}>
            <input className="input" type="number" disabled={!s.rdp} value={s.rdpPort} onChange={(e) => set('rdpPort', Number(e.target.value))} />
          </Field>
        </div>
      </div>
      <div className="grid" style={{ gridTemplateColumns: '1fr 1fr' }}>
        <Field label={t('Utilisateur')}>
          <input className="input" value={s.username} onChange={(e) => set('username', e.target.value)} placeholder={s.os === 'windows' ? t('Administrateur') : 'root'} />
        </Field>
        <Field label={t('Authentification')}>
          <select className="select" value={s.authMethod} onChange={(e) => set('authMethod', e.target.value as ServerEntry['authMethod'])}>
            <option value="password">{t('Mot de passe')}</option>
            <option value="key">{t('Clé privée')}</option>
          </select>
        </Field>
      </div>
      {s.authMethod === 'key' && (
        <div className="grid" style={{ gridTemplateColumns: '1fr 1fr' }}>
          <Field label={t('Fichier de clé privée')}>
            <div className="row">
              <input className="input mono" value={s.keyPath ?? ''} onChange={(e) => set('keyPath', e.target.value)} />
              <Button
                iconOnly
                title={t('Parcourir')}
                icon={<FolderOpen size={15} />}
                onClick={async () => {
                  const f = await api.dialog.openFiles({ title: t('Clé privée SSH') })
                  if (f[0]) set('keyPath', f[0])
                }}
              />
            </div>
          </Field>
          <Field label={t('Phrase secrète (facultatif)')}>
            <input className="input" type="password" value={passphrase} onChange={(e) => setPassphrase(e.target.value)} />
          </Field>
        </div>
      )}
      <Field
        label={t('Mot de passe')}
        hint={hasSecret ? t('Un mot de passe est déjà enregistré. Laissez vide pour le conserver.') : t('Stocké chiffré dans le coffre-fort du profil. Utilisé aussi pour RDP.')}
      >
        <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder={hasSecret ? '••••••••' : ''} />
      </Field>
      <Field label={t('Machine virtuelle associée (facultatif)')} hint={t('Permet d’utiliser ce serveur dans les laboratoires d’HYPERCORE Academy.')}>
        <select className="select" value={s.vmKey ?? ''} onChange={(e) => set('vmKey', e.target.value || undefined)}>
          <option value="">{t('Aucune')}</option>
          {vms.map((v) => (
            <option key={v.key} value={v.key}>
              {v.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label={t('Notes')}>
        <textarea className="textarea" rows={2} value={s.notes ?? ''} onChange={(e) => set('notes', e.target.value || undefined)} />
      </Field>
    </Modal>
  )
}

interface Session {
  id: string
  serverId: string
}

export default function SysAdmin({ tab, active }: ModuleProps) {
  const t = useT()
  const { confirm, toast, settings, updateTab } = useSession()
  const [servers, setServers] = useState<ServerEntry[]>([])
  const [status, setStatus] = useState<Record<string, ServerStatus>>({})
  const [checking, setChecking] = useState(false)
  const [editing, setEditing] = useState<ServerEntry | null>(null)
  const [selected, setSelected] = useState<string | null>(tab.params?.server ?? null)
  const [sessions, setSessions] = useState<Session[]>([])
  const [activeSession, setActiveSession] = useState<string | null>(null)
  const [query, setQuery] = useState('')

  const load = useCallback(async () => {
    const list = await api.store.get<ServerEntry[]>('servers', [])
    setServers(list)
    return list
  }, [])

  const check = useCallback(async (withInfo = false) => {
    setChecking(true)
    const st = await api.servers.check(withInfo).catch(() => [])
    setStatus((cur) => ({ ...cur, ...Object.fromEntries(st.map((s) => [s.id, s])) }))
    setChecking(false)
  }, [])

  useEffect(() => {
    void load().then(() => check())
    const id = setInterval(() => void check(), 60_000)
    return () => clearInterval(id)
  }, [load, check])

  useEffect(() => {
    if (!tab.params?.server) return
    setSelected(tab.params.server)
    void load().then((list) => {
      const s = list.find((x) => x.id === tab.params?.server)
      if (s && tab.params?.edit === '1') setEditing(s)
    })
  }, [tab.params?.server, tab.params?.edit, load])

  const save = async (s: ServerEntry, password?: string, passphrase?: string): Promise<void> => {
    const list = servers.some((x) => x.id === s.id) ? servers.map((x) => (x.id === s.id ? s : x)) : [...servers, s]
    await api.store.set('servers', list)
    if (password !== undefined || passphrase !== undefined) await api.servers.setCredentials(s.id, password, passphrase)
    setServers(list)
    setEditing(null)
    setSelected(s.id)
    toast('success', t('Serveur enregistré'), s.name)
    const st = await api.servers.checkOne(s.id, true).catch(() => null)
    if (st) setStatus((c) => ({ ...c, [s.id]: st }))
  }

  const remove = async (s: ServerEntry): Promise<void> => {
    if (!(await confirm({ title: t('Supprimer « {name} » ?', { name: s.name }), message: t('Le serveur et ses identifiants enregistrés seront supprimés.'), danger: true }, true))) return
    const list = servers.filter((x) => x.id !== s.id)
    await api.store.set('servers', list)
    await api.vault.deletePrefix(`server:${s.id}:`)
    setServers(list)
    setSessions((ss) => ss.filter((x) => x.serverId !== s.id))
    if (selected === s.id) setSelected(null)
  }

  const openSsh = (s: ServerEntry): void => {
    const sess = { id: uid(), serverId: s.id }
    setSessions((ss) => [...ss, sess])
    setActiveSession(sess.id)
    setSelected(s.id)
  }

  const openRdp = async (s: ServerEntry): Promise<void> => {
    const ok = await attemptOk(() => api.servers.rdp(s.id, { fullscreen: false, width: 1600, height: 900 }), t('Bureau à distance'))
    if (ok) toast('info', t('Bureau à distance'), t('Connexion à {host} dans le client RDP Windows', { host: s.host }))
  }

  const groups = useMemo(() => {
    const g = new Map<string, ServerEntry[]>()
    for (const s of servers.filter((x) => !query || `${x.name} ${x.host}`.toLowerCase().includes(query.toLowerCase()))) {
      const k = s.group || t('Serveurs')
      g.set(k, [...(g.get(k) ?? []), s])
    }
    return [...g.entries()]
  }, [servers, query, t])

  const sel = servers.find((s) => s.id === selected)
  const st = sel ? status[sel.id] : undefined
  const visibleSession = sessions.find((x) => x.id === activeSession)

  return (
    <div className="page flush">
      <div className="split sa">
        <div className="side col" style={{ gap: 10 }}>
          <div className="row">
            <h2 style={{ margin: 0, fontSize: 17 }} className="grow">
              {t('Serveurs')}
            </h2>
            <IconButton title={t('Vérifier l’état')} size="sm" icon={checking ? <Spinner /> : <RefreshCw size={15} />} onClick={() => void check(true)} />
            <IconButton title={t('Ajouter un serveur')} size="sm" icon={<Plus size={16} />} onClick={() => setEditing(blank())} />
          </div>
          <SearchInput value={query} onChange={setQuery} placeholder={t('Filtrer…')} />
          {groups.map(([g, list]) => (
            <div key={g}>
              <div className="faint small" style={{ textTransform: 'uppercase', letterSpacing: '.08em', margin: '8px 4px 4px' }}>
                {g}
              </div>
              {list.map((s) => {
                const sst = status[s.id]
                return (
                  <div
                    key={s.id}
                    className={cx('list-item', selected === s.id && 'active')}
                    onClick={() => {
                      setSelected(s.id)
                      updateTab(tab.id, { params: { server: s.id } })
                    }}
                    onDoubleClick={() => (s.ssh ? openSsh(s) : void openRdp(s))}
                  >
                    <span className={cx('dot', sst ? (sst.reachable ? 'up' : 'down') : 'unknown')} />
                    <div className="grow" style={{ minWidth: 0 }}>
                      <div className="ellipsis" style={{ fontWeight: 500 }}>
                        {s.name}
                      </div>
                      <div className="faint small mono ellipsis">{s.host}</div>
                    </div>
                    {sessions.some((x) => x.serverId === s.id) && <Badge tone="accent">SSH</Badge>}
                  </div>
                )
              })}
            </div>
          ))}
          {!servers.length && <div className="faint small" style={{ padding: 8 }}>{t('Aucun serveur. Ajoutez-en un pour centraliser vos connexions SSH et RDP.')}</div>}
        </div>

        <div className="main-pane sa-main">
          {sessions.length > 0 && (
            <div className="sess-tabs">
              {sessions.map((x) => {
                const s = servers.find((y) => y.id === x.serverId)
                return (
                  <div key={x.id} className={cx('sess-tab', x.id === activeSession && 'active')} onClick={() => (setActiveSession(x.id), setSelected(x.serverId))}>
                    <TermIcon size={13} /> {s?.name ?? '?'}
                    <button
                      className="x"
                      onClick={(e) => {
                        e.stopPropagation()
                        const rest = sessions.filter((y) => y.id !== x.id)
                        setSessions(rest)
                        if (activeSession === x.id) setActiveSession(rest.at(-1)?.id ?? null)
                      }}
                    >
                      <X size={12} />
                    </button>
                  </div>
                )
              })}
              <div className="sess-tab" onClick={() => setActiveSession(null)} style={{ opacity: activeSession ? 0.7 : 1 }}>
                <Activity size={13} /> {t('Détails')}
              </div>
            </div>
          )}

          {sessions.map((x) => {
            const s = servers.find((y) => y.id === x.serverId)
            return s ? (
              <div key={x.id} style={{ display: x.id === activeSession ? 'flex' : 'none', flex: 1, minHeight: 0 }}>
                <TerminalView server={s} active={active && x.id === activeSession} />
              </div>
            ) : null
          })}

          {!visibleSession && (
            <div className="sa-detail">
              {!sel ? (
                <Empty
                  icon={<Server size={26} />}
                  title={t('Administration centralisée')}
                  text={t('Enregistrez vos serveurs Linux et Windows, consultez leur état et ouvrez des sessions SSH ou Bureau à distance sans quitter HYPERCORE Studio.')}
                  action={
                    <Button variant="primary" icon={<Plus size={15} />} onClick={() => setEditing(blank())}>
                      {t('Ajouter un serveur')}
                    </Button>
                  }
                />
              ) : (
                <div className="col anim-in" style={{ gap: 14 }}>
                  <div className="card vm-hero">
                    <div className="row wrap">
                      <div className={`os-badge os-${sel.os}`}>{sel.os === 'windows' ? '⊞' : sel.os === 'linux' ? '🐧' : '◆'}</div>
                      <div className="grow">
                        <h2 style={{ margin: 0, fontSize: 20 }}>{sel.name}</h2>
                        <div className="row small dim" style={{ gap: 10, marginTop: 4 }}>
                          <span className="row" style={{ gap: 6 }}>
                            <span className={cx('dot', st ? (st.reachable ? 'up' : 'down') : 'unknown')} />
                            {st ? (st.reachable ? t('Joignable') : t('Injoignable')) : t('État inconnu')}
                          </span>
                          {st?.latencyMs !== undefined && <span>{st.latencyMs} ms</span>}
                          <span className="mono">
                            {sel.username}@{sel.host}
                          </span>
                          {st && <span className="faint">{timeAgo(st.checkedAt, settings.language)}</span>}
                        </div>
                      </div>
                      <div className="btn-group">
                        {sel.ssh && (
                          <Button variant="primary" icon={<TermIcon size={15} />} onClick={() => openSsh(sel)}>
                            {t('Terminal SSH')}
                          </Button>
                        )}
                        {sel.rdp && (
                          <Button icon={<Monitor size={15} />} onClick={() => void openRdp(sel)}>
                            {t('Bureau à distance')}
                          </Button>
                        )}
                        <IconButton title={t('Modifier')} icon={<Pencil size={15} />} onClick={() => setEditing(sel)} />
                        <IconButton title={t('Supprimer')} icon={<Trash2 size={15} />} onClick={() => void remove(sel)} />
                      </div>
                    </div>
                  </div>
                  <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))' }}>
                    <div className="card">
                      <h3>
                        {t('Système')}
                        <span className="right">
                          <Button size="sm" variant="ghost" icon={<RefreshCw size={13} />} onClick={async () => {
                            const r = await attempt(() => api.servers.checkOne(sel.id, true), t('Vérification'))
                            if (r) setStatus((c) => ({ ...c, [sel.id]: r }))
                          }}>
                            {t('Actualiser')}
                          </Button>
                        </span>
                      </h3>
                      {st?.info ? (
                        <dl className="kv selectable">
                          <dt>{t('OS')}</dt>
                          <dd>{st.info.os ?? '—'}</dd>
                          <dt>{t('Démarré depuis')}</dt>
                          <dd>{st.info.uptime ?? '—'}</dd>
                          <dt>{sel.os === 'windows' ? t('Charge CPU (%)') : t('Charge')}</dt>
                          <dd>{st.info.load ?? '—'}</dd>
                          <dt>{t('Mémoire')}</dt>
                          <dd>{st.info.memory ?? '—'}</dd>
                          <dt>{t('Disque système')}</dt>
                          <dd>{st.info.disk ?? '—'}</dd>
                        </dl>
                      ) : (
                        <div className="faint small">{sel.ssh ? t('Informations collectées via SSH lors de la vérification (actualiser).') : t('Activez SSH pour collecter les informations système.')}</div>
                      )}
                    </div>
                    <div className="card">
                      <h3>{t('Services')}</h3>
                      <div className="col" style={{ gap: 8 }}>
                        {sel.ssh && (
                          <div className="row">
                            <span className={cx('dot', st?.ports[sel.sshPort] ? 'up' : st ? 'down' : 'unknown')} /> SSH <span className="faint mono small">:{sel.sshPort}</span>
                          </div>
                        )}
                        {sel.rdp && (
                          <div className="row">
                            <span className={cx('dot', st?.ports[sel.rdpPort] ? 'up' : st ? 'down' : 'unknown')} /> RDP <span className="faint mono small">:{sel.rdpPort}</span>
                          </div>
                        )}
                        <div className="row small dim">
                          <KeyRound size={14} /> {sel.authMethod === 'key' ? t('Clé privée') : t('Mot de passe')} · {t('coffre-fort chiffré')}
                        </div>
                      </div>
                    </div>
                    {sel.notes && (
                      <div className="card">
                        <h3>{t('Notes')}</h3>
                        <div className="dim selectable" style={{ whiteSpace: 'pre-wrap' }}>
                          {sel.notes}
                        </div>
                      </div>
                    )}
                  </div>
                  {sel.rdp && window.hc.platform !== 'win32' && (
                    <Callout tone="info">{t('Le Bureau à distance utilise le client Windows (mstsc). Sur un autre système, xfreerdp est utilisé s’il est installé.')}</Callout>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
      {editing && <ServerForm initial={editing} onClose={() => setEditing(null)} onSave={save} />}
    </div>
  )
}
