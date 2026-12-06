import { useEffect, useState } from 'react'
import {
  ArrowLeft,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  Circle,
  FlaskConical,
  Play,
  RotateCcw,
  Server,
  ShieldAlert,
  Terminal,
  Trash2,
  Trophy,
  XCircle
} from 'lucide-react'
import { matchExpect } from '@shared/academy'
import type { Course, LabMachine, LabSession, ServerEntry } from '@shared/types'
import { api } from '../../lib/api'
import { useLang, useT } from '../../lib/i18n'
import { cx, mbUnit, timeAgo } from '../../lib/util'
import { useAcademy } from '../../stores/academy'
import { attempt, attemptOk, useSession } from '../../stores/session'
import { Badge, Button, Callout, Empty, Meter, Spinner, Toggle } from '../../components/ui'
import { Markdown } from './Markdown'
import { useCourse, type Go } from './CourseView'

const OS_LABEL: Record<LabMachine['os'], string> = { linux: 'Linux', windows: 'Windows', 'windows-server': 'Windows Server', any: '—' }

function osMatches(m: LabMachine, s: ServerEntry): boolean {
  if (m.os === 'any') return true
  if (m.os === 'linux') return s.os === 'linux'
  return s.os === 'windows'
}

export function LabView({ id, go }: { id: string; go: Go }) {
  const t = useT()
  const { course, error } = useCourse(id)
  const session = useAcademy((s) => s.labs[id])
  const [servers, setServers] = useState<ServerEntry[] | null>(null)

  useEffect(() => {
    void api.store.get<ServerEntry[]>('servers', []).then(setServers)
  }, [])

  if (error) return <Callout tone="danger">{error}</Callout>
  if (!course || !servers) return <Spinner />
  if (!course.lab) return <Empty icon={<FlaskConical size={28} />} title={t('Ce cours n’a pas de laboratoire')} />

  return (
    <div className="ac-lab anim-in">
      <button className="ac-back" onClick={() => go({ course: id, chapter: undefined, lab: undefined })}>
        <ArrowLeft size={14} /> {course.title}
      </button>
      <div className="ac-lab-head">
        <div className="ac-lab-icon">
          <FlaskConical size={22} />
        </div>
        <div className="grow">
          <div className="small faint upper">{t('Laboratoire')}</div>
          <h1>{course.lab.title}</h1>
        </div>
      </div>
      {session ? <LabRun course={course} session={session} servers={servers} /> : <LabSetup course={course} servers={servers} go={go} />}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Préparation : associer les rôles aux serveurs                       */
/* ------------------------------------------------------------------ */

function LabSetup({ course, servers, go }: { course: Course; servers: ServerEntry[]; go: Go }) {
  const t = useT()
  const lab = course.lab!
  const saveLab = useAcademy((s) => s.saveLab)
  const openTab = useSession((s) => s.openTab)
  const toast = useSession((s) => s.toast)
  const [bindings, setBindings] = useState<Record<string, string>>(() => {
    const init: Record<string, string> = {}
    const used = new Set<string>()
    for (const m of lab.machines) {
      const s = servers.find((x) => x.ssh && osMatches(m, x) && !used.has(x.id))
      if (s) {
        init[m.role] = s.id
        used.add(s.id)
      }
    }
    return init
  })
  const [snapshot, setSnapshot] = useState(true)
  const [busy, setBusy] = useState(false)
  const sshServers = servers.filter((s) => s.ssh)
  const ready = lab.machines.every((m) => bindings[m.role])
  const withVm = lab.machines.filter((m) => servers.find((s) => s.id === bindings[m.role])?.vmKey)

  const start = async (): Promise<void> => {
    setBusy(true)
    const snapshotTaken: Record<string, string> = {}
    if (snapshot) {
      const name = `hypercore-lab-${course.id}-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}`
      for (const m of withVm) {
        const vmKey = servers.find((s) => s.id === bindings[m.role])!.vmKey!
        const ok = await attemptOk(() => api.hv.snapshot(vmKey, 'take', name), t('Instantané impossible pour « {r} »', { r: m.role }))
        if (!ok) {
          setBusy(false)
          return
        }
        snapshotTaken[m.role] = name
      }
      if (withVm.length) toast('success', t('Instantanés créés'), t('Vous pourrez revenir à l’état initial à tout moment.'))
    }
    const s: LabSession = {
      courseId: course.id,
      bindings: Object.fromEntries(
        lab.machines.map((m) => {
          const srv = servers.find((x) => x.id === bindings[m.role])
          return [m.role, { serverId: srv?.id, vmKey: srv?.vmKey }]
        })
      ),
      snapshotTaken: Object.keys(snapshotTaken).length ? snapshotTaken : undefined,
      stepIndex: 0,
      results: {},
      startedAt: Date.now()
    }
    saveLab(s, course.id)
    setBusy(false)
  }

  return (
    <div className="ac-lab-grid">
      <div className="col" style={{ gap: 14 }}>
        <div className="card">
          <h3>{t('Objectifs')}</h3>
          <ul className="ac-objectives">
            {lab.objectives.map((o) => (
              <li key={o}>
                <Check size={13} /> {o}
              </li>
            ))}
          </ul>
        </div>
        <div className="card">
          <h3>{t('Déroulé')}</h3>
          <ol className="ac-steps-preview">
            {lab.steps.map((s, i) => (
              <li key={i}>
                <span className="num">{i + 1}</span>
                {s.title}
                {s.check && (
                  <span className="faint small">
                    <CheckCircle2 size={11} /> {t('vérifié automatiquement')}
                  </span>
                )}
              </li>
            ))}
          </ol>
        </div>
      </div>

      <div className="col" style={{ gap: 14 }}>
        <div className="card">
          <h3>{t('Machines du laboratoire')}</h3>
          {!sshServers.length ? (
            <Empty
              icon={<Server size={26} />}
              title={t('Aucun serveur SSH enregistré')}
              text={t('Ajoutez votre VM de test dans Administration (accès SSH activé), puis revenez ici.')}
              action={<Button onClick={() => openTab('sysadmin', {}, t('Administration'))}>{t('Ouvrir Administration')}</Button>}
            />
          ) : (
            <div className="col" style={{ gap: 12 }}>
              {lab.machines.map((m) => {
                const srv = servers.find((s) => s.id === bindings[m.role])
                return (
                  <div key={m.role} className="ac-machine">
                    <div className="row">
                      <Server size={15} className="accent" />
                      <strong className="mono">{m.role}</strong>
                      <Badge>{OS_LABEL[m.os]}</Badge>
                      {m.minMemoryMB && <span className="faint small">≥ {m.minMemoryMB} {mbUnit()}</span>}
                    </div>
                    {m.description && <div className="small dim">{m.description}</div>}
                    <select className="select" value={bindings[m.role] ?? ''} onChange={(e) => setBindings({ ...bindings, [m.role]: e.target.value })}>
                      <option value="">{t('— Choisir un serveur —')}</option>
                      {sshServers.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} ({s.username}@{s.host}){osMatches(m, s) ? '' : ` — ${t('système différent')}`}
                        </option>
                      ))}
                    </select>
                    {srv && !osMatches(m, srv) && <div className="small lvl-warning">{t('Ce serveur n’a pas le système attendu : certaines vérifications échoueront.')}</div>}
                    {srv && (
                      <div className="small faint">
                        {srv.vmKey ? t('VM associée : instantané possible') : t('Aucune VM associée (dans Administration, liez le serveur à sa VM pour pouvoir prendre un instantané)')}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>

        <Callout tone="warning" icon={<ShieldAlert size={17} className="lvl-warning" />}>
          <div>
            <strong>{t('Le laboratoire modifie réellement les machines choisies.')}</strong>
          </div>
          <div className="small dim" style={{ marginTop: 4 }}>
            {t('Utilisez des VM de test, jamais un serveur de production. HYPERCORE ne lance que des commandes de vérification en lecture ; c’est vous qui appliquez les changements.')}
          </div>
        </Callout>

        {withVm.length > 0 && (
          <label className="ac-toggle-row">
            <Toggle value={snapshot} onChange={setSnapshot} />
            <span className="grow">
              <Camera size={14} /> {t('Prendre un instantané avant de commencer ({n} VM)', { n: withVm.length })}
            </span>
          </label>
        )}

        <div className="row">
          <Button variant="ghost" onClick={() => go({ course: course.id, chapter: undefined, lab: undefined })}>
            {t('Retour au cours')}
          </Button>
          <div className="grow" />
          <Button variant="primary" icon={<Play size={14} />} disabled={!ready} loading={busy} onClick={() => void start()}>
            {t('Démarrer le laboratoire')}
          </Button>
        </div>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Déroulé : étapes et vérifications                                   */
/* ------------------------------------------------------------------ */

function LabRun({ course, session, servers }: { course: Course; session: LabSession; servers: ServerEntry[] }) {
  const t = useT()
  const lang = useLang()
  const lab = course.lab!
  const saveLab = useAcademy((s) => s.saveLab)
  const confirm = useSession((s) => s.confirm)
  const openTab = useSession((s) => s.openTab)
  const toast = useSession((s) => s.toast)
  const [open, setOpen] = useState(session.stepIndex)
  const [checking, setChecking] = useState<number | null>(null)
  const done = lab.steps.filter((_, i) => session.results[i]?.ok).length
  const complete = done === lab.steps.length

  const update = (patch: Partial<LabSession>): void => saveLab({ ...session, ...patch }, course.id)

  const record = (i: number, ok: boolean, output: string): void => {
    const results = { ...session.results, [i]: { ok, output, at: Date.now() } }
    const next = ok ? Math.min(lab.steps.length - 1, i + 1) : i
    update({ results, stepIndex: Math.max(session.stepIndex, next) })
    if (ok && i < lab.steps.length - 1) setOpen(i + 1)
  }

  const check = async (i: number): Promise<void> => {
    const step = lab.steps[i]
    if (!step.check) return record(i, true, '')
    const serverId = session.bindings[step.check.machine]?.serverId
    if (!serverId || !servers.some((s) => s.id === serverId)) {
      toast('error', t('Machine introuvable'), t('Le serveur associé au rôle « {r} » n’existe plus.', { r: step.check.machine }))
      return
    }
    setChecking(i)
    try {
      const res = await api.ssh.exec(serverId, step.check.command)
      const output = [res.stdout.trim(), res.stderr.trim()].filter(Boolean).join('\n')
      record(i, matchExpect(step.check.expect, res.stdout), output || t('(aucune sortie)'))
    } catch (e) {
      record(i, false, (e as Error).message)
    }
    setChecking(null)
  }

  const restore = async (): Promise<void> => {
    if (!session.snapshotTaken) return
    const ok = await confirm(
      {
        title: t('Restaurer l’état initial ?'),
        message: t('Les VM du laboratoire reviennent à l’instantané pris au démarrage. Les modifications faites depuis sont perdues.'),
        confirmLabel: t('Restaurer'),
        danger: true
      },
      true
    )
    if (!ok) return
    for (const [role, name] of Object.entries(session.snapshotTaken)) {
      const vmKey = session.bindings[role]?.vmKey
      if (vmKey) await attempt(() => api.hv.snapshot(vmKey, 'restore', name), t('Restauration impossible pour « {r} »', { r: role }))
    }
    update({ results: {}, stepIndex: 0 })
    setOpen(0)
    toast('success', t('Laboratoire réinitialisé'))
  }

  const abandon = async (): Promise<void> => {
    const ok = await confirm(
      {
        title: complete ? t('Clore ce laboratoire ?') : t('Abandonner ce laboratoire ?'),
        message: session.snapshotTaken
          ? t('La progression est effacée. Les instantanés restent sur les VM : supprimez-les depuis Virtualisation si vous n’en avez plus besoin.')
          : t('La progression est effacée.'),
        confirmLabel: complete ? t('Clore') : t('Abandonner'),
        danger: !complete
      },
      true
    )
    if (ok) saveLab(null, course.id)
  }

  return (
    <div className="ac-lab-grid run">
      <div className="col" style={{ gap: 10 }}>
        {complete && (
          <div className="ac-lab-complete">
            <Trophy size={26} />
            <div className="grow">
              <strong>{t('Laboratoire réussi !')}</strong>
              <div className="small dim">{t('Toutes les étapes ont été validées.')}</div>
            </div>
          </div>
        )}
        {lab.steps.map((step, i) => {
          const r = session.results[i]
          const isOpen = open === i
          return (
            <div key={i} className={cx('ac-step', isOpen && 'open', r?.ok && 'ok', r && !r.ok && 'fail')}>
              <button className="ac-step-head" onClick={() => setOpen(isOpen ? -1 : i)}>
                <span className="ac-step-state">{r?.ok ? <CheckCircle2 size={18} /> : r ? <XCircle size={18} /> : <Circle size={18} />}</span>
                <span className="faint">{t('Étape {n}', { n: i + 1 })}</span>
                <span className="grow ac-step-title">{step.title}</span>
                <ChevronDown size={16} className="chev" />
              </button>
              {isOpen && (
                <div className="ac-step-body">
                  <Markdown source={step.instructions} compact />
                  <div className="ac-step-actions">
                    {step.check ? (
                      <>
                        <span className="small faint mono">
                          <Terminal size={12} /> {step.check.machine}
                        </span>
                        <div className="grow" />
                        <Button variant={r?.ok ? 'ghost' : 'primary'} icon={<CheckCircle2 size={14} />} loading={checking === i} onClick={() => void check(i)}>
                          {r?.ok ? t('Vérifier à nouveau') : t('Vérifier')}
                        </Button>
                      </>
                    ) : (
                      <>
                        <div className="grow" />
                        <Button variant={r?.ok ? 'ghost' : 'primary'} icon={<Check size={14} />} onClick={() => record(i, true, '')}>
                          {r?.ok ? t('Fait') : t('J’ai terminé cette étape')}
                        </Button>
                      </>
                    )}
                  </div>
                  {r && step.check && (
                    <div className={cx('ac-check-result', r.ok ? 'ok' : 'fail')}>
                      <div className="row small">
                        {r.ok ? <CheckCircle2 size={14} /> : <XCircle size={14} />}
                        <strong>{r.ok ? t('Vérification réussie') : t('Pas encore : le résultat attendu n’a pas été trouvé')}</strong>
                        <span className="grow" />
                        <span className="faint">{timeAgo(r.at, lang)}</span>
                      </div>
                      {r.output && <pre className="mono">{r.output.slice(0, 4000)}</pre>}
                    </div>
                  )}
                </div>
              )}
            </div>
          )
        })}
      </div>

      <div className="col ac-lab-side" style={{ gap: 14 }}>
        <div className="card">
          <h3>{t('Progression')}</h3>
          <div className="row" style={{ alignItems: 'baseline' }}>
            <span className="ac-big">{done}</span>
            <span className="faint">/ {lab.steps.length} {t('étapes')}</span>
          </div>
          <Meter progress value={done} max={lab.steps.length} />
          <div className="small faint" style={{ marginTop: 8 }}>
            {t('Commencé {when}', { when: timeAgo(session.startedAt, lang) })}
          </div>
        </div>
        <div className="card">
          <h3>{t('Machines')}</h3>
          <div className="col" style={{ gap: 8 }}>
            {lab.machines.map((m) => {
              const b = session.bindings[m.role]
              const srv = servers.find((s) => s.id === b?.serverId)
              return (
                <div key={m.role} className="ac-machine-mini">
                  <Server size={13} />
                  <span className="mono">{m.role}</span>
                  <span className="grow small dim">{srv ? srv.name : t('serveur supprimé')}</span>
                  {srv && (
                    <Button size="sm" variant="ghost" icon={<Terminal size={12} />} onClick={() => openTab('sysadmin', { server: srv.id }, srv.name)}>
                      SSH
                    </Button>
                  )}
                  {session.snapshotTaken?.[m.role] && (
                    <span title={session.snapshotTaken[m.role]}>
                      <Camera size={13} className="faint" />
                    </span>
                  )}
                </div>
              )
            })}
          </div>
        </div>
        <div className="col" style={{ gap: 8 }}>
          {session.snapshotTaken && (
            <Button icon={<RotateCcw size={14} />} onClick={() => void restore()}>
              {t('Revenir à l’état initial')}
            </Button>
          )}
          <Button variant="ghost" icon={<Trash2 size={14} />} onClick={() => void abandon()}>
            {complete ? t('Clore le laboratoire') : t('Abandonner')}
          </Button>
        </div>
      </div>
    </div>
  )
}
