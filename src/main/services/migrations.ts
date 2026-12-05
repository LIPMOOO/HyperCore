import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import { readJson, writeJson } from './fsutil'

/**
 * Version du format des données locales. À incrémenter lorsqu'une mise à jour
 * modifie la structure des fichiers : on ajoute alors une migration ci-dessous.
 * Les données ne sont jamais supprimées : une copie de sécurité est faite avant migration.
 */
export const DATA_SCHEMA_VERSION = 1

export interface DataMeta {
  schemaVersion: number
  appVersion: string
  updatedAt: number
}

/** Migration de la version `from` vers `from + 1`, appliquée à chaque dossier de profil. */
type Migration = (profileDir: string) => Promise<void>

/** Index = version de départ. Ex. MIGRATIONS[1] fait passer les données de v1 à v2. */
export const MIGRATIONS: Record<number, Migration> = {}

export interface MigrationResult {
  from: number
  to: number
  migrated: boolean
  /** Données créées par une version plus récente de l'application : laissées intactes. */
  newerData: boolean
}

export async function runMigrations(
  dataDir: string,
  appVersion: string,
  snapshot: (reason: string) => Promise<string | null>,
  migrations: Record<number, Migration> = MIGRATIONS,
  target = DATA_SCHEMA_VERSION
): Promise<MigrationResult> {
  const metaFile = join(dataDir, 'meta.json')
  const meta = await readJson<DataMeta | null>(metaFile, null)
  // Première exécution (ou données antérieures au suivi de version) : format courant
  const from = meta?.schemaVersion ?? target
  if (from > target) return { from, to: from, migrated: false, newerData: true }
  if (from < target) {
    await snapshot(`schema-v${from}`)
    const profilesDir = join(dataDir, 'profiles')
    const dirs = await fs.readdir(profilesDir, { withFileTypes: true }).catch(() => [])
    for (let v = from; v < target; v++) {
      const m = migrations[v]
      if (!m) continue
      for (const d of dirs) if (d.isDirectory()) await m(join(profilesDir, d.name))
    }
  }
  await fs.mkdir(dataDir, { recursive: true })
  await writeJson(metaFile, { schemaVersion: target, appVersion, updatedAt: Date.now() } satisfies DataMeta)
  return { from, to: target, migrated: from < target, newerData: false }
}

/** Copie le dossier de données (hors fichiers régénérables) et ne garde que les `keep` dernières copies. */
export async function snapshotData(dataDir: string, destRoot: string, label: string, keep = 3): Promise<string | null> {
  try {
    await fs.access(dataDir)
  } catch {
    return null
  }
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 23)
  const target = join(destRoot, `${stamp}_${label.replace(/[^\w.-]/g, '_')}`)
  await fs.mkdir(destRoot, { recursive: true })
  await fs.cp(dataDir, target, {
    recursive: true,
    filter: (src) => !src.endsWith('.tmp') && !/[\\/]covers([\\/]|$)/.test(src)
  })
  const all = (await fs.readdir(destRoot, { withFileTypes: true })).filter((d) => d.isDirectory()).map((d) => d.name).sort()
  for (const old of all.slice(0, Math.max(0, all.length - keep))) await fs.rm(join(destRoot, old), { recursive: true, force: true })
  return target
}
