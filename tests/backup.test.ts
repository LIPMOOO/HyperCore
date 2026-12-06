import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { afterAll, describe, expect, it } from 'vitest'
import { BackupService, backupDue } from '../src/main/services/backup'
import { ProfileService } from '../src/main/services/profiles'

const root = mkdtempSync(join(tmpdir(), 'hc-backup-'))
const dataDir = join(root, 'data')
const dest = join(root, 'dest')
afterAll(() => rmSync(root, { recursive: true, force: true }))

describe('backupDue', () => {
  const now = 10 * 3600_000
  it('est due si jamais faite, ou si l’intervalle est écoulé', () => {
    expect(backupDue({ enabled: true, destination: 'D:', intervalHours: 24 }, now)).toBe(true)
    expect(backupDue({ enabled: true, destination: 'D:', intervalHours: 6, lastBackupAt: now - 7 * 3600_000 }, now)).toBe(true)
    expect(backupDue({ enabled: true, destination: 'D:', intervalHours: 6, lastBackupAt: now - 5 * 3600_000 }, now)).toBe(false)
  })
  it('n’est jamais due si désactivée ou sans destination', () => {
    expect(backupDue({ enabled: false, destination: 'D:', intervalHours: 1 }, now)).toBe(false)
    expect(backupDue({ enabled: true, destination: '', intervalHours: 1 }, now)).toBe(false)
  })
})

describe('BackupService', () => {
  const profiles = new ProfileService(dataDir)
  const backups = new BackupService(profiles)

  it('sauvegarde le profil sans les pochettes, puis garde les N dernières', async () => {
    const p = await profiles.create('Admin', 'motdepasse', '#7c5cff')
    await profiles.login(p.id, 'motdepasse')
    await profiles.set('notes', [{ id: 'n1', title: 'Avant' }])
    await profiles.setSecret('server:a:password', 'secret-1')
    mkdirSync(join(profiles.dir, 'covers'), { recursive: true })
    writeFileSync(join(profiles.dir, 'covers', 'x.jpg'), 'img')

    const b1 = await backups.create(dest, 2)
    expect(existsSync(join(b1.path, 'notes.json'))).toBe(true)
    expect(existsSync(join(b1.path, 'covers'))).toBe(false)
    await new Promise((r) => setTimeout(r, 1100))
    await backups.create(dest, 2)
    await new Promise((r) => setTimeout(r, 1100))
    await backups.create(dest, 2)
    const list = await backups.list(dest)
    expect(list).toHaveLength(2)
    expect(list[0].createdAt).toBeGreaterThan(list[1].createdAt)
    expect(readdirSync(join(dest, 'HYPERCORE-Admin')).some((n) => n.endsWith('.partial'))).toBe(false)
  }, 60_000)

  it('restaure, garde les pochettes actuelles et permet d’annuler', async () => {
    const [latest] = await backups.list(dest)
    await profiles.set('notes', [{ id: 'n2', title: 'Après' }])
    const r = await backups.restore(dest, latest.name)
    expect(r.vaultKept).toBe(false)
    expect(await profiles.get('notes', [])).toEqual([{ id: 'n1', title: 'Avant' }])
    expect(profiles.getSecret('server:a:password')).toBe('secret-1')
    expect(existsSync(join(profiles.dir, 'covers', 'x.jpg'))).toBe(true)

    expect(await backups.canUndoRestore()).not.toBeNull()
    await backups.undoRestore()
    expect(await profiles.get('notes', [])).toEqual([{ id: 'n2', title: 'Après' }])
    expect(await backups.canUndoRestore()).toBeNull()
  }, 60_000)

  it('restaure les données d’une sauvegarde faite avant un changement de mot de passe', async () => {
    const [latest] = await backups.list(dest)
    await profiles.changePassword('motdepasse', 'nouveau-mdp')
    await profiles.setSecret('server:a:password', 'secret-2')
    await profiles.set('notes', [])
    const r = await backups.restore(dest, latest.name)
    expect(r.vaultKept).toBe(true)
    expect(await profiles.get('notes', [])).toEqual([{ id: 'n1', title: 'Avant' }])
    expect(profiles.getSecret('server:a:password')).toBe('secret-2')
  }, 60_000)

  it('refuse les noms de sauvegarde suspects', async () => {
    await expect(backups.restore(dest, '../../etc')).rejects.toMatchObject({ code: 'INVALID' })
    await expect(backups.remove(dest, 'hypercore-backup-x/../../y')).rejects.toMatchObject({ code: 'INVALID' })
  })

  it('supprime une sauvegarde et donne l’espace libre de la destination', async () => {
    const [latest] = await backups.list(dest)
    await backups.remove(dest, latest.name)
    expect((await backups.list(dest)).some((b) => b.name === latest.name)).toBe(false)
    const info = await backups.destinationInfo(dest)
    expect(info.reachable).toBe(true)
    expect(info.freeBytes).toBeGreaterThan(0)
    expect((await backups.destinationInfo(join(root, 'absent'))).reachable).toBe(false)
  })
})
