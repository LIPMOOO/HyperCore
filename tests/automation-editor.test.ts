import { describe, expect, it } from 'vitest'
import { automationIssues, nodeIssues, scheduleMatches } from '@shared/automation'
import type { AutoNode, Automation } from '@shared/types'

const node = (type: AutoNode['type'], params: Record<string, string> = {}, id: string = type): AutoNode => ({ id, type, params, x: 0, y: 0 })

describe('nodeIssues', () => {
  it('signale les paramètres manquants', () => {
    expect(nodeIssues(node('action.vm', { vmKey: 'demo:1' }))).toEqual(['Action à renseigner'])
    expect(nodeIssues(node('action.vm', { vmKey: 'demo:1', action: 'start' }))).toEqual([])
  })
  it('vérifie les formats', () => {
    expect(nodeIssues(node('trigger.schedule', { time: '25:00' }))).toContain('Heure invalide (HH:MM)')
    expect(nodeIssues(node('trigger.schedule', { time: '08:30', days: '' }))).toContain('Choisissez au moins un jour')
    expect(nodeIssues(node('action.wol', { mac: '00:11:22:33:44' }))).toContain('Adresse MAC invalide')
    expect(nodeIssues(node('action.wol', { mac: '00-11-22-33-44-55' }))).toEqual([])
    expect(nodeIssues(node('action.delay', { seconds: '0' }))).toHaveLength(1)
    expect(nodeIssues(node('action.music', { mode: 'ambiance' }))).toEqual(['Ambiance à choisir'])
  })
})

describe('automationIssues', () => {
  const base = (nodes: AutoNode[], edges: Automation['edges']): Automation => ({ id: 'a', name: 'A', enabled: false, nodes, edges })
  it('accepte un scénario complet', () => {
    const a = base([node('trigger.manual', {}, 't'), node('action.notify', { title: 'x' }, 'n')], [{ id: 'e', source: 't', target: 'n' }])
    expect(automationIssues(a)).toEqual([])
  })
  it('repère les blocs isolés et non configurés', () => {
    const a = base(
      [node('trigger.manual', {}, 't'), node('action.notify', {}, 'n'), node('action.ssh', {}, 's')],
      [{ id: 'e', source: 't', target: 'n' }]
    )
    const issues = automationIssues(a)
    expect(issues).toContain('1 bloc(s) ne sont reliés à aucun déclencheur')
    expect(issues).toContain('1 bloc(s) à configurer')
  })
})

describe('scheduleMatches', () => {
  it('déclenche à l’heure et au jour prévus', () => {
    const monday = new Date(2026, 11, 7, 8, 30, 40)
    expect(scheduleMatches({ time: '08:30', days: '1,2,3,4,5' }, monday)).toBe(true)
    expect(scheduleMatches({ time: '08:30', days: '6,0' }, monday)).toBe(false)
  })
})
