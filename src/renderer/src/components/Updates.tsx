import { useEffect, useState } from 'react'
import { create } from 'zustand'
import { ArrowDownToLine, CheckCircle2, Download, FolderOpen, RefreshCw, RotateCcw, ShieldCheck, SkipForward } from 'lucide-react'
import type { UpdateMode, UpdatePrefs, UpdateState } from '@shared/types'
import { api } from '../lib/api'
import { useLang, useT } from '../lib/i18n'
import { formatBytes, timeAgo } from '../lib/util'
import { attempt } from '../stores/session'
import { Badge, Button, Callout, Field, IconButton, Meter, Modal, Segmented, Spinner } from './ui'

interface UpdatesStore {
  state: UpdateState | null
  prefs: UpdatePrefs | null
  dialogOpen: boolean
  load(): Promise<void>
  setPrefs(patch: Partial<UpdatePrefs>): Promise<void>
  openDialog(open: boolean): void
}

let subscribed = false

export const useUpdates = create<UpdatesStore>((set) => ({
  state: null,
  prefs: null,
  dialogOpen: false,
  async load() {
    if (!subscribed) {
      subscribed = true
      api.on.updateState((s) => set({ state: s }))
    }
    const [state, prefs] = await Promise.all([api.update.state(), api.update.prefs()])
    set({ state, prefs })
  },
  async setPrefs(patch) {
    set({ prefs: await api.update.setPrefs(patch) })
  },
  openDialog(open) {
    set({ dialogOpen: open })
  }
}))

/** Les notes de version GitHub arrivent en HTML : on n'en garde que le texte (aucun HTML n'est injecté). */
function notesText(notes?: string): string {
  if (!notes) return ''
  if (!/<[a-z][\s\S]*>/i.test(notes)) return notes.trim()
  const doc = new DOMParser().parseFromString(notes, 'text/html')
  doc.querySelectorAll('li').forEach((li) => li.prepend('• '))
  doc.querySelectorAll('p, li, h1, h2, h3, h4, br, div').forEach((el) => el.append('\n'))
  return (doc.body.textContent ?? '').replace(/\n{3,}/g, '\n\n').trim()
}

const ACTIVE: UpdateState['status'][] = ['available', 'downloading', 'ready']

/** Indicateur discret dans la barre de titre lorsqu'une mise à jour est disponible, en cours ou prête. */
export function UpdateIndicator() {
  const t = useT()
  const { state, load, openDialog } = useUpdates()
  useEffect(() => {
    void load()
  }, [load])
  if (!state || !ACTIVE.includes(state.status)) return null
  const label =
    state.status === 'ready'
      ? t('Mise à jour {v} prête — redémarrer pour installer', { v: state.version ?? '' })
      : state.status === 'downloading'
        ? t('Téléchargement de la mise à jour… {p} %', { p: state.progress ?? 0 })
        : t('Mise à jour {v} disponible', { v: state.version ?? '' })
  return (
    <IconButton
      title={label}
      size="sm"
      className="tb-update"
      icon={
        <span className={`update-ind ${state.status}`}>
          {state.status === 'downloading' ? <Spinner /> : <ArrowDownToLine size={15} />}
        </span>
      }
      onClick={() => openDialog(true)}
    />
  )
}

export function UpdateDialog() {
  const t = useT()
  const { dialogOpen, openDialog } = useUpdates()
  if (!dialogOpen) return null
  return (
    <Modal title={t('Mises à jour')} icon={<ArrowDownToLine size={18} />} onClose={() => openDialog(false)}>
      <UpdatePanel />
    </Modal>
  )
}

/** Panneau complet : état, actions et préférences. Utilisé dans la boîte de dialogue et dans les paramètres. */
export function UpdatePanel() {
  const t = useT()
  const lang = useLang()
  const { state, prefs, load, setPrefs } = useUpdates()
  const [busy, setBusy] = useState<string | null>(null)
  useEffect(() => {
    void load()
  }, [load])
  if (!state || !prefs) return <Spinner />

  const act = async (key: string, fn: () => Promise<unknown>, err: string): Promise<void> => {
    setBusy(key)
    await attempt(fn, err)
    setBusy(null)
  }
  const notes = notesText(state.releaseNotes)
  const unsupported = state.status === 'unsupported'

  const MODES: { value: UpdateMode; label: string }[] = [
    { value: 'auto', label: t('Automatique') },
    { value: 'notify', label: t('Me prévenir') },
    { value: 'manual', label: t('Manuel') }
  ]
  const modeHelp: Record<UpdateMode, string> = {
    auto: t('Les mises à jour sont téléchargées en arrière-plan puis installées à la fermeture de l’application.'),
    notify: t('HYPERCORE vérifie régulièrement et vous signale qu’une mise à jour est disponible ; vous choisissez quand l’installer.'),
    manual: t('Aucune vérification automatique : utilisez « Rechercher » quand vous le souhaitez.')
  }

  return (
    <div className="update-panel">
      <div className="update-head">
        <div>
          <div className="small faint">{t('Version installée')}</div>
          <div className="update-ver mono">{state.currentVersion}</div>
        </div>
        {state.version && ACTIVE.includes(state.status) && (
          <div>
            <div className="small faint">{t('Nouvelle version')}</div>
            <div className="update-ver mono update-new">{state.version}</div>
          </div>
        )}
        <div className="grow" />
        <StatusBadge state={state} />
      </div>

      {unsupported && (
        <Callout tone="info">{t('Les mises à jour automatiques fonctionnent uniquement dans la version installée sous Windows (installateur .exe).')}</Callout>
      )}
      {state.status === 'error' && <Callout tone="warning">{t('La vérification a échoué : {e}', { e: state.error ?? '' })}</Callout>}

      {state.status === 'downloading' && (
        <div className="col" style={{ gap: 6 }}>
          <Meter progress value={state.progress ?? 0} />
          <div className="small dim">
            {state.progress ?? 0} %{state.speed ? ` · ${formatBytes(state.speed)}/s` : ''}
          </div>
        </div>
      )}

      {notes && ACTIVE.includes(state.status) && (
        <div className="update-notes">
          <div className="small faint">{t('Nouveautés')}</div>
          <div className="update-notes-text">{notes}</div>
        </div>
      )}

      <div className="row wrap">
        <Button
          icon={<RefreshCw size={14} />}
          loading={busy === 'check' || state.status === 'checking'}
          disabled={unsupported || state.status === 'downloading'}
          onClick={() => void act('check', () => api.update.check(), t('Vérification impossible'))}
        >
          {t('Rechercher')}
        </Button>
        {state.status === 'available' && (
          <>
            <Button variant="primary" icon={<Download size={14} />} loading={busy === 'dl'} onClick={() => void act('dl', () => api.update.download(), t('Téléchargement impossible'))}>
              {t('Télécharger')}
            </Button>
            <Button variant="ghost" icon={<SkipForward size={14} />} onClick={() => void act('skip', () => api.update.skip(state.version ?? ''), t('Action impossible'))}>
              {t('Ignorer cette version')}
            </Button>
          </>
        )}
        {state.status === 'ready' && (
          <Button variant="primary" icon={<RotateCcw size={14} />} loading={busy === 'install'} onClick={() => void act('install', () => api.update.install(), t('Installation impossible'))}>
            {t('Redémarrer et installer')}
          </Button>
        )}
      </div>
      {state.lastCheckAt && <div className="small faint">{t('Dernière vérification : {when}', { when: timeAgo(state.lastCheckAt, lang) })}</div>}

      <Field label={t('Mode de mise à jour')} hint={modeHelp[prefs.mode]}>
        <Segmented value={prefs.mode} onChange={(mode) => void setPrefs({ mode })} options={MODES} />
      </Field>
      {prefs.mode !== 'manual' && (
        <Field label={t('Fréquence de vérification')}>
          <select className="select" value={prefs.intervalHours} onChange={(e) => void setPrefs({ intervalHours: Number(e.target.value) })}>
            {[1, 3, 6, 12, 24, 72, 168].map((h) => (
              <option key={h} value={h}>
                {h < 24 ? t('Toutes les {n} h', { n: h }) : h === 24 ? t('Une fois par jour') : h === 168 ? t('Une fois par semaine') : t('Tous les {n} jours', { n: h / 24 })}
              </option>
            ))}
          </select>
        </Field>
      )}

      <Callout tone="success" icon={<ShieldCheck size={17} className="lvl-success" />}>
        <div>{t('Vos données ne sont jamais touchées par une mise à jour : profils, coffre-fort, serveurs, réseau, musique et notes restent dans votre dossier utilisateur.')}</div>
        <div className="small dim" style={{ marginTop: 4 }}>
          {t('Une copie de sécurité est tout de même réalisée avant chaque installation (les 3 dernières sont conservées).')}
        </div>
        <Button size="sm" variant="ghost" icon={<FolderOpen size={13} />} style={{ marginTop: 6 }} onClick={() => void api.update.openSafetyDir()}>
          {t('Ouvrir le dossier des copies')}
        </Button>
      </Callout>
    </div>
  )
}

function StatusBadge({ state }: { state: UpdateState }) {
  const t = useT()
  switch (state.status) {
    case 'checking':
      return <Badge tone="info">{t('Vérification…')}</Badge>
    case 'available':
      return <Badge tone="accent">{t('Mise à jour disponible')}</Badge>
    case 'downloading':
      return <Badge tone="info">{t('Téléchargement…')}</Badge>
    case 'ready':
      return <Badge tone="success">{t('Prête à installer')}</Badge>
    case 'none':
      return (
        <Badge tone="success">
          <CheckCircle2 size={12} /> {t('À jour')}
        </Badge>
      )
    case 'error':
      return <Badge tone="warning">{t('Erreur')}</Badge>
    case 'unsupported':
      return <Badge>{t('Version de développement')}</Badge>
    default:
      return null
  }
}
