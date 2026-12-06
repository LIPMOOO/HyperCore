import { Container, Monitor, Network, Server, BookOpen, type LucideIcon } from 'lucide-react'
import type { CourseLevel } from '@shared/types'
import { useT } from '../../lib/i18n'

export const DOMAIN_ICONS: Record<string, LucideIcon> = { monitor: Monitor, server: Server, network: Network, container: Container }
export const domainIcon = (icon?: string): LucideIcon => (icon && DOMAIN_ICONS[icon]) || BookOpen

export const LEVELS: CourseLevel[] = ['beginner', 'intermediate', 'advanced']

export function useLevelLabel(): (l: CourseLevel) => string {
  const t = useT()
  return (l) => (l === 'beginner' ? t('Débutant') : l === 'intermediate' ? t('Intermédiaire') : t('Avancé'))
}

export function LevelPill({ level }: { level: CourseLevel }) {
  const label = useLevelLabel()
  const n = LEVELS.indexOf(level) + 1
  return (
    <span className={`ac-level l${n}`}>
      <span className="bars">
        {[1, 2, 3].map((i) => (
          <i key={i} className={i <= n ? 'on' : ''} />
        ))}
      </span>
      {label(level)}
    </span>
  )
}

export function formatMinutes(min: number): string {
  if (min < 60) return `${min} min`
  const h = Math.floor(min / 60)
  const m = min % 60
  return m ? `${h} h ${String(m).padStart(2, '0')}` : `${h} h`
}
