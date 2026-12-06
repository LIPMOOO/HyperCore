import { useState, type ReactNode } from 'react'
import ReactMarkdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import rehypeHighlight from 'rehype-highlight'
import { AlertTriangle, CheckCircle2, ChevronRight, Copy, Info, Lightbulb, PenLine } from 'lucide-react'
import { api } from '../../lib/api'
import { useT } from '../../lib/i18n'
import { cx } from '../../lib/util'

/* ---------------- Encadrés : > [!NOTE] / [!TIP] / [!WARNING] / [!EXERCISE] / [!SOLUTION] ---------------- */

type MdNode = { type: string; value?: string; children?: MdNode[]; data?: { hProperties?: Record<string, unknown> } }

const CALLOUTS = ['note', 'tip', 'warning', 'important', 'caution', 'exercise', 'solution']

/** Plugin remark : transforme les citations « > [!TYPE] » en encadrés typés. */
function remarkCallouts() {
  const walk = (node: MdNode): void => {
    if (node.type === 'blockquote') {
      const para = node.children?.[0]
      const first = para?.type === 'paragraph' ? para.children?.[0] : undefined
      const m = first?.type === 'text' ? /^\[!(\w+)\][ \t]*\n?/.exec(first.value ?? '') : null
      if (m && first && CALLOUTS.includes(m[1].toLowerCase())) {
        first.value = (first.value ?? '').slice(m[0].length)
        if (!first.value && para?.children) para.children.shift()
        if (para?.children && !para.children.length) node.children?.shift()
        node.data = { hProperties: { 'data-callout': m[1].toLowerCase() } }
      }
    }
    node.children?.forEach(walk)
  }
  return (tree: MdNode) => walk(tree)
}

function Solution({ children }: { children: ReactNode }) {
  const t = useT()
  const [open, setOpen] = useState(false)
  return (
    <div className={cx('md-callout solution', open && 'open')}>
      <button className="md-solution-toggle" onClick={() => setOpen(!open)}>
        <ChevronRight size={15} className="chev" />
        <CheckCircle2 size={15} />
        {open ? t('Masquer la solution') : t('Afficher la solution')}
      </button>
      {open && <div className="md-callout-body">{children}</div>}
    </div>
  )
}

function CodeBlock({ children, className }: { children?: ReactNode; className?: string }) {
  const t = useT()
  const [copied, setCopied] = useState(false)
  const lang = /language-(\w+)/.exec(className ?? '')?.[1]
  const text = (n: ReactNode): string => (typeof n === 'string' ? n : Array.isArray(n) ? n.map(text).join('') : n && typeof n === 'object' && 'props' in n ? text((n as { props: { children?: ReactNode } }).props.children) : '')
  return (
    <div className="md-code">
      <div className="md-code-head">
        <span>{lang ?? 'texte'}</span>
        <button
          onClick={() => {
            void navigator.clipboard.writeText(text(children).replace(/\n$/, ''))
            setCopied(true)
            setTimeout(() => setCopied(false), 1500)
          }}
        >
          <Copy size={12} /> {copied ? t('Copié') : t('Copier')}
        </button>
      </div>
      <pre>
        <code className={className}>{children}</code>
      </pre>
    </div>
  )
}

export function slug(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
}

const plain = (n: ReactNode): string => (typeof n === 'string' ? n : Array.isArray(n) ? n.map(plain).join('') : n && typeof n === 'object' && 'props' in n ? plain((n as { props: { children?: ReactNode } }).props.children) : '')

export function Markdown({ source, compact }: { source: string; compact?: boolean }) {
  const t = useT()
  const labels: Record<string, [string, ReactNode]> = {
    note: [t('Note'), <Info size={16} key="i" />],
    important: [t('Important'), <Info size={16} key="i" />],
    tip: [t('Astuce'), <Lightbulb size={16} key="l" />],
    warning: [t('Attention'), <AlertTriangle size={16} key="w" />],
    caution: [t('Attention'), <AlertTriangle size={16} key="w" />],
    exercise: [t('Exercice'), <PenLine size={16} key="e" />]
  }
  const components: Components = {
    blockquote({ node, children }) {
      const type = (node?.properties?.dataCallout as string | undefined) ?? ''
      if (type === 'solution') return <Solution>{children}</Solution>
      if (labels[type])
        return (
          <div className={cx('md-callout', type)}>
            <div className="md-callout-title">
              {labels[type][1]}
              {labels[type][0]}
            </div>
            <div className="md-callout-body">{children}</div>
          </div>
        )
      return <blockquote>{children}</blockquote>
    },
    pre({ children }) {
      const child = Array.isArray(children) ? children[0] : children
      const props = (child as { props?: { className?: string; children?: ReactNode } })?.props ?? {}
      return <CodeBlock className={props.className}>{props.children}</CodeBlock>
    },
    a({ href, children }) {
      return (
        <a
          href={href}
          onClick={(e) => {
            e.preventDefault()
            if (href && /^https?:/.test(href)) void api.shell.openExternal(href)
          }}
        >
          {children}
        </a>
      )
    },
    h2({ children }) {
      return <h2 id={slug(plain(children))}>{children}</h2>
    },
    h3({ children }) {
      return <h3 id={slug(plain(children))}>{children}</h3>
    },
    table({ children }) {
      return (
        <div className="md-table">
          <table>{children}</table>
        </div>
      )
    }
  }
  return (
    <div className={cx('md', compact && 'compact')}>
      <ReactMarkdown remarkPlugins={[remarkGfm, remarkCallouts]} rehypePlugins={[[rehypeHighlight, { detect: false, ignoreMissing: true }]]} components={components}>
        {source}
      </ReactMarkdown>
    </div>
  )
}

/** Titres de niveau 2 et 3 pour la table des matières de la page. */
export function outline(source: string): { level: number; text: string; id: string }[] {
  const out: { level: number; text: string; id: string }[] = []
  let inCode = false
  for (const line of source.split('\n')) {
    if (line.startsWith('```')) inCode = !inCode
    if (inCode) continue
    const m = /^(#{2,3})\s+(.+)$/.exec(line)
    if (m) {
      const text = m[2].replace(/[*`_]/g, '')
      out.push({ level: m[1].length, text, id: slug(text) })
    }
  }
  return out
}
