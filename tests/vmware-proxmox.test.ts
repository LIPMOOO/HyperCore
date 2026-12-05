import { describe, expect, it } from 'vitest'
import { parseInventory, parseRunning, parseVmx, serializeVmx } from '../src/main/services/hypervisors/vmware'
import { mapPveState, parsePveList } from '../src/main/services/hypervisors/proxmox'
import { osFamily, parseVmKey, vmKey } from '../src/main/services/hypervisors/types'

describe('VMware', () => {
  const vmx = '.encoding = "UTF-8"\r\ndisplayName = "Win Server"\r\nmemsize = "4096"\r\nnumvcpus = "2"\r\nguestOS = "windows2019srv-64"\r\n'
  it('parses vmx (case-insensitive keys)', () => {
    const kv = parseVmx(vmx)
    expect(kv.displayname).toBe('Win Server')
    expect(kv.memsize).toBe('4096')
    expect(kv.guestos).toBe('windows2019srv-64')
  })
  it('serializes changes while keeping other lines', () => {
    const out = serializeVmx({ memsize: '8192', annotation: 'hello' }, vmx)
    const kv = parseVmx(out)
    expect(kv.memsize).toBe('8192')
    expect(kv.annotation).toBe('hello')
    expect(kv.displayname).toBe('Win Server')
    expect(out).toContain('memsize = "8192"')
  })
  it('parses vmrun list and inventory', () => {
    expect(parseRunning('Total running VMs: 2\r\nC:\\VMs\\a\\a.vmx\r\nC:\\VMs\\b\\b.vmx\r\n')).toEqual(['C:\\VMs\\a\\a.vmx', 'C:\\VMs\\b\\b.vmx'])
    expect(parseRunning('Total running VMs: 0\r\n')).toEqual([])
    const inv = 'vmlist1.config = "C:\\VMs\\a\\a.vmx"\nvmlist1.DisplayName = "A"\nvmlist2.config = ""\n'
    expect(parseInventory(inv)).toEqual(['C:\\VMs\\a\\a.vmx'])
  })
})

describe('Proxmox', () => {
  it('parses option lists', () => {
    const r = parsePveList('virtio=BC:24:11:AA:BB:CC,bridge=vmbr0,firewall=1')
    expect(r.head).toBe('virtio=BC:24:11:AA:BB:CC')
    expect(r.opts.bridge).toBe('vmbr0')
    const d = parsePveList('local-lvm:vm-100-disk-0,iothread=1,size=32G')
    expect(d.head).toBe('local-lvm:vm-100-disk-0')
    expect(d.opts.size).toBe('32G')
  })
  it('maps states', () => {
    expect(mapPveState('running')).toBe('running')
    expect(mapPveState('running', 'paused')).toBe('paused')
    expect(mapPveState('stopped')).toBe('stopped')
  })
})

describe('VM keys & OS family', () => {
  it('round-trips keys containing separators', () => {
    const k = vmKey('proxmox', 'host-1', 'pve1/qemu/100')
    expect(parseVmKey(k)).toEqual({ provider: 'proxmox', sourceId: 'host-1', id: 'pve1/qemu/100' })
  })
  it('detects OS family', () => {
    expect(osFamily('Windows2022_64')).toBe('windows')
    expect(osFamily('ubuntu-64')).toBe('linux')
    expect(osFamily('l26')).toBe('linux')
    expect(osFamily('FreeBSD_64')).toBe('other')
  })
})
