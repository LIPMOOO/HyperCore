import { useCallback, useEffect, useRef, useState } from 'react'
import * as pdfjs from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { ArrowLeft, FilePlus2, FileText, Maximize, NotebookPen, Pencil, Search, Trash2, ZoomIn, ZoomOut } from 'lucide-react'
import type { PdfDoc } from '@shared/types'
import { api } from '../../lib/api'
import { useLang, useT } from '../../lib/i18n'
import { formatBytes, timeAgo, uid } from '../../lib/util'
import { useAcademy } from '../../stores/academy'
import { attempt, useSession } from '../../stores/session'
import { Button, Empty, IconButton, SearchInput, Spinner } from '../../components/ui'

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl

export function PdfLibrary({ open, onOpen }: { open?: string; onOpen: (id?: string) => void }) {
  const t = useT()
  const lang = useLang()
  const { domains } = useAcademy()
  const prompt = useSession((s) => s.prompt)
  const confirm = useSession((s) => s.confirm)
  const [docs, setDocs] = useState<PdfDoc[] | null>(null)
  const [search, setSearch] = useState('')
  const [domain, setDomain] = useState('')

  useEffect(() => {
    void attempt(() => api.academy.pdfs(), t('Bibliothèque PDF indisponible')).then((d) => setDocs(d ?? []))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const importFiles = async (): Promise<void> => {
    const files = await api.dialog.openFiles({ title: t('Importer des PDF'), filters: [{ name: 'PDF', extensions: ['pdf'] }], multi: true })
    if (!files.length) return
    const list = await attempt(() => api.academy.importPdfs(files), t('Import impossible'))
    if (list) setDocs(list)
  }

  const doc = docs?.find((d) => d.id === open)
  if (open && doc) return <PdfViewer doc={doc} onBack={() => onOpen(undefined)} />
  if (!docs) return <Spinner />

  const q = search.toLowerCase()
  const shown = docs.filter((d) => (!domain || d.domain === domain) && (!q || d.title.toLowerCase().includes(q) || d.fileName.toLowerCase().includes(q)))

  return (
    <div className="anim-in">
      <div className="page-head">
        <div>
          <h1>{t('Bibliothèque PDF')}</h1>
          <div className="sub">{t('Vos supports de cours, documentations et livres blancs, rangés par domaine.')}</div>
        </div>
        <div className="actions">
          <Button variant="primary" icon={<FilePlus2 size={14} />} onClick={() => void importFiles()}>
            {t('Importer des PDF')}
          </Button>
        </div>
      </div>
      {docs.length > 0 && (
        <div className="row wrap" style={{ marginBottom: 16 }}>
          <div style={{ width: 280 }}>
            <SearchInput value={search} onChange={setSearch} placeholder={t('Rechercher un document…')} />
          </div>
          <select className="select" style={{ width: 240 }} value={domain} onChange={(e) => setDomain(e.target.value)}>
            <option value="">{t('Tous les domaines')}</option>
            {domains.map((d) => (
              <option key={d.id} value={d.id}>
                {d.title}
              </option>
            ))}
          </select>
        </div>
      )}
      {!docs.length ? (
        <Empty
          icon={<FileText size={30} />}
          title={t('Aucun document')}
          text={t('Importez vos PDF : ils sont copiés dans votre profil et consultables hors ligne.')}
          action={
            <Button variant="primary" icon={<FilePlus2 size={14} />} onClick={() => void importFiles()}>
              {t('Importer des PDF')}
            </Button>
          }
        />
      ) : !shown.length ? (
        <div className="faint small">{t('Aucun document ne correspond.')}</div>
      ) : (
        <div className="ac-pdf-grid">
          {shown.map((d) => (
            <div key={d.id} className="ac-pdf" onClick={() => onOpen(d.id)}>
              <div className="ac-pdf-thumb">
                <FileText size={30} />
                <span>PDF</span>
              </div>
              <div className="ac-pdf-info">
                <div className="ac-pdf-title" title={d.title}>
                  {d.title}
                </div>
                <div className="small faint">
                  {formatBytes(d.size)} · {timeAgo(d.importedAt, lang)}
                </div>
                <select
                  className="select sm"
                  value={d.domain ?? ''}
                  onClick={(e) => e.stopPropagation()}
                  onChange={async (e) => {
                    const list = await attempt(() => api.academy.updatePdf(d.id, { domain: e.target.value || undefined }), t('Modification impossible'))
                    if (list) setDocs(list)
                  }}
                >
                  <option value="">{t('Sans domaine')}</option>
                  {domains.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.title}
                    </option>
                  ))}
                </select>
              </div>
              <div className="ac-pdf-actions" onClick={(e) => e.stopPropagation()}>
                <IconButton
                  size="sm"
                  title={t('Renommer')}
                  icon={<Pencil size={13} />}
                  onClick={async () => {
                    const title = await prompt({ title: t('Renommer le document'), label: t('Titre'), value: d.title })
                    if (!title?.trim()) return
                    const list = await attempt(() => api.academy.updatePdf(d.id, { title: title.trim() }), t('Modification impossible'))
                    if (list) setDocs(list)
                  }}
                />
                <IconButton
                  size="sm"
                  title={t('Supprimer')}
                  icon={<Trash2 size={13} />}
                  onClick={async () => {
                    const ok = await confirm({ title: t('Supprimer « {n} » ?', { n: d.title }), message: t('Le fichier est retiré de votre bibliothèque.'), danger: true, confirmLabel: t('Supprimer') })
                    if (!ok) return
                    const list = await attempt(() => api.academy.removePdf(d.id), t('Suppression impossible'))
                    if (list) setDocs(list)
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Lecteur                                                             */
/* ------------------------------------------------------------------ */

function PdfViewer({ doc, onBack }: { doc: PdfDoc; onBack: () => void }) {
  const t = useT()
  const { notes, saveNotes } = useAcademy()
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [scale, setScale] = useState(1.2)
  const [base, setBase] = useState<{ w: number; h: number } | null>(null)
  const [page, setPage] = useState(1)
  const [find, setFind] = useState('')
  const [hits, setHits] = useState<number[] | null>(null)
  const [noteOpen, setNoteOpen] = useState(false)
  const scroller = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let task: ReturnType<typeof pdfjs.getDocument> | null = null
    let cancelled = false
    void (async () => {
      try {
        const data = await api.academy.readPdf(doc.id)
        task = pdfjs.getDocument({ data })
        const p = await task.promise
        if (cancelled) return
        const first = await p.getPage(1)
        const vp = first.getViewport({ scale: 1 })
        setBase({ w: vp.width, h: vp.height })
        setPdf(p)
      } catch (e) {
        if (!cancelled) setError((e as Error).message)
      }
    })()
    return () => {
      cancelled = true
      void task?.destroy()
    }
  }, [doc.id])

  const fitWidth = (): void => {
    if (!base || !scroller.current) return
    setScale(Math.max(0.4, Math.min(3, (scroller.current.clientWidth - 60) / base.w)))
  }

  const goTo = useCallback((n: number) => {
    scroller.current?.querySelector(`[data-page="${n}"]`)?.scrollIntoView({ block: 'start' })
  }, [])

  const onScroll = (): void => {
    const el = scroller.current
    if (!el || !base) return
    const pageH = base.h * scale + 16
    setPage(Math.min(pdf?.numPages ?? 1, Math.max(1, Math.floor((el.scrollTop + el.clientHeight / 3) / pageH) + 1)))
  }

  const runFind = async (): Promise<void> => {
    if (!pdf || !find.trim()) return setHits(null)
    const q = find.toLowerCase()
    const found: number[] = []
    for (let i = 1; i <= pdf.numPages; i++) {
      const p = await pdf.getPage(i)
      const tc = await p.getTextContent()
      const text = tc.items.map((it) => ('str' in it ? it.str : '')).join(' ').toLowerCase()
      if (text.includes(q)) found.push(i)
    }
    setHits(found)
    if (found.length) goTo(found.find((n) => n > page) ?? found[0])
  }

  const note = notes.find((n) => n.pdfId === doc.id)

  return (
    <div className="ac-pdfview">
      <div className="ac-pdfbar">
        <Button size="sm" variant="ghost" icon={<ArrowLeft size={14} />} onClick={onBack}>
          {t('Bibliothèque')}
        </Button>
        <strong className="grow ellipsis">{doc.title}</strong>
        <div className="row ac-pdf-find">
          <Search size={13} className="faint" />
          <input
            className="input sm"
            value={find}
            placeholder={t('Rechercher dans le document')}
            onChange={(e) => {
              setFind(e.target.value)
              setHits(null)
            }}
            onKeyDown={(e) => e.key === 'Enter' && void runFind()}
          />
          {hits && <span className="small faint">{hits.length ? t('{n} page(s)', { n: hits.length }) : t('aucun résultat')}</span>}
        </div>
        <span className="small dim mono">
          {page} / {pdf?.numPages ?? '…'}
        </span>
        <IconButton size="sm" title={t('Zoom arrière')} icon={<ZoomOut size={14} />} onClick={() => setScale((s) => Math.max(0.4, +(s - 0.2).toFixed(2)))} />
        <span className="small mono" style={{ width: 44, textAlign: 'center' }}>
          {Math.round(scale * 100)} %
        </span>
        <IconButton size="sm" title={t('Zoom avant')} icon={<ZoomIn size={14} />} onClick={() => setScale((s) => Math.min(3, +(s + 0.2).toFixed(2)))} />
        <IconButton size="sm" title={t('Ajuster à la largeur')} icon={<Maximize size={14} />} onClick={fitWidth} />
        <Button size="sm" variant={noteOpen ? 'primary' : 'ghost'} icon={<NotebookPen size={13} />} onClick={() => setNoteOpen(!noteOpen)}>
          {t('Notes')}
        </Button>
      </div>
      <div className="ac-pdfbody">
        <div className="ac-pdfpages" ref={scroller} onScroll={onScroll}>
          {error ? (
            <div className="faint" style={{ padding: 30 }}>
              {t('Lecture impossible : {e}', { e: error })}
            </div>
          ) : !pdf || !base ? (
            <Spinner />
          ) : (
            Array.from({ length: pdf.numPages }, (_, i) => <PdfPage key={i + 1} pdf={pdf} n={i + 1} scale={scale} base={base} root={scroller} />)
          )}
        </div>
        {noteOpen && (
          <aside className="ac-notes-panel docked">
            <strong>{t('Notes sur ce document')}</strong>
            <textarea
              className="input ac-notes-area"
              defaultValue={note?.content ?? ''}
              placeholder={t('Page 12 : schéma de la pile TCP/IP…')}
              onChange={(e) => {
                const content = e.target.value
                const list = useAcademy.getState().notes
                const cur = list.find((n) => n.pdfId === doc.id)
                const now = Date.now()
                if (cur) saveNotes(list.map((n) => (n.id === cur.id ? { ...n, content, updatedAt: now } : n)))
                else saveNotes([{ id: uid(), title: doc.title, content, pdfId: doc.id, createdAt: now, updatedAt: now }, ...list])
              }}
            />
          </aside>
        )}
      </div>
    </div>
  )
}

/** Une page n'est dessinée que lorsqu'elle approche de la zone visible. */
function PdfPage({ pdf, n, scale, base, root }: { pdf: PDFDocumentProxy; n: number; scale: number; base: { w: number; h: number }; root: React.RefObject<HTMLDivElement | null> }) {
  const holder = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [visible, setVisible] = useState(false)
  const [size, setSize] = useState<{ w: number; h: number }>({ w: base.w * scale, h: base.h * scale })

  useEffect(() => {
    const el = holder.current
    if (!el) return
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { root: root.current, rootMargin: '600px 0px' })
    io.observe(el)
    return () => io.disconnect()
  }, [root])

  useEffect(() => {
    if (!visible || !canvas.current) return
    let task: ReturnType<Awaited<ReturnType<PDFDocumentProxy['getPage']>>['render']> | null = null
    let cancelled = false
    void (async () => {
      const p = await pdf.getPage(n)
      if (cancelled || !canvas.current) return
      const vp = p.getViewport({ scale })
      const ratio = window.devicePixelRatio || 1
      const c = canvas.current
      c.width = Math.floor(vp.width * ratio)
      c.height = Math.floor(vp.height * ratio)
      setSize({ w: vp.width, h: vp.height })
      task = p.render({ canvas: c, viewport: vp, transform: ratio !== 1 ? [ratio, 0, 0, ratio, 0, 0] : undefined })
      await task.promise.catch(() => undefined)
    })()
    return () => {
      cancelled = true
      task?.cancel()
    }
  }, [visible, pdf, n, scale])

  return (
    <div className="ac-pdfpage" data-page={n} ref={holder} style={{ width: size.w, height: size.h }}>
      {visible && <canvas ref={canvas} style={{ width: size.w, height: size.h }} />}
    </div>
  )
}
