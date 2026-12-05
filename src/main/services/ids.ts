import { createHash, randomUUID } from 'node:crypto'

export const uid = (): string => randomUUID()
export const hashId = (s: string): string => createHash('sha1').update(s).digest('hex').slice(0, 16)
