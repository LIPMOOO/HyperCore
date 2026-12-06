import { useEffect, useMemo, useState, type ReactNode } from 'react'
import {
  ArrowRight,
  BookOpen,
  Brain,
  CheckCircle2,
  Clock3,
  Compass,
  ExternalLink,
  FileText,
  FlaskConical,
  FolderInput,
  GraduationCap,
  Home,
  Layers,
  Library,
  NotebookPen,
  PlayCircle
} from 'lucide-react'
import { isDue } from '@shared/academy'
import type { CourseLevel, CourseMeta } from '@shared/types'
import { api } from '../../lib/api'
import { useLang, useT } from '../../lib/i18n'
import type { ModuleProps } from '../../lib/modules'
import { cx } from '../../lib/util'
import { percent, useAcademy } from '../../stores/academy'
import { attempt, useSession } from '../../stores/session'
import { Badge, Button, Empty, Meter, SearchInput, Segmented, Spinner } from '../../components/ui'
import { CourseView, type Go } from './CourseView'
import { LabView } from './LabView'
import { PdfLibrary } from './PdfLibrary'
import { NotesView } from './NotesView'
import { Flashcards } from './Flashcards'
import { LEVELS, LevelPill, domainIcon, formatMinutes, useLevelLabel } from './common'
import './academy.css'

type View = 'home' | 'catalog' | 'labs' | 'pdfs' | 'notes' | 'cards' | 'resources'

export default function Academy({ tab }: ModuleProps) {
  const t = useT()
  const updateTab = useSession((s) => s.updateTab)
  const { loaded, error, load, cards, notes } = useAcademy()
  const lang = useLang()
  const params = tab.params ?? {}
  const view = (params.view as View) || 'home'

  // Recharge le catalogue quand la langue change (cours traduits).
  useEffect(() => {
    void load()
  }, [load, lang])

  const go: Go = (patch) => {
    const next: Record<string, string> = {}
    for (const [k, v] of Object.entries({ ...params, ...patch })) if (v !== undefined && v !== '') next[k] = v
    updateTab(tab.id, { params: next })
  }
  const nav = (v: View): void => go({ view: v, course: undefined, chapter: undefined, lab: undefined, pdf: undefined, domain: undefined })

  const due = cards.filter((c) => isDue(c)).length
  const items: { id: View; label: string; icon: ReactNode; count?: number }[] = [
    { id: 'home', label: t('Accueil'), icon: <Home size={16} /> },
    { id: 'catalog', label: t('Catalogue'), icon: <Compass size={16} /> },
    { id: 'labs', label: t('Laboratoires'), icon: <FlaskConical size={16} /> },
    { id: 'cards', label: t('Révisions'), icon: <Brain size={16} />, count: due || undefined },
    { id: 'notes', label: t('Notes'), icon: <NotebookPen size={16} />, count: notes.length || undefined },
    { id: 'pdfs', label: t('Bibliothèque PDF'), icon: <FileText size={16} /> },
    { id: 'resources', label: t('Ressources'), icon: <Library size={16} /> }
  ]

  let body: ReactNode
  if (!loaded) body = <Spinner />
  else if (error) body = <Empty icon={<GraduationCap size={30} />} title={t('Academy indisponible')} text={error} />
  else if (params.course && params.lab) body = <LabView id={params.course} go={go} />
  else if (params.course) body = <CourseView id={params.course} chapter={params.chapter} go={go} />
  else if (view === 'catalog') body = <Catalog go={go} domain={params.domain} />
  else if (view === 'labs') body = <LabsList go={go} />
  else if (view === 'pdfs') body = <PdfLibrary open={params.pdf} onOpen={(pdf) => go({ pdf })} />
  else if (view === 'notes') body = <NotesView go={go} />
  else if (view === 'cards') body = <Flashcards />
  else if (view === 'resources') body = <Resources />
  else body = <AcademyHome go={go} nav={nav} />

  const flush = !!params.course && !params.lab
  const pdfOpen = view === 'pdfs' && !!params.pdf && !params.course
  return (
    <div className="page flush ac-page">
      <nav className="ac-nav">
        <div className="ac-brand">
          <GraduationCap size={18} />
          <span>Academy</span>
        </div>
        {items.map((it) => (
          <button key={it.id} className={cx('ac-nav-item', view === it.id && !params.course && 'active')} onClick={() => nav(it.id)}>
            {it.icon}
            <span className="grow">{it.label}</span>
            {it.count !== undefined && <span className="ac-count">{it.count}</span>}
          </button>
        ))}
      </nav>
      <main className={cx('ac-main', (flush || pdfOpen || view === 'notes') && !params.lab && 'flush')}>{body}</main>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Accueil                                                             */
/* ------------------------------------------------------------------ */

function AcademyHome({ go, nav }: { go: Go; nav: (v: View) => void }) {
  const t = useT()
  const { catalog, domains, progress, cards, labs } = useAcademy()
  const started = catalog
    .filter((c) => progress[c.id] && (progress[c.id].done.length || progress[c.id].last))
    .sort((a, b) => (progress[b.id]?.updatedAt ?? 0) - (progress[a.id]?.updatedAt ?? 0))
  const inProgress = started.filter((c) => percent(c, progress[c.id]) < 100)
  const completed = catalog.filter((c) => percent(c, progress[c.id]) === 100).length
  const chaptersRead = Object.values(progress).reduce((n, p) => n + p.done.length, 0)
  const due = cards.filter((c) => isDue(c)).length
  const labsRunning = Object.keys(labs).length

  return (
    <div className="anim-in">
      <div className="ac-welcome">
        <div className="grow">
          <div className="small upper accent">HYPERCORE Academy</div>
          <h1>{inProgress.length ? t('Content de vous revoir') : t('Apprenez par la pratique')}</h1>
          <p className="dim">
            {t('{d} domaines, {c} cours du niveau débutant à avancé, et des laboratoires vérifiés automatiquement sur vos propres machines virtuelles.', {
              d: domains.length,
              c: catalog.length
            })}
          </p>
        </div>
        <div className="ac-stats">
          <Stat icon={<CheckCircle2 size={16} />} value={`${completed}/${catalog.length}`} label={t('cours terminés')} />
          <Stat icon={<BookOpen size={16} />} value={chaptersRead} label={t('chapitres lus')} />
          <Stat icon={<Brain size={16} />} value={due} label={t('fiches à réviser')} onClick={due ? () => nav('cards') : undefined} />
          <Stat icon={<FlaskConical size={16} />} value={labsRunning} label={t('labs en cours')} onClick={labsRunning ? () => nav('labs') : undefined} />
        </div>
      </div>

      {inProgress.length > 0 && (
        <section className="ac-section">
          <h2 className="section-title">{t('Reprendre')}</h2>
          <div className="ac-resume">
            {inProgress.slice(0, 3).map((c) => {
              const p = progress[c.id]
              const next = c.chapters.find((ch) => ch.id === p?.last) ?? c.chapters.find((ch) => !p?.done.includes(ch.id))
              return (
                <button key={c.id} className="ac-resume-card" onClick={() => go({ course: c.id, chapter: next?.id })}>
                  <div className="row" style={{ gap: 8 }}>
                    <PlayCircle size={18} className="accent" />
                    <strong className="grow ellipsis">{c.title}</strong>
                  </div>
                  <div className="small dim ellipsis">{next ? next.title : t('Présentation')}</div>
                  <Meter progress value={percent(c, p)} />
                </button>
              )
            })}
          </div>
        </section>
      )}

      <section className="ac-section">
        <h2 className="section-title">{t('Domaines')}</h2>
        <div className="ac-domains">
          {domains.map((d) => {
            const Icon = domainIcon(d.icon)
            const courses = LEVELS.map((l) => catalog.find((c) => c.domain === d.id && c.level === l)).filter(Boolean) as CourseMeta[]
            const all = catalog.filter((c) => c.domain === d.id)
            const pct = all.length ? Math.round(all.reduce((n, c) => n + percent(c, progress[c.id]), 0) / all.length) : 0
            return (
              <div key={d.id} className="ac-domain">
                <div className="ac-domain-head" onClick={() => go({ view: 'catalog', domain: d.id })}>
                  <div className="ac-domain-icon">
                    <Icon size={20} />
                  </div>
                  <div className="grow">
                    <div className="ac-domain-title">{d.title}</div>
                    <div className="small faint">{t('{n} cours · {p} %', { n: all.length, p: pct })}</div>
                  </div>
                </div>
                <p className="small dim">{d.description}</p>
                <div className="ac-path">
                  {courses.map((c) => {
                    const cp = percent(c, progress[c.id])
                    return (
                      <button key={c.id} className={cx('ac-path-step', cp === 100 && 'done', cp > 0 && cp < 100 && 'started')} onClick={() => go({ course: c.id })}>
                        <LevelPill level={c.level} />
                        <span className="ac-path-title">{c.title}</span>
                        {cp === 100 ? <CheckCircle2 size={15} className="lvl-success" /> : cp > 0 ? <span className="small accent">{cp} %</span> : <ArrowRight size={14} className="faint" />}
                      </button>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </div>
      </section>
    </div>
  )
}

function Stat({ icon, value, label, onClick }: { icon: ReactNode; value: ReactNode; label: string; onClick?: () => void }) {
  return (
    <div className={cx('ac-stat', onClick && 'link')} onClick={onClick}>
      <span className="accent">{icon}</span>
      <span className="ac-stat-value">{value}</span>
      <span className="small faint">{label}</span>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Catalogue                                                           */
/* ------------------------------------------------------------------ */

export function CourseCard({ course, go }: { course: CourseMeta; go: Go }) {
  const t = useT()
  const { domains, progress } = useAcademy()
  const d = domains.find((x) => x.id === course.domain)
  const Icon = domainIcon(d?.icon)
  const pct = percent(course, progress[course.id])
  return (
    <button className="ac-card" onClick={() => go({ course: course.id })}>
      <div className="ac-card-top">
        <span className="ac-card-domain">
          <Icon size={13} /> {d?.title ?? course.domain}
        </span>
        <LevelPill level={course.level} />
      </div>
      <div className="ac-card-title">{course.title}</div>
      <div className="ac-card-summary">{course.summary}</div>
      <div className="row wrap" style={{ gap: 6 }}>
        {course.tags.slice(0, 4).map((tag) => (
          <span key={tag} className="ac-tag">
            {tag}
          </span>
        ))}
      </div>
      <div className="ac-card-foot">
        <span>
          <Clock3 size={12} /> {formatMinutes(course.durationMin)}
        </span>
        <span>
          <BookOpen size={12} /> {course.chapters.length}
        </span>
        {course.hasLab && (
          <span className="accent">
            <FlaskConical size={12} /> {t('Lab')}
          </span>
        )}
        <span className="grow" />
        {pct === 100 ? (
          <Badge tone="success">
            <CheckCircle2 size={11} /> {t('Terminé')}
          </Badge>
        ) : pct > 0 ? (
          <span className="small accent">{pct} %</span>
        ) : null}
      </div>
      {pct > 0 && pct < 100 && <div className="ac-card-progress" style={{ width: `${pct}%` }} />}
    </button>
  )
}

function Catalog({ go, domain }: { go: Go; domain?: string }) {
  const t = useT()
  const levelLabel = useLevelLabel()
  const { catalog, domains, load } = useAcademy()
  const [search, setSearch] = useState('')
  const [level, setLevel] = useState<CourseLevel | 'all'>('all')
  const [busy, setBusy] = useState(false)

  const shown = useMemo(() => {
    const q = search.toLowerCase()
    return catalog
      .filter((c) => (!domain || c.domain === domain) && (level === 'all' || c.level === level))
      .filter((c) => !q || [c.title, c.summary, ...c.tags].some((s) => s.toLowerCase().includes(q)))
      .sort((a, b) => a.domain.localeCompare(b.domain) || LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level))
  }, [catalog, domain, level, search])

  const importCourse = async (): Promise<void> => {
    const folder = await api.dialog.openFolder(t('Dossier du cours (contenant course.json)'))
    if (!folder) return
    setBusy(true)
    const c = await attempt(() => api.academy.importCourse(folder), t('Import du cours impossible'))
    setBusy(false)
    if (c) {
      await load(true)
      useSession.getState().toast('success', t('Cours importé'), c.title)
    }
  }

  return (
    <div className="anim-in">
      <div className="page-head">
        <div>
          <h1>{t('Catalogue')}</h1>
          <div className="sub">{t('{n} cours disponibles', { n: catalog.length })}</div>
        </div>
        <div className="actions">
          <Button icon={<FolderInput size={14} />} loading={busy} onClick={() => void importCourse()}>
            {t('Importer un cours')}
          </Button>
        </div>
      </div>
      <div className="row wrap" style={{ marginBottom: 18 }}>
        <div style={{ width: 280 }}>
          <SearchInput value={search} onChange={setSearch} placeholder={t('Rechercher un cours, une notion…')} />
        </div>
        <Segmented
          value={level}
          onChange={setLevel}
          options={[{ value: 'all' as const, label: t('Tous niveaux') }, ...LEVELS.map((l) => ({ value: l, label: levelLabel(l) }))]}
        />
      </div>
      <div className="ac-chips">
        <button className={cx('ac-chip', !domain && 'active')} onClick={() => go({ domain: undefined })}>
          <Layers size={13} /> {t('Tous')}
        </button>
        {domains.map((d) => {
          const Icon = domainIcon(d.icon)
          return (
            <button key={d.id} className={cx('ac-chip', domain === d.id && 'active')} onClick={() => go({ domain: d.id })}>
              <Icon size={13} /> {d.title}
            </button>
          )
        })}
      </div>
      {shown.length ? (
        <div className="ac-grid">
          {shown.map((c) => (
            <CourseCard key={c.id} course={c} go={go} />
          ))}
        </div>
      ) : (
        <div className="faint small">{t('Aucun cours ne correspond à ces filtres.')}</div>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Laboratoires                                                        */
/* ------------------------------------------------------------------ */

function LabsList({ go }: { go: Go }) {
  const t = useT()
  const { catalog, domains, labs } = useAcademy()
  const withLab = catalog.filter((c) => c.hasLab).sort((a, b) => Number(!!labs[b.id]) - Number(!!labs[a.id]) || a.domain.localeCompare(b.domain) || LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level))
  return (
    <div className="anim-in">
      <div className="page-head">
        <div>
          <h1>{t('Laboratoires')}</h1>
          <div className="sub">{t('Mettez en pratique sur vos VM : chaque étape est vérifiée automatiquement par SSH.')}</div>
        </div>
      </div>
      <div className="ac-labs">
        {withLab.map((c) => {
          const s = labs[c.id]
          const d = domains.find((x) => x.id === c.domain)
          const Icon = domainIcon(d?.icon)
          const ok = s ? Object.values(s.results).filter((r) => r.ok).length : 0
          return (
            <button key={c.id} className={cx('ac-lab-row', s && 'active')} onClick={() => go({ course: c.id, lab: '1' })}>
              <div className="ac-domain-icon sm">
                <Icon size={16} />
              </div>
              <div className="grow" style={{ minWidth: 0 }}>
                <div className="ellipsis">
                  <strong>{c.title}</strong>
                </div>
                <div className="small faint ellipsis">{d?.title}</div>
              </div>
              <LevelPill level={c.level} />
              <div style={{ width: 150 }}>
                {s ? (
                  <>
                    <div className="small accent">{t('{n} étape(s) validée(s)', { n: ok })}</div>
                  </>
                ) : (
                  <span className="small faint">{t('Non commencé')}</span>
                )}
              </div>
              <ArrowRight size={15} className="faint" />
            </button>
          )
        })}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Ressources                                                          */
/* ------------------------------------------------------------------ */

function Resources() {
  const t = useT()
  const { catalog, domains } = useAcademy()
  return (
    <div className="anim-in">
      <div className="page-head">
        <div>
          <h1>{t('Ressources')}</h1>
          <div className="sub">{t('Documentations officielles et références recommandées dans les cours.')}</div>
        </div>
      </div>
      <div className="ac-res-grid">
        {domains.map((d) => {
          const Icon = domainIcon(d.icon)
          const seen = new Set<string>()
          const res = catalog
            .filter((c) => c.domain === d.id)
            .flatMap((c) => c.resources)
            .filter((r) => (seen.has(r.url) ? false : (seen.add(r.url), true)))
          if (!res.length) return null
          return (
            <div key={d.id} className="card">
              <h3>
                <Icon size={14} /> {d.title}
              </h3>
              <div className="col" style={{ gap: 2 }}>
                {res.map((r) => (
                  <a key={r.url} className="ac-resource" onClick={() => void api.shell.openExternal(r.url)} title={r.url}>
                    <ExternalLink size={13} />
                    <span className="grow">{r.title}</span>
                    <span className="faint small ellipsis" style={{ maxWidth: 160 }}>
                      {new URL(r.url).hostname.replace(/^www\./, '')}
                    </span>
                  </a>
                ))}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
