import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  Circle,
  Clock3,
  ExternalLink,
  FlaskConical,
  Layers,
  ListTree,
  NotebookPen,
  PlayCircle,
  Plus,
  Server
} from 'lucide-react'
import type { Course, Flashcard, Note } from '@shared/types'
import { api } from '../../lib/api'
import { useLang, useT } from '../../lib/i18n'
import { cx, uid } from '../../lib/util'
import { percent, useAcademy } from '../../stores/academy'
import { useSession } from '../../stores/session'
import { Badge, Button, Callout, Field, Meter, Modal, Spinner } from '../../components/ui'
import { Markdown, outline } from './Markdown'
import { LevelPill, domainIcon, formatMinutes } from './common'

export type Go = (params: Record<string, string | undefined>) => void

export function useCourse(id: string): { course: Course | null; error: string | null } {
  const [state, setState] = useState<{ course: Course | null; error: string | null }>({ course: null, error: null })
  const lang = useLang()
  useEffect(() => {
    let alive = true
    setState({ course: null, error: null })
    api.academy
      .course(id, lang)
      .then((course) => alive && setState({ course, error: null }))
      .catch((e: Error) => alive && setState({ course: null, error: e.message }))
    return () => {
      alive = false
    }
  }, [id, lang])
  return state
}

export function CourseView({ id, chapter, go }: { id: string; chapter?: string; go: Go }) {
  const t = useT()
  const { course, error } = useCourse(id)
  const { domains, progress, visit, setChapterDone } = useAcademy()
  const mainRef = useRef<HTMLDivElement>(null)
  const [panel, setPanel] = useState<'notes' | null>(null)
  const [cardOpen, setCardOpen] = useState(false)
  const prog = progress[id]

  const chapterIdx = course?.chapters.findIndex((c) => c.id === chapter) ?? -1
  const current = chapterIdx >= 0 ? course?.chapters[chapterIdx] : undefined
  const source = current ? (course?.chapterContent[current.id] ?? '') : ''
  const toc = useMemo(() => outline(source), [source])

  useEffect(() => {
    if (current) visit(id, current.id)
    mainRef.current?.scrollTo({ top: 0 })
    // visit est stable (store zustand)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, current?.id])

  if (error) return <Callout tone="danger">{t('Impossible de charger le cours : {e}', { e: error })}</Callout>
  if (!course) return <Spinner />

  const domain = domains.find((d) => d.id === course.domain)
  const Icon = domainIcon(domain?.icon)
  const pct = percent(course, prog)
  const isDone = (cid: string): boolean => !!prog?.done.includes(cid)
  const resume = course.chapters.find((c) => c.id === prog?.last) ?? course.chapters.find((c) => !isDone(c.id)) ?? course.chapters[0]
  const openChapter = (cid?: string): void => go({ course: id, chapter: cid, lab: undefined })

  return (
    <div className="ac-course">
      <aside className="ac-toc">
        <button className="ac-back" onClick={() => go({ course: undefined, chapter: undefined, lab: undefined })}>
          <ArrowLeft size={14} /> {t('Catalogue')}
        </button>
        <div className="ac-toc-head">
          <div className="ac-toc-domain">
            <Icon size={14} /> {domain?.title ?? course.domain}
          </div>
          <div className="ac-toc-title">{course.title}</div>
          <Meter progress value={pct} />
          <div className="small faint">{t('{p} % terminé', { p: pct })}</div>
        </div>
        <nav className="ac-toc-list">
          <button className={cx('ac-toc-item', !current && 'active')} onClick={() => openChapter(undefined)}>
            <Layers size={15} />
            <span className="grow">{t('Présentation')}</span>
          </button>
          {course.chapters.map((c, i) => (
            <button key={c.id} className={cx('ac-toc-item', current?.id === c.id && 'active', isDone(c.id) && 'done')} onClick={() => openChapter(c.id)}>
              {isDone(c.id) ? <CheckCircle2 size={15} className="ok" /> : <Circle size={15} />}
              <span className="grow">
                <span className="faint">{i + 1}.</span> {c.title}
              </span>
            </button>
          ))}
          {course.lab && (
            <button className="ac-toc-item lab" onClick={() => go({ course: id, chapter: undefined, lab: '1' })}>
              <FlaskConical size={15} />
              <span className="grow">{t('Laboratoire')}</span>
            </button>
          )}
        </nav>
        {current && toc.length > 1 && (
          <div className="ac-toc-outline">
            <div className="ac-toc-sub">
              <ListTree size={13} /> {t('Dans ce chapitre')}
            </div>
            {toc.map((h) => (
              <a
                key={h.id + h.text}
                className={cx('ac-outline-item', h.level === 3 && 'sub')}
                onClick={() => mainRef.current?.querySelector(`#${CSS.escape(h.id)}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
              >
                {h.text}
              </a>
            ))}
          </div>
        )}
      </aside>

      <div className="ac-reader" ref={mainRef}>
        {!current ? (
          <CourseOverview course={course} resumeId={resume?.id} started={!!prog?.done.length || !!prog?.last} onOpen={openChapter} go={go} />
        ) : (
          <article className="ac-article anim-in" key={current.id}>
            <div className="ac-article-head">
              <span className="faint small">
                {t('Chapitre {n} sur {total}', { n: chapterIdx + 1, total: course.chapters.length })}
              </span>
              <div className="grow" />
              <Button size="sm" variant="ghost" icon={<Plus size={13} />} onClick={() => setCardOpen(true)}>
                {t('Fiche de révision')}
              </Button>
              <Button size="sm" variant={panel === 'notes' ? 'primary' : 'ghost'} icon={<NotebookPen size={13} />} onClick={() => setPanel(panel ? null : 'notes')}>
                {t('Notes')}
              </Button>
            </div>
            <Markdown source={source} />
            <div className="ac-article-foot">
              <Button
                variant="ghost"
                icon={<ArrowLeft size={14} />}
                disabled={chapterIdx <= 0}
                onClick={() => openChapter(course.chapters[chapterIdx - 1]?.id)}
              >
                {t('Précédent')}
              </Button>
              <div className="grow" />
              <Button
                variant={isDone(current.id) ? 'ghost' : 'default'}
                icon={isDone(current.id) ? <CheckCircle2 size={14} className="lvl-success" /> : <Check size={14} />}
                onClick={() => setChapterDone(id, current.id, !isDone(current.id))}
              >
                {isDone(current.id) ? t('Lu') : t('Marquer comme lu')}
              </Button>
              {chapterIdx < course.chapters.length - 1 ? (
                <Button
                  variant="primary"
                  icon={<ArrowRight size={14} />}
                  onClick={() => {
                    setChapterDone(id, current.id, true)
                    openChapter(course.chapters[chapterIdx + 1].id)
                  }}
                >
                  {t('Chapitre suivant')}
                </Button>
              ) : course.lab ? (
                <Button
                  variant="primary"
                  icon={<FlaskConical size={14} />}
                  onClick={() => {
                    setChapterDone(id, current.id, true)
                    go({ course: id, chapter: undefined, lab: '1' })
                  }}
                >
                  {t('Passer au laboratoire')}
                </Button>
              ) : (
                <Button
                  variant="primary"
                  icon={<CheckCircle2 size={14} />}
                  onClick={() => {
                    setChapterDone(id, current.id, true)
                    openChapter(undefined)
                  }}
                >
                  {t('Terminer le cours')}
                </Button>
              )}
            </div>
          </article>
        )}
      </div>

      {panel === 'notes' && current && <ChapterNotes courseId={id} chapterId={current.id} title={`${course.title} — ${current.title}`} onClose={() => setPanel(null)} />}
      {cardOpen && <CardEditor deck={course.title} courseId={id} onClose={() => setCardOpen(false)} />}
    </div>
  )
}

function CourseOverview({ course, resumeId, started, onOpen, go }: { course: Course; resumeId?: string; started: boolean; onOpen: (id?: string) => void; go: Go }) {
  const t = useT()
  const { progress } = useAcademy()
  const done = progress[course.id]?.done ?? []
  return (
    <div className="ac-overview anim-in">
      <div className="ac-hero">
        <div className="row wrap" style={{ gap: 8 }}>
          <LevelPill level={course.level} />
          <Badge>
            <Clock3 size={12} /> {formatMinutes(course.durationMin)}
          </Badge>
          <Badge>
            <BookOpen size={12} /> {t('{n} chapitres', { n: course.chapters.length })}
          </Badge>
          {course.lab && (
            <Badge tone="accent">
              <FlaskConical size={12} /> {t('Laboratoire pratique')}
            </Badge>
          )}
        </div>
        <h1>{course.title}</h1>
        <p className="dim">{course.summary}</p>
        <div className="row wrap">
          {course.tags.map((tag) => (
            <span key={tag} className="ac-tag">
              {tag}
            </span>
          ))}
        </div>
        <div className="row" style={{ marginTop: 6 }}>
          <Button variant="primary" icon={<PlayCircle size={15} />} onClick={() => onOpen(resumeId ?? course.chapters[0]?.id)}>
            {started ? t('Reprendre') : t('Commencer le cours')}
          </Button>
          {course.lab && (
            <Button icon={<FlaskConical size={15} />} onClick={() => go({ course: course.id, chapter: undefined, lab: '1' })}>
              {t('Ouvrir le laboratoire')}
            </Button>
          )}
        </div>
      </div>

      <div className="ac-overview-grid">
        <div className="card">
          <h3>
            <BookOpen size={14} /> {t('Programme')}
          </h3>
          <ol className="ac-syllabus">
            {course.chapters.map((c, i) => (
              <li key={c.id} onClick={() => onOpen(c.id)} className={cx(done.includes(c.id) && 'done')}>
                <span className="num">{done.includes(c.id) ? <Check size={13} /> : i + 1}</span>
                <span className="grow">{c.title}</span>
                <ArrowRight size={14} className="faint" />
              </li>
            ))}
          </ol>
        </div>

        <div className="col" style={{ gap: 14 }}>
          {course.lab && (
            <div className="card ac-lab-card">
              <h3>
                <FlaskConical size={14} /> {course.lab.title}
              </h3>
              <ul className="ac-objectives">
                {course.lab.objectives.map((o) => (
                  <li key={o}>
                    <Check size={13} /> {o}
                  </li>
                ))}
              </ul>
              <div className="col" style={{ gap: 6, marginTop: 10 }}>
                {course.lab.machines.map((m) => (
                  <div key={m.role} className="ac-machine-mini">
                    <Server size={13} />
                    <span className="mono">{m.role}</span>
                    <span className="faint small grow">{m.description}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
          {course.resources.length > 0 && (
            <div className="card">
              <h3>
                <ExternalLink size={14} /> {t('Pour aller plus loin')}
              </h3>
              <div className="col" style={{ gap: 4 }}>
                {course.resources.map((r) => (
                  <a key={r.url} className="ac-resource" onClick={() => void api.shell.openExternal(r.url)}>
                    <ExternalLink size={13} />
                    <span className="grow">{r.title}</span>
                  </a>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

/** Notes liées au chapitre ouvert : une note par chapitre, enregistrée automatiquement. */
function ChapterNotes({ courseId, chapterId, title, onClose }: { courseId: string; chapterId: string; title: string; onClose: () => void }) {
  const t = useT()
  const { notes, saveNotes } = useAcademy()
  const existing = notes.find((n) => n.courseId === courseId && n.chapterId === chapterId)
  const [text, setText] = useState(existing?.content ?? '')
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)

  useEffect(() => {
    setText(useAcademy.getState().notes.find((n) => n.courseId === courseId && n.chapterId === chapterId)?.content ?? '')
  }, [courseId, chapterId])

  const persist = (content: string): void => {
    clearTimeout(timer.current)
    timer.current = setTimeout(() => {
      const list = useAcademy.getState().notes
      const cur = list.find((n) => n.courseId === courseId && n.chapterId === chapterId)
      const now = Date.now()
      if (cur) saveNotes(list.map((n) => (n.id === cur.id ? { ...n, content, updatedAt: now } : n)))
      else if (content.trim()) saveNotes([{ id: uid(), title, content, courseId, chapterId, createdAt: now, updatedAt: now } satisfies Note, ...list])
    }, 500)
  }

  return (
    <aside className="ac-notes-panel anim-in">
      <div className="row">
        <NotebookPen size={15} className="accent" />
        <strong className="grow">{t('Mes notes')}</strong>
        <Button size="sm" variant="ghost" onClick={onClose}>
          {t('Fermer')}
        </Button>
      </div>
      <div className="small faint">{t('Enregistrées automatiquement. Markdown accepté.')}</div>
      <textarea
        className="input ac-notes-area"
        value={text}
        placeholder={t('Ce que je retiens de ce chapitre…')}
        onChange={(e) => {
          setText(e.target.value)
          persist(e.target.value)
        }}
      />
    </aside>
  )
}

export function CardEditor({ deck, courseId, card, onClose }: { deck: string; courseId?: string; card?: Flashcard; onClose: () => void }) {
  const t = useT()
  const { cards, saveCards } = useAcademy()
  const toast = useSession((s) => s.toast)
  const [front, setFront] = useState(card?.front ?? '')
  const [back, setBack] = useState(card?.back ?? '')
  const [deckName, setDeckName] = useState(card?.deck ?? deck)
  const decks = [...new Set(cards.map((c) => c.deck))]
  const save = (again: boolean): void => {
    if (!front.trim() || !back.trim()) return
    if (card) saveCards(cards.map((c) => (c.id === card.id ? { ...c, front: front.trim(), back: back.trim(), deck: deckName.trim() || deck } : c)))
    else {
      const now = Date.now()
      saveCards([...cards, { id: uid(), deck: deckName.trim() || deck, front: front.trim(), back: back.trim(), courseId, box: 1, dueAt: now, createdAt: now }])
      toast('success', t('Fiche ajoutée'), deckName)
    }
    if (again) {
      setFront('')
      setBack('')
    } else onClose()
  }
  return (
    <Modal
      title={card ? t('Modifier la fiche') : t('Nouvelle fiche de révision')}
      icon={<Layers size={18} />}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t('Annuler')}
          </Button>
          {!card && (
            <Button disabled={!front.trim() || !back.trim()} onClick={() => save(true)}>
              {t('Ajouter et continuer')}
            </Button>
          )}
          <Button variant="primary" disabled={!front.trim() || !back.trim()} onClick={() => save(false)}>
            {t('Enregistrer')}
          </Button>
        </>
      }
    >
      <div className="col" style={{ gap: 12 }}>
        <Field label={t('Paquet')}>
          <input className="input" list="ac-decks" value={deckName} onChange={(e) => setDeckName(e.target.value)} />
          <datalist id="ac-decks">
            {decks.map((d) => (
              <option key={d} value={d} />
            ))}
          </datalist>
        </Field>
        <Field label={t('Question (recto)')}>
          <textarea className="input" rows={3} autoFocus value={front} onChange={(e) => setFront(e.target.value)} placeholder={t('Ex. : Quel port utilise SSH ?')} />
        </Field>
        <Field label={t('Réponse (verso)')} hint={t('Markdown accepté : `code`, **gras**, listes…')}>
          <textarea className="input" rows={4} value={back} onChange={(e) => setBack(e.target.value)} placeholder={t('Ex. : TCP 22')} />
        </Field>
      </div>
    </Modal>
  )
}
