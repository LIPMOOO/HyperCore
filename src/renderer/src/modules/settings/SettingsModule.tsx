import { useEffect, useState, type ReactNode } from 'react'
import {
  ArrowDownToLine,
  Bell,
  Boxes,
  Check,
  FolderOpen,
  Info,
  KeyRound,
  Network,
  Palette,
  Pencil,
  Plus,
  RefreshCw,
  Server,
  ShieldCheck,
  Trash2,
  UserRound
} from 'lucide-react'
import type { AppInfo, ProviderStatus, ProxmoxHostConfig, Settings, ThemeId } from '@shared/types'
import { ACCENT_PRESETS } from '@shared/defaults'
import { api } from '../../lib/api'
import { useT } from '../../lib/i18n'
import type { ModuleProps } from '../../lib/modules'
import { cx, uid } from '../../lib/util'
import { attempt, useSession } from '../../stores/session'
import { Badge, Button, Callout, Field, IconButton, Modal, Segmented, Spinner, Toggle } from '../../components/ui'
import { UpdatePanel } from '../../components/Updates'
import './settings.css'

type SectionId = 'appearance' | 'notifications' | 'virtualization' | 'network' | 'security' | 'updates' | 'about'

export const THEMES: { id: ThemeId; label: string; colors: [string, string, string] }[] = [
  { id: 'hyper', label: 'Hyper', colors: ['#0b0d14', '#161926', '#7c5cff'] },
  { id: 'midnight', label: 'Midnight', colors: ['#05070d', '#0e1220', '#3b82f6'] },
  { id: 'aurora', label: 'Aurora', colors: ['#06110f', '#0f1f1c', '#22c3a6'] },
  { id: 'ember', label: 'Ember', colors: ['#120a08', '#1f1411', '#f97316'] },
  { id: 'graphite', label: 'Graphite', colors: ['#0f1012', '#1a1b1f', '#94a3b8'] },
  { id: 'daylight', label: 'Daylight', colors: ['#eef1f7', '#ffffff', '#7c5cff'] }
]

/** Ligne de réglage : libellé et description à gauche, contrôle à droite. */
function Row({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <div className="set-row">
      <div className="grow">
        <div className="set-label">{label}</div>
        {hint && <div className="set-hint">{hint}</div>}
      </div>
      <div className="set-control">{children}</div>
    </div>
  )
}

function Section({ title, icon, children }: { title: string; icon: ReactNode; children: ReactNode }) {
  return (
    <section className="card set-section anim-in">
      <h3>
        {icon}
        {title}
      </h3>
      {children}
    </section>
  )
}

function Appearance() {
  const t = useT()
  const { settings, updateSettings } = useSession()
  return (
    <>
      <Section title={t('Thème')} icon={<Palette size={15} />}>
        <div className="theme-grid">
          {THEMES.map((th) => (
            <button key={th.id} className={cx('theme-card', settings.theme === th.id && 'active')} onClick={() => updateSettings({ theme: th.id })}>
              <div className="theme-preview" style={{ background: th.colors[0] }}>
                <div className="tp-side" style={{ background: th.colors[1] }} />
                <div className="tp-main">
                  <div className="tp-bar" style={{ background: th.colors[1] }} />
                  <div className="tp-accent" style={{ background: th.id === 'daylight' || th.id === 'hyper' ? settings.accent : th.colors[2] }} />
                </div>
              </div>
              <div className="row">
                <span className="grow">{th.label}</span>
                {settings.theme === th.id && <Check size={14} className="accent-text" />}
              </div>
            </button>
          ))}
        </div>
        <Row label={t('Couleur d’accent')} hint={t('Utilisée pour les boutons, sélections et indicateurs.')}>
          <div className="row wrap" style={{ gap: 6 }}>
            {ACCENT_PRESETS.map((c) => (
              <button key={c} className={cx('color-swatch', c === settings.accent && 'active')} style={{ background: c }} onClick={() => updateSettings({ accent: c })} />
            ))}
            <label className="color-swatch custom" title={t('Couleur personnalisée')} style={{ background: settings.accent }}>
              <input type="color" value={settings.accent} onChange={(e) => updateSettings({ accent: e.target.value })} />
            </label>
          </div>
        </Row>
        <Row label={t('Effet verre')} hint={t('Transparence et flou des panneaux.')}>
          <Toggle value={settings.glass} onChange={(glass) => updateSettings({ glass })} />
        </Row>
        <Row label={t('Animations')} hint={t('Les animations restent discrètes ; « Réduites » ne garde que les fondus.')}>
          <Segmented
            value={settings.animations}
            onChange={(animations) => updateSettings({ animations })}
            options={[
              { value: 'full', label: t('Complètes') },
              { value: 'reduced', label: t('Réduites') },
              { value: 'off', label: t('Aucune') }
            ]}
          />
        </Row>
        <Row label={t('Taille du texte')} hint={`${Math.round(settings.fontScale * 100)} %`}>
          <input
            type="range"
            className="range"
            min={0.85}
            max={1.25}
            step={0.05}
            value={settings.fontScale}
            onChange={(e) => updateSettings({ fontScale: Number(e.target.value) })}
            style={{ width: 200, ['--p' as string]: `${((settings.fontScale - 0.85) / 0.4) * 100}%` }}
          />
        </Row>
        <Row label={t('Langue')}>
          <Segmented
            value={settings.language}
            onChange={(language) => {
              updateSettings({ language })
              localStorage.setItem('hc-lang', language)
            }}
            options={[
              { value: 'fr', label: 'Français' },
              { value: 'en', label: 'English' }
            ]}
          />
        </Row>
      </Section>
    </>
  )
}

function Notifications() {
  const t = useT()
  const { settings, updateSettings, toast } = useSession()
  return (
    <Section title={t('Notifications')} icon={<Bell size={15} />}>
      <Callout tone="info">{t('Les notifications concernent surtout la supervision réseau et restent discrètes : elles apparaissent dans le centre de notifications et brièvement en bas à droite.')}</Callout>
      <Row label={t('Notifications Windows')} hint={t('Affiche aussi les alertes dans le centre de notifications du système.')}>
        <Toggle value={settings.nativeNotifications} onChange={(nativeNotifications) => updateSettings({ nativeNotifications })} />
      </Row>
      <Row label={t('Son')} hint={t('Joue le son système avec les notifications Windows.')}>
        <Toggle value={settings.notificationSound} disabled={!settings.nativeNotifications} onChange={(notificationSound) => updateSettings({ notificationSound })} />
      </Row>
      <Row label={t('Tester')}>
        <Button size="sm" onClick={() => toast('info', t('Notification de test'), t('Les notifications fonctionnent.'))}>
          {t('Envoyer une notification')}
        </Button>
      </Row>
    </Section>
  )
}

function ProxmoxForm({ initial, onClose }: { initial: ProxmoxHostConfig; onClose: () => void }) {
  const t = useT()
  const { settings, updateSettings } = useSession()
  const [h, setH] = useState(initial)
  const [secret, setSecret] = useState('')
  const [hasSecret, setHasSecret] = useState(false)
  const isNew = !settings.hypervisors.proxmox.some((x) => x.id === initial.id)
  useEffect(() => {
    void api.vault.has([`proxmox:${initial.id}`]).then((r) => setHasSecret(Boolean(r[`proxmox:${initial.id}`])))
  }, [initial.id])
  const valid = /^https:\/\/[^\s/]+(:\d+)?\/?$/.test(h.url.trim()) && /^[\w.-]+@[\w.-]+![\w.-]+$/.test(h.tokenId.trim()) && h.name.trim() && (hasSecret || secret)
  const save = async (): Promise<void> => {
    if (secret) await api.vault.set(`proxmox:${h.id}`, secret)
    const host = { ...h, name: h.name.trim(), url: h.url.trim().replace(/\/$/, ''), tokenId: h.tokenId.trim(), fingerprint: h.fingerprint?.trim() || undefined }
    updateSettings((s) => ({
      ...s,
      hypervisors: { ...s.hypervisors, proxmox: isNew ? [...s.hypervisors.proxmox, host] : s.hypervisors.proxmox.map((x) => (x.id === host.id ? host : x)) }
    }))
    onClose()
  }
  return (
    <Modal
      title={isNew ? t('Ajouter un serveur Proxmox') : t('Modifier « {name} »', { name: initial.name })}
      icon={<Server size={18} />}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t('Annuler')}
          </Button>
          <Button variant="primary" disabled={!valid} onClick={() => void attempt(save, t('Enregistrement impossible'))}>
            {t('Enregistrer')}
          </Button>
        </>
      }
    >
      <div className="col" style={{ gap: 12 }}>
        <Field label={t('Nom')}>
          <input className="input" value={h.name} onChange={(e) => setH({ ...h, name: e.target.value })} placeholder="PVE Maison" autoFocus />
        </Field>
        <Field label={t('Adresse')} hint={t('Ex. https://pve.lan:8006')}>
          <input className="input mono" value={h.url} onChange={(e) => setH({ ...h, url: e.target.value })} placeholder="https://192.168.1.20:8006" />
        </Field>
        <Field label={t('Identifiant du jeton API')} hint={t('Format utilisateur@realm!nom — créé dans Datacenter › Permissions › API Tokens.')}>
          <input className="input mono" value={h.tokenId} onChange={(e) => setH({ ...h, tokenId: e.target.value })} placeholder="root@pam!hypercore" />
        </Field>
        <Field label={t('Secret du jeton')} hint={hasSecret ? t('Un secret est déjà enregistré dans le coffre-fort ; laissez vide pour le conserver.') : t('Stocké chiffré dans le coffre-fort du profil.')}>
          <input className="input mono" type="password" value={secret} onChange={(e) => setSecret(e.target.value)} placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" />
        </Field>
        <Row label={t('Accepter un certificat auto-signé')} hint={t('Nécessaire pour une installation Proxmox par défaut. Préférez l’épinglage d’empreinte.')}>
          <Toggle value={h.allowSelfSigned} onChange={(allowSelfSigned) => setH({ ...h, allowSelfSigned })} />
        </Row>
        <Field label={t('Empreinte SHA-256 du certificat (optionnel)')} hint={t('Si renseignée, seule cette empreinte est acceptée.')}>
          <input className="input mono" value={h.fingerprint ?? ''} onChange={(e) => setH({ ...h, fingerprint: e.target.value })} placeholder="AB:CD:…" />
        </Field>
      </div>
    </Modal>
  )
}

function Virtualization() {
  const t = useT()
  const { settings, updateSettings, confirm } = useSession()
  const [statuses, setStatuses] = useState<ProviderStatus[] | null>(null)
  const [editPve, setEditPve] = useState<ProxmoxHostConfig | null>(null)
  const hv = settings.hypervisors
  const load = (): void => {
    setStatuses(null)
    void api.hv
      .statuses()
      .then(setStatuses)
      .catch(() => setStatuses([]))
  }
  useEffect(load, [hv])
  const st = (provider: string, sourceId?: string): ProviderStatus | undefined => statuses?.find((s) => s.provider === provider && (!sourceId || s.sourceId === sourceId))
  const patch = (fn: (h: Settings['hypervisors']) => Settings['hypervisors']): void => updateSettings((s) => ({ ...s, hypervisors: fn(s.hypervisors) }))
  const pick = async (cb: (p: string) => void): Promise<void> => {
    const files = await api.dialog.openFiles({ title: t('Choisir l’exécutable'), filters: [{ name: t('Exécutables'), extensions: ['exe'] }] })
    if (files[0]) cb(files[0])
  }

  const StatusBadge = ({ s }: { s?: ProviderStatus }) =>
    statuses === null ? <Spinner /> : s?.available ? <Badge tone="success">{s.version ? t('Détecté · {v}', { v: s.version }) : t('Connecté')}</Badge> : <Badge tone="warning">{s?.error ?? t('Non détecté')}</Badge>

  return (
    <>
      <Section title={t('Hyperviseurs')} icon={<Boxes size={15} />}>
        <div className="set-block">
          <div className="row">
            <strong className="grow">VirtualBox</strong>
            {hv.virtualbox.enabled && <StatusBadge s={st('virtualbox')} />}
            <Toggle value={hv.virtualbox.enabled} onChange={(enabled) => patch((h) => ({ ...h, virtualbox: { ...h.virtualbox, enabled } }))} />
          </div>
          {hv.virtualbox.enabled && (
            <>
              <Field label={t('Chemin de VBoxManage')} hint={t('Laissez vide pour la détection automatique.')}>
                <div className="row">
                  <input className="input mono grow" value={hv.virtualbox.path ?? ''} placeholder="C:\Program Files\Oracle\VirtualBox\VBoxManage.exe" onChange={(e) => patch((h) => ({ ...h, virtualbox: { ...h.virtualbox, path: e.target.value || undefined } }))} />
                  <IconButton title={t('Parcourir')} icon={<FolderOpen size={15} />} onClick={() => void pick((path) => patch((h) => ({ ...h, virtualbox: { ...h.virtualbox, path } })))} />
                </div>
              </Field>
              <Row label={t('Démarrage des VM')}>
                <Segmented
                  value={hv.virtualbox.startMode}
                  onChange={(startMode) => patch((h) => ({ ...h, virtualbox: { ...h.virtualbox, startMode } }))}
                  options={[
                    { value: 'gui', label: t('Avec fenêtre') },
                    { value: 'headless', label: t('En arrière-plan') }
                  ]}
                />
              </Row>
            </>
          )}
        </div>

        <div className="set-block">
          <div className="row">
            <strong className="grow">VMware Workstation</strong>
            {hv.vmware.enabled && <StatusBadge s={st('vmware')} />}
            <Toggle value={hv.vmware.enabled} onChange={(enabled) => patch((h) => ({ ...h, vmware: { ...h.vmware, enabled } }))} />
          </div>
          {hv.vmware.enabled && (
            <>
              {(
                [
                  ['vmrunPath', 'vmrun.exe', 'C:\\Program Files (x86)\\VMware\\VMware Workstation\\vmrun.exe'],
                  ['vdiskmanagerPath', 'vmware-vdiskmanager.exe', 'C:\\Program Files (x86)\\VMware\\VMware Workstation\\vmware-vdiskmanager.exe'],
                  ['ovftoolPath', 'ovftool.exe', 'C:\\Program Files (x86)\\VMware\\VMware Workstation\\OVFTool\\ovftool.exe']
                ] as const
              ).map(([key, label, ph]) => (
                <Field key={key} label={t('Chemin de {exe}', { exe: label })}>
                  <div className="row">
                    <input className="input mono grow" value={hv.vmware[key] ?? ''} placeholder={ph} onChange={(e) => patch((h) => ({ ...h, vmware: { ...h.vmware, [key]: e.target.value || undefined } }))} />
                    <IconButton title={t('Parcourir')} icon={<FolderOpen size={15} />} onClick={() => void pick((path) => patch((h) => ({ ...h, vmware: { ...h.vmware, [key]: path } })))} />
                  </div>
                </Field>
              ))}
              <Row label={t('Démarrage des VM')}>
                <Segmented
                  value={hv.vmware.startMode}
                  onChange={(startMode) => patch((h) => ({ ...h, vmware: { ...h.vmware, startMode } }))}
                  options={[
                    { value: 'gui', label: t('Avec fenêtre') },
                    { value: 'nogui', label: t('En arrière-plan') }
                  ]}
                />
              </Row>
            </>
          )}
        </div>

        <div className="set-block">
          <div className="row">
            <strong className="grow">Proxmox VE</strong>
            <Button size="sm" icon={<Plus size={14} />} onClick={() => setEditPve({ id: uid(), name: '', url: 'https://', tokenId: '', allowSelfSigned: true })}>
              {t('Ajouter un serveur')}
            </Button>
          </div>
          {hv.proxmox.length === 0 && <div className="small faint">{t('Aucun serveur Proxmox. L’accès se fait par jeton API (lecture et gestion des VM et conteneurs).')}</div>}
          {hv.proxmox.map((h) => (
            <div key={h.id} className="list-item">
              <Server size={16} className="dim" />
              <div className="grow">
                <div>{h.name}</div>
                <div className="small faint mono">
                  {h.tokenId} · {h.url}
                </div>
              </div>
              <StatusBadge s={st('proxmox', h.id)} />
              <IconButton title={t('Modifier')} size="sm" icon={<Pencil size={14} />} onClick={() => setEditPve(h)} />
              <IconButton
                title={t('Supprimer')}
                size="sm"
                icon={<Trash2 size={14} />}
                onClick={async () => {
                  if (!(await confirm({ title: t('Retirer « {name} » ?', { name: h.name }), message: t('Le secret du jeton sera supprimé du coffre-fort. Les VM ne sont pas affectées.'), danger: true }))) return
                  await api.vault.deletePrefix(`proxmox:${h.id}`)
                  patch((x) => ({ ...x, proxmox: x.proxmox.filter((p) => p.id !== h.id) }))
                }}
              />
            </div>
          ))}
        </div>
        <div className="row">
          <Button size="sm" variant="ghost" icon={<RefreshCw size={14} />} onClick={load}>
            {t('Tester les connexions')}
          </Button>
        </div>
      </Section>

      <Section title={t('Mode démonstration')} icon={<Info size={15} />}>
        <Row label={t('Données de démonstration')} hint={t('Ajoute des VM et un réseau simulés (marqués DÉMO) pour découvrir l’application sans hyperviseur.')}>
          <Toggle value={settings.demoMode} onChange={(demoMode) => updateSettings({ demoMode })} />
        </Row>
      </Section>
      {editPve && <ProxmoxForm initial={editPve} onClose={() => setEditPve(null)} />}
    </>
  )
}

function NetworkSettings() {
  const t = useT()
  const { settings, updateSettings } = useSession()
  const n = settings.network
  return (
    <Section title={t('Supervision réseau')} icon={<Network size={15} />}>
      <Row label={t('Surveillance active')} hint={t('Vérifie régulièrement les équipements de la carte réseau et alerte en cas de panne.')}>
        <Toggle value={n.monitoring} onChange={(monitoring) => updateSettings((s) => ({ ...s, network: { ...s.network, monitoring } }))} />
      </Row>
      <Row label={t('Intervalle de vérification')}>
        <select className="select" value={n.monitorIntervalSec} disabled={!n.monitoring} onChange={(e) => updateSettings((s) => ({ ...s, network: { ...s.network, monitorIntervalSec: Number(e.target.value) } }))}>
          {[10, 15, 30, 60, 120, 300].map((v) => (
            <option key={v} value={v}>
              {v < 60 ? t('{n} secondes', { n: v }) : t('{n} min', { n: v / 60 })}
            </option>
          ))}
        </select>
      </Row>
    </Section>
  )
}

function Security() {
  const t = useT()
  const { profile, settings, updateSettings, setProfile, toast, logout } = useSession()
  const [name, setName] = useState(profile?.name ?? '')
  const [color, setColor] = useState(profile?.color ?? ACCENT_PRESETS[0])
  const [pw, setPw] = useState({ old: '', next: '', confirm: '' })
  const [busy, setBusy] = useState(false)
  if (!profile) return null
  const pwOk = pw.old && pw.next.length >= 6 && pw.next === pw.confirm
  return (
    <>
      <Section title={t('Profil')} icon={<UserRound size={15} />}>
        <div className="row" style={{ alignItems: 'flex-end' }}>
          <div className="avatar-lg" style={{ background: color }}>
            {name.slice(0, 1).toUpperCase() || '?'}
          </div>
          <Field label={t('Nom du profil')} className="grow">
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Button
            variant="primary"
            disabled={!name.trim() || (name === profile.name && color === profile.color)}
            onClick={() =>
              void attempt(async () => {
                setProfile(await api.auth.rename(name.trim(), color))
                toast('success', t('Profil mis à jour'))
              }, t('Modification impossible'))
            }
          >
            {t('Enregistrer')}
          </Button>
        </div>
        <div className="row wrap" style={{ gap: 6, marginTop: 10 }}>
          {ACCENT_PRESETS.map((c) => (
            <button key={c} className={cx('color-swatch', c === color && 'active')} style={{ background: c }} onClick={() => setColor(c)} />
          ))}
        </div>
      </Section>

      <Section title={t('Mot de passe de démarrage')} icon={<KeyRound size={15} />}>
        <div className="grid-3">
          <Field label={t('Mot de passe actuel')}>
            <input className="input" type="password" value={pw.old} onChange={(e) => setPw({ ...pw, old: e.target.value })} />
          </Field>
          <Field label={t('Nouveau mot de passe')} hint={t('6 caractères minimum')}>
            <input className="input" type="password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} />
          </Field>
          <Field label={t('Confirmation')} hint={pw.confirm && pw.confirm !== pw.next ? t('Les mots de passe ne correspondent pas') : undefined}>
            <input className="input" type="password" value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} />
          </Field>
        </div>
        <div className="row" style={{ marginTop: 10 }}>
          <div className="small faint grow">{t('Le coffre-fort (mots de passe des serveurs, jetons) est rechiffré avec le nouveau mot de passe.')}</div>
          <Button
            variant="primary"
            disabled={!pwOk}
            loading={busy}
            onClick={async () => {
              setBusy(true)
              const ok = await attempt(() => api.auth.changePassword(pw.old, pw.next), t('Changement impossible'))
              setBusy(false)
              if (ok !== undefined) {
                setPw({ old: '', next: '', confirm: '' })
                toast('success', t('Mot de passe modifié'))
              }
            }}
          >
            {t('Changer le mot de passe')}
          </Button>
        </div>
      </Section>

      <Section title={t('Sécurité')} icon={<ShieldCheck size={15} />}>
        <Row label={t('Confirmer les opérations importantes')} hint={t('Arrêt, redémarrage et modification des VM. Les suppressions sont toujours confirmées.')}>
          <Toggle value={settings.confirmDangerous} onChange={(confirmDangerous) => updateSettings({ confirmDangerous })} />
        </Row>
        <Row label={t('Verrouiller maintenant')} hint={t('Ferme les sessions SSH et revient à l’écran de connexion.')}>
          <Button size="sm" onClick={() => void logout()}>
            {t('Verrouiller')}
          </Button>
        </Row>
      </Section>
    </>
  )
}

function About() {
  const t = useT()
  const [info, setInfo] = useState<AppInfo | null>(null)
  useEffect(() => {
    void api.system.info().then(setInfo)
  }, [])
  return (
    <Section title={t('À propos')} icon={<Info size={15} />}>
      <div className="about-hero">
        <div className="about-logo">◆</div>
        <div>
          <div className="about-name">HYPERCORE Studio</div>
          <div className="small dim">{t('Centre de gestion informatique personnel')}</div>
        </div>
      </div>
      {info ? (
        <dl className="kv">
          <dt>{t('Version')}</dt>
          <dd className="mono">{info.version}</dd>
          <dt>Electron</dt>
          <dd className="mono">{info.electron}</dd>
          <dt>{t('Plateforme')}</dt>
          <dd className="mono">{info.platform}</dd>
          <dt>{t('Données locales')}</dt>
          <dd className="row">
            <span className="mono small grow" style={{ wordBreak: 'break-all' }}>
              {info.dataPath}
            </span>
            <IconButton title={t('Ouvrir')} size="sm" icon={<FolderOpen size={14} />} onClick={() => void api.shell.showItem(info.dataPath)} />
          </dd>
        </dl>
      ) : (
        <Spinner />
      )}
      <div className="small faint" style={{ marginTop: 12 }}>
        {t('Toutes les données restent sur cet ordinateur. Aucune télémétrie n’est envoyée.')}
      </div>
    </Section>
  )
}

export default function SettingsModule({ tab }: ModuleProps) {
  const t = useT()
  const updateTab = useSession((s) => s.updateTab)
  const section = (tab.params?.section as SectionId) || 'appearance'
  const NAV: { id: SectionId; label: string; icon: ReactNode }[] = [
    { id: 'appearance', label: t('Apparence'), icon: <Palette size={16} /> },
    { id: 'notifications', label: t('Notifications'), icon: <Bell size={16} /> },
    { id: 'virtualization', label: t('Virtualisation'), icon: <Boxes size={16} /> },
    { id: 'network', label: t('Réseau'), icon: <Network size={16} /> },
    { id: 'security', label: t('Profil & sécurité'), icon: <ShieldCheck size={16} /> },
    { id: 'updates', label: t('Mises à jour'), icon: <ArrowDownToLine size={16} /> },
    { id: 'about', label: t('À propos'), icon: <Info size={16} /> }
  ]
  const go = (id: SectionId): void => updateTab(tab.id, { params: { ...tab.params, section: id } })
  return (
    <div className="page settings-page">
      <div className="page-head">
        <div>
          <h1>{t('Paramètres')}</h1>
          <div className="sub">{t('Les réglages sont propres à votre profil, sauf les mises à jour qui concernent toute l’installation.')}</div>
        </div>
      </div>
      <div className="settings-layout">
        <nav className="settings-nav">
          {NAV.map((n) => (
            <button key={n.id} className={cx('settings-nav-item', section === n.id && 'active')} onClick={() => go(n.id)}>
              {n.icon}
              {n.label}
            </button>
          ))}
        </nav>
        <div className="settings-content" key={section}>
          {section === 'appearance' && <Appearance />}
          {section === 'notifications' && <Notifications />}
          {section === 'virtualization' && <Virtualization />}
          {section === 'network' && <NetworkSettings />}
          {section === 'security' && <Security />}
          {section === 'updates' && (
            <Section title={t('Mises à jour')} icon={<ArrowDownToLine size={15} />}>
              <UpdatePanel />
            </Section>
          )}
          {section === 'about' && <About />}
        </div>
      </div>
    </div>
  )
}
