import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { afterAll, describe, expect, it } from 'vitest'
import { decrypt, encrypt } from '../src/main/services/crypto'
import { ProfileService } from '../src/main/services/profiles'

const dir = mkdtempSync(join(tmpdir(), 'hc-test-'))
afterAll(() => rmSync(dir, { recursive: true, force: true }))

describe('crypto', () => {
  it('encrypts and authenticates', () => {
    const key = Buffer.alloc(32, 7)
    const blob = encrypt(key, Buffer.from('secret'))
    expect(decrypt(key, blob).toString()).toBe('secret')
    blob[blob.length - 1] ^= 1
    expect(() => decrypt(key, blob)).toThrow()
  })
})

describe('ProfileService', () => {
  const svc = new ProfileService(dir)
  let id = ''

  it('creates a profile and refuses weak passwords / duplicates', async () => {
    await expect(svc.create('Admin', '12', '#fff')).rejects.toThrow()
    const p = await svc.create('Admin', 'motdepasse', '#7c5cff')
    id = p.id
    await expect(svc.create('admin', 'motdepasse', '#fff')).rejects.toThrow()
    expect((await svc.list()).map((x) => x.name)).toEqual(['Admin'])
  }, 30_000)

  it('rejects a wrong password and locks the store', async () => {
    await expect(svc.login(id, 'mauvais')).rejects.toMatchObject({ code: 'BAD_PASSWORD' })
    await expect(svc.get('settings', {})).rejects.toMatchObject({ code: 'LOCKED_SESSION' })
  }, 30_000)

  it('stores data and secrets encrypted', async () => {
    await svc.login(id, 'motdepasse')
    await svc.set('settings', { theme: 'aurora' })
    expect(await svc.get('settings', {})).toEqual({ theme: 'aurora' })
    await svc.setSecret('server:abc:password', 'P@ssw0rd!')
    expect(svc.getSecret('server:abc:password')).toBe('P@ssw0rd!')
    const raw = readFileSync(join(svc.profileDir(id), 'vault.enc'))
    expect(raw.includes(Buffer.from('P@ssw0rd!'))).toBe(false)
    expect(() => svc.assertKey('../../etc')).toThrow()
  }, 30_000)

  it('keeps secrets after a password change and re-login', async () => {
    await svc.changePassword('motdepasse', 'nouveau-mdp')
    svc.logout()
    expect(svc.current()).toBeNull()
    await expect(svc.login(id, 'motdepasse')).rejects.toBeTruthy()
    await svc.login(id, 'nouveau-mdp')
    expect(svc.getSecret('server:abc:password')).toBe('P@ssw0rd!')
    expect(svc.hasSecrets(['server:abc:password', 'server:x:password'])).toEqual({ 'server:abc:password': true, 'server:x:password': false })
  }, 60_000)
})
