import { useEffect, useMemo, useRef, useState } from 'react'
import { BookOpen, Eye, FileText, NotebookPen, Pencil, Plus, Trash2 } from 'lucide-react'
import type { Note } from '@shared/types'
import { useLang, useT } from '../../lib/i18n'
import { cx, timeAgo, uid } from '../../lib/util'
import { useAcademy } from '../../stores/academy'
import { useSession } from '../../stores/session'
import { Button, Empty, IconButton, SearchInput, Segmented } from '../../components/ui'
import { Markdown } from './Markdown'
import type { Go } from './CourseView'

export function NotesView({ go }: { go: Go }) {
  const t = useT()
  const lang = useLang()
  const { notes, catalog, saveNotes } = useAcademy()
  const confirm = useSession((s) => s.confirm)
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<string | null>(notes[0]?.id ?? null)
  const [mode, setMode] = useState<'edit' | 'preview'>('preview')
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)

  const sorted = useMemo(() => {
    const q = search.toLowerCase()
    return [...notes].filter((n) => !q || n.title.toLowerCase().includes(q) || n.content.toLowerCase().includes(q)).sort((a, b) => b.updatedAt - a.updatedAt)
  }, [notes, search])

  const note = notes.find((n) => n.id === selected)
  const [draft, setDraft] = useState<Pick<Note, 'title' | 'content'>>({ title: note?.title ?? '', content: note?.content ?? '' })
  useEffect(() => {
    setDraft({ title: note?.title ?? '', content: note?.content ?? '' })
    // on recharge le brouillon seulement quand on change de note
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected])

  const edit = (patch: Partial<Pick<Note, 'title' | 'content'>>): void => {
    const next = { ...draft, ...patch }
    setDraft(next)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => {
      const list = useAcademy.getState().notes
      saveNotes(list.map((n) => (n.id === selected ? { ...n, ...next, updatedAt: Date.now() } : n)))
    }, 400)
  }

  const create = (): void => {
    const now = Date.now()
    const n: Note = { id: uid(), title: t('Nouvelle note'), content: '', createdAt: now, updatedAt: now }
    saveNotes([n, ...notes])
    setSelected(n.id)
    setMode('edit')
  }

  const remove = async (n: Note): Promise<void> => {
    const ok = await confirm({ title: t('Supprimer la note « {n} » ?', { n: n.title }), message: t('Cette action est définitive.'), danger: true, confirmLabel: t('Supprimer') })
    if (!ok) return
    saveNotes(notes.filter((x) => x.id !== n.id))
    if (selected === n.id) setSelected(null)
  }

  const origin = (n: Note): string | null => {
    if (n.courseId) return catalog.find((c) => c.id === n.courseId)?.title ?? n.courseId
    if (n.pdfId) return 'PDF'
    return null
  }

  return (
    <div className="ac-notes anim-in">
      <div className="ac-notes-list">
        <div className="row">
          <h2 className="grow" style={{ margin: 0, fontSize: 18 }}>
            {t('Notes')}
          </h2>
          <Button size="sm" variant="primary" icon={<Plus size={13} />} onClick={create}>
            {t('Nouvelle')}
          </Button>
        </div>
        <SearchInput value={search} onChange={setSearch} placeholder={t('Rechercher dans les notes…')} />
        <div className="col" style={{ gap: 4, overflow: 'auto' }}>
          {sorted.map((n) => (
            <button key={n.id} className={cx('ac-note-item', selected === n.id && 'active')} onClick={() => setSelected(n.id)}>
              <div className="ac-note-title">{n.title || t('Sans titre')}</div>
              <div className="ac-note-excerpt">{n.content.replace(/[#>*`_-]/g, '').slice(0, 90) || t('Note vide')}</div>
              <div className="row small faint" style={{ gap: 6 }}>
                {origin(n) && (
                  <span className="ac-note-origin">
                    {n.pdfId ? <FileText size={11} /> : <BookOpen size={11} />} {origin(n)}
                  </span>
                )}
                <span className="grow" />
                {timeAgo(n.updatedAt, lang)}
              </div>
            </button>
          ))}
          {!sorted.length && <div className="faint small" style={{ padding: 10 }}>{notes.length ? t('Aucune note ne correspond.') : t('Aucune note pour le moment.')}</div>}
        </div>
      </div>

      <div className="ac-note-editor">
        {!note ? (
          <Empty
            icon={<NotebookPen size={30} />}
            title={t('Vos notes de cours')}
            text={t('Prenez des notes pendant la lecture d’un chapitre ou d’un PDF ; elles apparaissent ici. Vous pouvez aussi en créer librement.')}
            action={
              <Button variant="primary" icon={<Plus size={14} />} onClick={create}>
                {t('Nouvelle note')}
              </Button>
            }
          />
        ) : (
          <>
            <div className="row">
              <input className="ac-note-title-input grow" value={draft.title} onChange={(e) => edit({ title: e.target.value })} placeholder={t('Titre')} />
              <Segmented
                value={mode}
                onChange={setMode}
                options={[
                  { value: 'edit', label: <Pencil size={13} /> },
                  { value: 'preview', label: <Eye size={13} /> }
                ]}
              />
              {note.courseId && (
                <Button size="sm" variant="ghost" icon={<BookOpen size={13} />} onClick={() => go({ view: undefined, course: note.courseId, chapter: note.chapterId })}>
                  {t('Ouvrir le chapitre')}
                </Button>
              )}
              {note.pdfId && (
                <Button size="sm" variant="ghost" icon={<FileText size={13} />} onClick={() => go({ view: 'pdfs', pdf: note.pdfId })}>
                  {t('Ouvrir le PDF')}
                </Button>
              )}
              <IconButton size="sm" title={t('Supprimer')} icon={<Trash2 size={14} />} onClick={() => void remove(note)} />
            </div>
            {mode === 'edit' ? (
              <textarea className="input ac-note-area" value={draft.content} autoFocus onChange={(e) => edit({ content: e.target.value })} placeholder={t('Écrivez en Markdown : # Titre, **gras**, `code`, listes…')} />
            ) : (
              <div className="ac-note-preview" onDoubleClick={() => setMode('edit')}>
                {draft.content.trim() ? <Markdown source={draft.content} /> : <div className="faint">{t('Note vide : double-cliquez pour écrire.')}</div>}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}
