import { createCipheriv, createDecipheriv, randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto'

const SCRYPT_N = 1 << 15
const SCRYPT_OPTS = { N: SCRYPT_N, r: 8, p: 1, maxmem: 128 * SCRYPT_N * 8 * 2 }

export function scrypt(password: string, salt: Buffer, len = 32): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCb(password.normalize('NFKC'), salt, len, SCRYPT_OPTS, (err, key) => (err ? reject(err) : resolve(key)))
  })
}

export interface PasswordRecord {
  salt: string
  hash: string
  keySalt: string
}

export async function createPasswordRecord(password: string): Promise<PasswordRecord> {
  const salt = randomBytes(16)
  const keySalt = randomBytes(16)
  const hash = await scrypt(password, salt)
  return { salt: salt.toString('base64'), hash: hash.toString('base64'), keySalt: keySalt.toString('base64') }
}

export async function verifyPassword(password: string, rec: PasswordRecord): Promise<boolean> {
  const hash = await scrypt(password, Buffer.from(rec.salt, 'base64'))
  const expected = Buffer.from(rec.hash, 'base64')
  return hash.length === expected.length && timingSafeEqual(hash, expected)
}

export function deriveKey(password: string, rec: PasswordRecord): Promise<Buffer> {
  return scrypt(password, Buffer.from(rec.keySalt, 'base64'))
}

/** Chiffre en AES-256-GCM. Format : iv(12) | tag(16) | données. */
export function encrypt(key: Buffer, plain: Buffer): Buffer {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  const data = Buffer.concat([cipher.update(plain), cipher.final()])
  return Buffer.concat([iv, cipher.getAuthTag(), data])
}

export function decrypt(key: Buffer, blob: Buffer): Buffer {
  const iv = blob.subarray(0, 12)
  const tag = blob.subarray(12, 28)
  const decipher = createDecipheriv('aes-256-gcm', key, iv)
  decipher.setAuthTag(tag)
  return Buffer.concat([decipher.update(blob.subarray(28)), decipher.final()])
}
