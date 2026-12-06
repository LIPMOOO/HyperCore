import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import { EventEmitter } from 'node:events'
import type { Profile, StoreKey } from '@shared/types'
import { STORE_KEYS } from '@shared/types'
import { createPasswordRecord, decrypt, deriveKey, encrypt, verifyPassword, type PasswordRecord } from './crypto'
import { exists, readJson, writeFileAtomic, writeJson } from './fsutil'
import { uid } from './ids'
import { trMain } from '@shared/i18n'

interface ProfileRecord extends Profile {
  password: PasswordRecord
}

interface Session {
  profile: Profile
  key: Buffer
  dir: string
  vault: Record<string, string>
}

export class AppError extends Error {
  constructor(
    public code: string,
    message: string
  ) {
    super(message)
  }
}

/**
 * Gestion des profils locaux : mot de passe au démarrage, stockage JSON par profil
 * et coffre-fort chiffré (AES-256-GCM, clé dérivée du mot de passe par scrypt)
 * pour les identifiants des serveurs et hyperviseurs.
 */
export class ProfileService extends EventEmitter {
  private session: Session | null = null
  private cache = new Map<string, unknown>()
  private failed = new Map<string, { count: number; until: number }>()

  constructor(private baseDir: string) {
    super()
  }

  private get indexFile(): string {
    return join(this.baseDir, 'profiles.json')
  }

  private async records(): Promise<ProfileRecord[]> {
    return readJson<ProfileRecord[]>(this.indexFile, [])
  }

  async list(): Promise<Profile[]> {
    return (await this.records()).map(({ password: _p, ...p }) => p)
  }

  async create(name: string, password: string, color: string): Promise<Profile> {
    name = name.trim()
    if (!name) throw new AppError('INVALID', trMain('Nom de profil requis'))
    if (password.length < 4) throw new AppError('WEAK_PASSWORD', trMain('Mot de passe trop court (4 caractères minimum)'))
    const recs = await this.records()
    if (recs.some((r) => r.name.toLowerCase() === name.toLowerCase())) throw new AppError('EXISTS', trMain('Ce profil existe déjà'))
    const rec: ProfileRecord = { id: uid(), name, color, createdAt: Date.now(), password: await createPasswordRecord(password) }
    await writeJson(this.indexFile, [...recs, rec])
    await fs.mkdir(this.profileDir(rec.id), { recursive: true })
    const key = await deriveKey(password, rec.password)
    await writeFileAtomic(join(this.profileDir(rec.id), 'vault.enc'), encrypt(key, Buffer.from('{}')))
    const { password: _p, ...profile } = rec
    return profile
  }

  profileDir(id: string): string {
    return join(this.baseDir, 'profiles', id)
  }

  async login(id: string, password: string): Promise<Profile> {
    const lock = this.failed.get(id)
    if (lock && lock.until > Date.now()) {
      throw new AppError('LOCKED', trMain('Trop de tentatives. Réessayez dans {n} s', { n: Math.ceil((lock.until - Date.now()) / 1000) }))
    }
    const rec = (await this.records()).find((r) => r.id === id)
    if (!rec) throw new AppError('NOT_FOUND', trMain('Profil introuvable'))
    if (!(await verifyPassword(password, rec.password))) {
      const count = (lock?.count ?? 0) + 1
      this.failed.set(id, { count, until: count >= 5 ? Date.now() + Math.min(300, 15 * 2 ** (count - 5)) * 1000 : 0 })
      throw new AppError('BAD_PASSWORD', trMain('Mot de passe incorrect'))
    }
    this.failed.delete(id)
    const key = await deriveKey(password, rec.password)
    const dir = this.profileDir(id)
    let vault: Record<string, string> = {}
    const vaultFile = join(dir, 'vault.enc')
    if (await exists(vaultFile)) {
      try {
        vault = JSON.parse(decrypt(key, await fs.readFile(vaultFile)).toString('utf8'))
      } catch {
        throw new AppError('VAULT_CORRUPT', trMain('Impossible de déchiffrer le coffre-fort du profil'))
      }
    }
    const { password: _p, ...profile } = rec
    this.cache.clear()
    this.session = { profile, key, dir, vault }
    this.emit('login', profile)
    return profile
  }

  logout(): void {
    if (this.session) this.session.key.fill(0)
    this.session = null
    this.cache.clear()
    this.emit('logout')
  }

  current(): Profile | null {
    return this.session?.profile ?? null
  }

  private requireSession(): Session {
    if (!this.session) throw new AppError('LOCKED_SESSION', trMain('Aucun profil connecté'))
    return this.session
  }

  get dir(): string {
    return this.requireSession().dir
  }

  /** Clé de chiffrement de la session (vérification d'un coffre restauré). */
  get sessionKey(): Buffer {
    return this.requireSession().key
  }

  async changePassword(oldPassword: string, newPassword: string): Promise<void> {
    const s = this.requireSession()
    if (newPassword.length < 4) throw new AppError('WEAK_PASSWORD', trMain('Mot de passe trop court (4 caractères minimum)'))
    const recs = await this.records()
    const rec = recs.find((r) => r.id === s.profile.id)
    if (!rec || !(await verifyPassword(oldPassword, rec.password))) throw new AppError('BAD_PASSWORD', trMain('Mot de passe actuel incorrect'))
    rec.password = await createPasswordRecord(newPassword)
    const key = await deriveKey(newPassword, rec.password)
    await writeFileAtomic(join(s.dir, 'vault.enc'), encrypt(key, Buffer.from(JSON.stringify(s.vault))))
    await writeJson(this.indexFile, recs)
    s.key.fill(0)
    s.key = key
  }

  async rename(name: string, color: string): Promise<Profile> {
    const s = this.requireSession()
    const recs = await this.records()
    const rec = recs.find((r) => r.id === s.profile.id)
    if (!rec) throw new AppError('NOT_FOUND', trMain('Profil introuvable'))
    rec.name = name.trim() || rec.name
    rec.color = color
    await writeJson(this.indexFile, recs)
    s.profile = { ...s.profile, name: rec.name, color }
    return s.profile
  }

  async remove(id: string, password: string): Promise<void> {
    const recs = await this.records()
    const rec = recs.find((r) => r.id === id)
    if (!rec) throw new AppError('NOT_FOUND', trMain('Profil introuvable'))
    if (!(await verifyPassword(password, rec.password))) throw new AppError('BAD_PASSWORD', trMain('Mot de passe incorrect'))
    if (this.session?.profile.id === id) this.logout()
    await writeJson(
      this.indexFile,
      recs.filter((r) => r.id !== id)
    )
    await fs.rm(this.profileDir(id), { recursive: true, force: true })
  }

  /* ---------------- Stockage JSON par profil ---------------- */

  assertKey(key: string): StoreKey {
    if (!(STORE_KEYS as readonly string[]).includes(key)) throw new AppError('INVALID_KEY', trMain('Clé de stockage inconnue : {key}', { key }))
    return key as StoreKey
  }

  async get<T>(key: string, fallback: T): Promise<T> {
    const s = this.requireSession()
    if (this.cache.has(key)) return this.cache.get(key) as T
    const MISSING = Symbol('missing')
    const value = await readJson<T | typeof MISSING>(join(s.dir, `${key}.json`), MISSING)
    // La valeur par défaut d'un appelant n'est pas mise en cache : un autre appelant peut en attendre une différente.
    if (value === MISSING) return fallback
    this.cache.set(key, value)
    return value
  }

  async set(key: string, value: unknown): Promise<void> {
    const s = this.requireSession()
    this.cache.set(key, value)
    await writeJson(join(s.dir, `${key}.json`), value)
    this.emit('change', key, value)
  }

  /* ---------------- Coffre-fort ---------------- */

  private async saveVault(): Promise<void> {
    const s = this.requireSession()
    await writeFileAtomic(join(s.dir, 'vault.enc'), encrypt(s.key, Buffer.from(JSON.stringify(s.vault))))
  }

  async setSecret(name: string, value: string): Promise<void> {
    const s = this.requireSession()
    if (value) s.vault[name] = value
    else delete s.vault[name]
    await this.saveVault()
  }

  getSecret(name: string): string | undefined {
    return this.session?.vault[name]
  }

  hasSecrets(names: string[]): Record<string, boolean> {
    const s = this.requireSession()
    return Object.fromEntries(names.map((n) => [n, Boolean(s.vault[n])]))
  }

  async deleteSecretsWithPrefix(prefix: string): Promise<void> {
    const s = this.requireSession()
    for (const k of Object.keys(s.vault)) if (k.startsWith(prefix)) delete s.vault[k]
    await this.saveVault()
  }

  /** Recharge le cache après une restauration de sauvegarde. */
  async reloadVault(): Promise<void> {
    const s = this.requireSession()
    this.cache.clear()
    try {
      s.vault = JSON.parse(decrypt(s.key, await fs.readFile(join(s.dir, 'vault.enc'))).toString('utf8'))
    } catch {
      throw new AppError('VAULT_CORRUPT', trMain('Le coffre-fort restauré ne correspond pas au mot de passe actuel'))
    }
  }
}
