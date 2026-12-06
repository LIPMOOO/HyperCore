import { lazy, type ComponentType, type LazyExoticComponent } from 'react'
import { Boxes, Cpu, FlaskConical, GraduationCap, HardDrive, LayoutDashboard, Music2, Network, Settings2, Terminal, Workflow, type LucideIcon } from 'lucide-react'
import type { ModuleId, Tab } from '@shared/types'
import { N_ } from '@shared/i18n'

export interface ModuleProps {
  tab: Tab
  active: boolean
}

export interface ModuleDef {
  id: ModuleId
  label: string
  icon: LucideIcon
  section: 'main' | 'domains' | 'tools'
  component: LazyExoticComponent<ComponentType<ModuleProps>>
}

export const MODULES: ModuleDef[] = [
  { id: 'dashboard', label: N_('Tableau de bord'), icon: LayoutDashboard, section: 'main', component: lazy(() => import('../modules/dashboard/Dashboard')) },
  { id: 'virtualization', label: N_('Virtualisation'), icon: Boxes, section: 'domains', component: lazy(() => import('../modules/virtualization/Virtualization')) },
  { id: 'sysadmin', label: N_('Administration'), icon: Terminal, section: 'domains', component: lazy(() => import('../modules/sysadmin/SysAdmin')) },
  { id: 'network', label: N_('Réseau'), icon: Network, section: 'domains', component: lazy(() => import('../modules/network/NetworkModule')) },
  { id: 'music', label: N_('Music'), icon: Music2, section: 'domains', component: lazy(() => import('../modules/music/Music')) },
  { id: 'academy', label: N_('Academy'), icon: GraduationCap, section: 'domains', component: lazy(() => import('../modules/academy/Academy')) },
  { id: 'storage', label: N_('Stockage & sauvegardes'), icon: HardDrive, section: 'tools', component: lazy(() => import('../modules/storage/Storage')) },
  { id: 'automation', label: N_('Automatisation'), icon: Workflow, section: 'tools', component: lazy(() => import('../modules/automation/Automation')) },
  { id: 'settings', label: N_('Paramètres'), icon: Settings2, section: 'tools', component: lazy(() => import('../modules/settings/SettingsModule')) }
]

export const moduleById = (id: ModuleId): ModuleDef => MODULES.find((m) => m.id === id) ?? MODULES[0]

export const EXTRA_ICONS = { Cpu, FlaskConical }
