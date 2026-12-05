import { describe, expect, it } from 'vitest'
import { mapVboxState, parseBlocks, parseMachineReadable, parseMetrics, parseVmList } from '../src/main/services/hypervisors/virtualbox'

describe('VirtualBox parsers', () => {
  it('parses list vms', () => {
    const out = '"Windows 11" {0b6c2d9e-1111-2222-3333-444455556666}\n"Ubuntu \\"lab\\"" {aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee}\n'
    expect(parseVmList(out)).toEqual([
      { name: 'Windows 11', uuid: '0b6c2d9e-1111-2222-3333-444455556666' },
      { name: 'Ubuntu \\"lab\\"', uuid: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee' }
    ])
  })

  it('parses machinereadable output', () => {
    const out = ['name="DC01"', 'ostype="Windows2022_64"', 'memory=4096', 'cpus=2', 'VMState="running"', '"SATA-0-0"="C:\\\\VMs\\\\DC01\\\\DC01.vdi"', 'nic1="nat"'].join('\r\n')
    const kv = parseMachineReadable(out)
    expect(kv.name).toBe('DC01')
    expect(kv.memory).toBe('4096')
    expect(kv['SATA-0-0']).toBe('C:\\VMs\\DC01\\DC01.vdi')
    expect(mapVboxState(kv.VMState)).toBe('running')
  })

  it('maps states', () => {
    expect(mapVboxState('poweroff')).toBe('stopped')
    expect(mapVboxState('aborted')).toBe('stopped')
    expect(mapVboxState('saved')).toBe('saved')
    expect(mapVboxState('paused')).toBe('paused')
    expect(mapVboxState('weird')).toBe('unknown')
  })

  it('parses blocks (list hdds)', () => {
    const out = 'UUID:           1234\nLocation:       C:\\a.vdi\nCapacity:       40960 MBytes\n\nUUID:           5678\nLocation:       C:\\b.vdi\n'
    const b = parseBlocks(out)
    expect(b).toHaveLength(2)
    expect(b[0].Capacity).toBe('40960 MBytes')
    expect(b[1].Location).toBe('C:\\b.vdi')
  })

  it('parses metrics', () => {
    const out = 'Object          Metric               Values\n--------------- -------------------- ---\nDC01            CPU/Load/User        12.50%\nDC01            CPU/Load/Kernel      2.00%\nDC01            Guest/RAM/Usage/Total 4194304 kB\n'
    const m = parseMetrics(out)
    expect(m['CPU/Load/User']).toBe(12.5)
    expect(m['CPU/Load/Kernel']).toBe(2)
    expect(m['Guest/RAM/Usage/Total']).toBe(4194304)
  })
})
