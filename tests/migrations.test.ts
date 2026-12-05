import { mkdtemp, mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { runMigrations, snapshotData } from '../src/main/services/migrations'

async function setup(): Promise<{ root: string; data: string; profile: string }> {
  const root = await mkdtemp(join(tmpdir(), 'hc-mig-'))
  const data = join(root, 'data')
  const profile = join(data, 'profiles', 'p1')
  await mkdir(join(profile, 'covers'), { recursive: true })
  await writeFile(join(profile, 'servers.json'), JSON.stringify([{ id: 's1', name: 'DC01' }]))
  await writeFile(join(profile, 'covers', 'a.img'), 'x')
  return { root, data, profile }
}

describe('migrations des données', () => {
  it('marque des données neuves au format courant sans rien migrer', async () => {
    const { data } = await setup()
    const res = await runMigrations(data, '1.0.0', async () => null, {}, 1)
    expect(res).toMatchObject({ from: 1, to: 1, migrated: false })
    expect(JSON.parse(await readFile(join(data, 'meta.json'), 'utf8')).schemaVersion).toBe(1)
  })

  it('fait une copie de sécurité puis applique les migrations dans l’ordre', async () => {
    const { data, profile } = await setup()
    await writeFile(join(data, 'meta.json'), JSON.stringify({ schemaVersion: 1, appVersion: '0.1.0' }))
    const order: string[] = []
    let snap = ''
    const res = await runMigrations(
      data,
      '2.0.0',
      async (reason) => (snap = reason),
      {
        1: async (dir) => {
          order.push('1→2')
          const list = JSON.parse(await readFile(join(dir, 'servers.json'), 'utf8'))
          await writeFile(join(dir, 'servers.json'), JSON.stringify(list.map((s: object) => ({ ...s, group: 'Défaut' }))))
        },
        2: async () => void order.push('2→3')
      },
      3
    )
    expect(snap).toBe('schema-v1')
    expect(order).toEqual(['1→2', '2→3'])
    expect(res.migrated).toBe(true)
    expect(JSON.parse(await readFile(join(profile, 'servers.json'), 'utf8'))[0]).toMatchObject({ name: 'DC01', group: 'Défaut' })
  })

  it('ne touche jamais des données venant d’une version plus récente', async () => {
    const { data } = await setup()
    await writeFile(join(data, 'meta.json'), JSON.stringify({ schemaVersion: 9, appVersion: '9.0.0' }))
    const res = await runMigrations(data, '1.0.0', async () => null, {}, 1)
    expect(res.newerData).toBe(true)
    expect(JSON.parse(await readFile(join(data, 'meta.json'), 'utf8')).schemaVersion).toBe(9)
  })

  it('copie les données sans les pochettes et garde les dernières copies', async () => {
    const { root, data } = await setup()
    const dest = join(root, 'update-backups')
    let last = ''
    for (let i = 0; i < 4; i++) {
      last = (await snapshotData(data, dest, `avant-v1.${i}`, 3))!
      await new Promise((r) => setTimeout(r, 5))
    }
    expect((await readdir(dest)).length).toBe(3)
    expect(await readFile(join(last, 'profiles', 'p1', 'servers.json'), 'utf8')).toContain('DC01')
    await expect(readdir(join(last, 'profiles', 'p1', 'covers'))).rejects.toThrow()
  })
})
