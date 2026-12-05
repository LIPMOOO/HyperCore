import { describe, expect, it } from 'vitest'
import { assertHost, hostsInCidr, parseArp, parsePingTime } from '../src/main/services/network'
import { parseInfo } from '../src/main/services/servers'
import { interpolate, nextNodes, scheduleMatches, validateAutomation } from '../src/shared/automation'
import type { Automation } from '../src/shared/types'

describe('network helpers', () => {
  it('parses ping output (FR, EN, Linux)', () => {
    expect(parsePingTime('Réponse de 192.168.1.1 : octets=32 temps=3 ms TTL=64')).toBe(3)
    expect(parsePingTime('Reply from 1.1.1.1: bytes=32 time<1ms TTL=58')).toBe(1)
    expect(parsePingTime('64 bytes from 1.1.1.1: icmp_seq=1 ttl=58 time=12.4 ms')).toBe(12)
    expect(parsePingTime('Request timed out.')).toBeNull()
  })
  it('enumerates a /24 without network and broadcast', () => {
    const hosts = [...hostsInCidr('192.168.1.0/24')]
    expect(hosts).toHaveLength(254)
    expect(hosts[0]).toBe('192.168.1.1')
    expect(hosts.at(-1)).toBe('192.168.1.254')
    expect(() => [...hostsInCidr('10.0.0.0/8')]).toThrow()
  })
  it('parses ARP tables', () => {
    const win = '  192.168.1.1          aa-bb-cc-dd-ee-ff     dynamique'
    const lin = '? (192.168.1.20) at 11:22:33:44:55:66 [ether] on eth0'
    expect(parseArp(`${win}\n${lin}`)).toEqual({ '192.168.1.1': 'aa:bb:cc:dd:ee:ff', '192.168.1.20': '11:22:33:44:55:66' })
  })
  it('rejects option-injection hosts', () => {
    expect(() => assertHost('-n')).toThrow()
    expect(() => assertHost('a b')).toThrow()
    expect(() => assertHost('srv.local')).not.toThrow()
  })
  it('parses server info sections', () => {
    const info = parseInfo('@@os\nDebian GNU/Linux 12\n@@up\nup 3 days\n@@load\n0.10 0.20 0.30\n@@mem\n512 / 2048 Mo\n@@disk\n5G / 30G (17%)\n')
    expect(info).toEqual({ os: 'Debian GNU/Linux 12', uptime: 'up 3 days', load: '0.10 0.20 0.30', memory: '512 / 2048 Mo', disk: '5G / 30G (17%)' })
  })
})

describe('automation graph', () => {
  const a: Automation = {
    id: 'a',
    name: 'test',
    enabled: true,
    nodes: [
      { id: 't', type: 'trigger.manual', params: {}, x: 0, y: 0 },
      { id: 'c', type: 'condition.vmState', params: {}, x: 0, y: 0 },
      { id: 'yes', type: 'action.notify', params: {}, x: 0, y: 0 },
      { id: 'no', type: 'action.notify', params: {}, x: 0, y: 0 }
    ],
    edges: [
      { id: '1', source: 't', target: 'c' },
      { id: '2', source: 'c', target: 'yes', sourceHandle: 'true' },
      { id: '3', source: 'c', target: 'no', sourceHandle: 'false' }
    ]
  }
  it('follows condition branches', () => {
    expect(nextNodes(a, 't').map((n) => n.id)).toEqual(['c'])
    expect(nextNodes(a, 'c', 'true').map((n) => n.id)).toEqual(['yes'])
    expect(nextNodes(a, 'c', 'false').map((n) => n.id)).toEqual(['no'])
  })
  it('validates triggers and cycles', () => {
    expect(validateAutomation(a)).toEqual([])
    expect(validateAutomation({ ...a, nodes: a.nodes.slice(1) })).toContain('Ajoutez au moins un déclencheur')
    expect(validateAutomation({ ...a, edges: [...a.edges, { id: '4', source: 'yes', target: 'c' }] })).toContain('Le scénario contient une boucle')
  })
  it('matches schedules', () => {
    const monday9 = new Date(2026, 0, 5, 9, 0)
    expect(scheduleMatches({ time: '09:00', days: '1,2,3,4,5' }, monday9)).toBe(true)
    expect(scheduleMatches({ time: '09:00', days: '0,6' }, monday9)).toBe(false)
    expect(scheduleMatches({ time: '09:01' }, monday9)).toBe(false)
  })
  it('interpolates dates', () => {
    expect(interpolate('snap-{date}-{time}', new Date(2026, 11, 5, 8, 7))).toBe('snap-2026-12-05-08h07')
  })
})
