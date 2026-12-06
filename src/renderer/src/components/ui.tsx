import { useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { AlertTriangle, CheckCircle2, Info, Search, X, XCircle } from 'lucide-react'
import type { NotificationLevel } from '@shared/types'
import { cx } from '../lib/util'
import { useT } from '../lib/i18n'

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'ghost' | 'danger' | 'danger-solid' | 'default'
  size?: 'sm' | 'md'
  icon?: ReactNode
  loading?: boolean
  iconOnly?: boolean
}

export function Button({ variant = 'default', size = 'md', icon, loading, iconOnly, children, className, disabled, ...rest }: BtnProps) {
  return (
    <button
      className={cx(
        'btn',
        variant === 'primary' && 'primary',
        variant === 'ghost' && 'ghost',
        variant === 'danger' && 'danger',
        variant === 'danger-solid' && 'danger solid',
        size === 'sm' && 'sm',
        iconOnly && 'icon',
        className
      )}
      disabled={disabled || loading}
      {...rest}
    >
      {loading ? <span className="spinner" /> : icon}
      {children}
    </button>
  )
}

export function IconButton({ title, ...rest }: BtnProps & { title: string }) {
  return <Button variant="ghost" iconOnly title={title} aria-label={title} {...rest} />
}

export function Toggle({ value, onChange, disabled }: { value: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return <button type="button" role="switch" aria-checked={value} className={cx('toggle', value && 'on')} disabled={disabled} onClick={() => onChange(!value)} />
}

export function Field({ label, hint, children, className }: { label: string; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={cx('field', className)}>
      <label>{label}</label>
      {children}
      {hint && <div className="hint">{hint}</div>}
    </div>
  )
}

export function SearchInput({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <div className="search">
      <Search size={15} />
      <input className="input" value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
    </div>
  )
}

export function Badge({ tone, children }: { tone?: 'accent' | 'success' | 'warning' | 'danger' | 'info'; children: ReactNode }) {
  return <span className={cx('badge', tone)}>{children}</span>
}

/** Jauge. Par défaut c'est une jauge d'occupation (orange puis rouge quand elle se remplit) ;
 *  avec `progress`, c'est une barre de progression (verte une fois terminée). */
export function Meter({ value, max = 100, progress }: { value: number; max?: number; progress?: boolean }) {
  const p = Math.max(0, Math.min(100, (value / (max || 1)) * 100))
  const tone = progress ? p >= 100 && 'done' : p > 90 ? 'crit' : p > 75 && 'warn'
  return (
    <div className={cx('meter', tone)}>
      <div style={{ width: `${p}%` }} />
    </div>
  )
}

export function Spinner() {
  return <span className="spinner" />
}

export function Empty({ icon, title, text, action }: { icon: ReactNode; title: string; text?: ReactNode; action?: ReactNode }) {
  return (
    <div className="empty">
      <div className="ico">{icon}</div>
      <h4>{title}</h4>
      {text && <p>{text}</p>}
      {action}
    </div>
  )
}

export function Segmented<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode }[] }) {
  return (
    <div className="segmented">
      {options.map((o) => (
        <button key={o.value} className={cx(value === o.value && 'active')} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Modal({
  title,
  onClose,
  children,
  footer,
  wide,
  icon
}: {
  title: ReactNode
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  wide?: boolean
  icon?: ReactNode
}) {
  const t = useT()
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={cx('modal', wide && 'wide')} role="dialog" aria-modal="true">
        <header>
          {icon}
          <h2 className="grow">{title}</h2>
          <IconButton title={t('Fermer')} size="sm" icon={<X size={16} />} onClick={onClose} />
        </header>
        <div className="body-scroll">{children}</div>
        {footer && <footer>{footer}</footer>}
      </div>
    </div>
  )
}

export function LevelIcon({ level, size = 18 }: { level: NotificationLevel; size?: number }) {
  const Icon = level === 'success' ? CheckCircle2 : level === 'error' ? XCircle : level === 'warning' ? AlertTriangle : Info
  return <Icon size={size} className={`lvl-${level}`} style={{ flexShrink: 0 }} />
}

export function Callout({ tone = 'info', children, icon }: { tone?: 'info' | 'warning' | 'danger' | 'success'; children: ReactNode; icon?: ReactNode }) {
  return (
    <div className={cx('callout', tone)}>
      {icon ?? <LevelIcon level={tone === 'danger' ? 'error' : tone} size={17} />}
      <div className="grow">{children}</div>
    </div>
  )
}

/** Petit graphique en ligne (historique de valeurs). */
export function Sparkline({ values, max = 100, height = 40, color = 'var(--accent)' }: { values: number[]; max?: number; height?: number; color?: string }) {
  const w = 200
  const pts = values.length > 1 ? values : [0, 0]
  const step = w / (pts.length - 1)
  const y = (v: number): number => height - (Math.min(v, max) / max) * (height - 4) - 2
  const d = pts.map((v, i) => `${i ? 'L' : 'M'}${(i * step).toFixed(1)},${y(v).toFixed(1)}`).join(' ')
  const id = useRef(`g${Math.random().toString(36).slice(2)}`).current
  return (
    <svg viewBox={`0 0 ${w} ${height}`} preserveAspectRatio="none" style={{ width: '100%', height }}>
      <defs>
        <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity="0.35" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${d} L${w},${height} L0,${height} Z`} fill={`url(#${id})`} />
      <path d={d} fill="none" stroke={color} strokeWidth="1.8" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

/** Jauge circulaire. */
export function Ring({ value, size = 92, label, sub }: { value: number; size?: number; label: string; sub?: string }) {
  const r = size / 2 - 7
  const c = 2 * Math.PI * r
  const p = Math.max(0, Math.min(100, value))
  const color = p > 90 ? 'var(--danger)' : p > 75 ? 'var(--warning)' : 'var(--accent)'
  return (
    <div style={{ position: 'relative', width: size, height: size }}>
      <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
        <circle cx={size / 2} cy={size / 2} r={r} stroke="var(--panel-2)" strokeWidth="7" fill="none" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={color}
          strokeWidth="7"
          fill="none"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - p / 100)}
          style={{ transition: 'stroke-dashoffset 700ms var(--ease)', filter: `drop-shadow(0 0 6px ${color})` }}
        />
      </svg>
      <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', textAlign: 'center' }}>
        <div>
          <div style={{ fontSize: size / 4.6, fontWeight: 700 }}>{label}</div>
          {sub && <div className="faint" style={{ fontSize: 10.5 }}>{sub}</div>}
        </div>
      </div>
    </div>
  )
}

/** Hook d'intervalle qui s'exécute immédiatement puis périodiquement. */
export function useInterval(fn: () => void, ms: number | null, deps: unknown[] = []): void {
  const ref = useRef(fn)
  ref.current = fn
  useEffect(() => {
    if (ms === null) return
    ref.current()
    const id = setInterval(() => ref.current(), ms)
    return () => clearInterval(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ms, ...deps])
}

export function useAsync<T>(fn: () => Promise<T>, deps: unknown[]): { data: T | undefined; error: string | null; loading: boolean; reload: () => void } {
  const [data, setData] = useState<T>()
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [n, setN] = useState(0)
  useEffect(() => {
    let alive = true
    setLoading(true)
    fn()
      .then((d) => alive && (setData(d), setError(null)))
      .catch((e) => alive && setError((e as Error).message))
      .finally(() => alive && setLoading(false))
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, n])
  return { data, error, loading, reload: () => setN((x) => x + 1) }
}
