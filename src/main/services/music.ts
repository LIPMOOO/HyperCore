import { promises as fs } from 'node:fs'
import { extname, join } from 'node:path'
import type { LibraryScanProgress, RadioStation, Track } from '@shared/types'
import { hashId } from './ids'
import { exists } from './fsutil'
import { AppError, type ProfileService } from './profiles'
import { trMain } from '@shared/i18n'

export const AUDIO_EXT = new Set(['.mp3', '.flac', '.wav', '.ogg', '.oga', '.opus', '.m4a', '.aac', '.wma', '.webm'])

const MIME: Record<string, string> = {
  '.mp3': 'audio/mpeg',
  '.flac': 'audio/flac',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.oga': 'audio/ogg',
  '.opus': 'audio/ogg',
  '.m4a': 'audio/mp4',
  '.aac': 'audio/aac',
  '.wma': 'audio/x-ms-wma',
  '.webm': 'audio/webm'
}

export const mimeFor = (p: string): string => MIME[extname(p).toLowerCase()] ?? 'application/octet-stream'

async function* walk(dir: string, depth = 0): AsyncGenerator<string> {
  if (depth > 12) return
  let entries: import('node:fs').Dirent[]
  try {
    entries = await fs.readdir(dir, { withFileTypes: true })
  } catch {
    return
  }
  for (const e of entries) {
    if (e.name.startsWith('.')) continue
    const p = join(dir, e.name)
    if (e.isDirectory()) yield* walk(p, depth + 1)
    else if (AUDIO_EXT.has(extname(e.name).toLowerCase())) yield p
  }
}

export class MusicService {
  private library: Track[] = []
  private byId = new Map<string, Track>()
  private scanning = false

  constructor(private profiles: ProfileService) {}

  private get coverDir(): string {
    return join(this.profiles.dir, 'covers')
  }

  async load(): Promise<Track[]> {
    this.library = await this.profiles.get<Track[]>('musicLibrary', [])
    this.byId = new Map(this.library.map((t) => [t.id, t]))
    return this.library
  }

  unload(): void {
    this.library = []
    this.byId.clear()
  }

  trackPath(id: string): string | undefined {
    return this.byId.get(id)?.path
  }

  coverPath(id: string): string {
    return join(this.coverDir, `${id.replace(/[^a-f0-9]/g, '')}.img`)
  }

  async scan(folders: string[], onProgress: (p: LibraryScanProgress) => void): Promise<Track[]> {
    if (this.scanning) throw new AppError('BUSY', trMain('Analyse déjà en cours'))
    this.scanning = true
    const mm = await import('music-metadata')
    await fs.mkdir(this.coverDir, { recursive: true })
    const previous = new Map(this.library.map((t) => [t.path, t]))
    const result: Track[] = []
    let scanned = 0
    try {
      for (const folder of folders) {
        for await (const file of walk(folder)) {
          scanned++
          const id = hashId(file)
          const prev = previous.get(file)
          if (prev) {
            result.push(prev)
          } else {
            try {
              const meta = await mm.parseFile(file, { duration: true, skipCovers: false })
              const c = meta.common
              const pic = c.picture?.[0]
              if (pic) await fs.writeFile(this.coverPath(id), pic.data)
              result.push({
                id,
                path: file,
                title: c.title || file.split(/[\\/]/).pop()!.replace(/\.[^.]+$/, ''),
                artist: c.artist || c.albumArtist || trMain('Artiste inconnu'),
                album: c.album || trMain('Album inconnu'),
                duration: Math.round(meta.format.duration ?? 0),
                trackNo: c.trackNumber,
                year: c.year,
                genre: c.genres?.[0],
                format: meta.format.container ?? extname(file).slice(1).toUpperCase(),
                hasCover: Boolean(pic),
                addedAt: Date.now()
              })
            } catch {
              result.push({
                id,
                path: file,
                title: file.split(/[\\/]/).pop()!.replace(/\.[^.]+$/, ''),
                artist: trMain('Artiste inconnu'),
                album: trMain('Album inconnu'),
                duration: 0,
                hasCover: false,
                addedAt: Date.now()
              })
            }
          }
          if (scanned % 10 === 0) onProgress({ scanned, found: result.length, done: false, current: file })
        }
      }
      this.library = result
      this.byId = new Map(result.map((t) => [t.id, t]))
      await this.profiles.set('musicLibrary', result)
      onProgress({ scanned, found: result.length, done: true })
      return result
    } finally {
      this.scanning = false
    }
  }

  async addFiles(files: string[]): Promise<Track[]> {
    const mm = await import('music-metadata')
    await fs.mkdir(this.coverDir, { recursive: true })
    for (const file of files) {
      if (!AUDIO_EXT.has(extname(file).toLowerCase()) || this.library.some((t) => t.path === file) || !(await exists(file))) continue
      const id = hashId(file)
      try {
        const meta = await mm.parseFile(file, { duration: true })
        const c = meta.common
        const pic = c.picture?.[0]
        if (pic) await fs.writeFile(this.coverPath(id), pic.data)
        this.library.push({
          id,
          path: file,
          title: c.title || file.split(/[\\/]/).pop()!.replace(/\.[^.]+$/, ''),
          artist: c.artist || trMain('Artiste inconnu'),
          album: c.album || trMain('Album inconnu'),
          duration: Math.round(meta.format.duration ?? 0),
          trackNo: c.trackNumber,
          year: c.year,
          genre: c.genres?.[0],
          format: meta.format.container,
          hasCover: Boolean(pic),
          addedAt: Date.now()
        })
      } catch {
        /* fichier illisible */
      }
    }
    this.byId = new Map(this.library.map((t) => [t.id, t]))
    await this.profiles.set('musicLibrary', this.library)
    return this.library
  }

  async removeTracks(ids: string[]): Promise<Track[]> {
    const set = new Set(ids)
    this.library = this.library.filter((t) => !set.has(t.id))
    this.byId = new Map(this.library.map((t) => [t.id, t]))
    await this.profiles.set('musicLibrary', this.library)
    return this.library
  }
}

/* ---------------- Radios Internet (annuaire libre radio-browser.info) ---------------- */

const RADIO_HOSTS = ['de1.api.radio-browser.info', 'nl1.api.radio-browser.info', 'at1.api.radio-browser.info']

interface RbStation {
  stationuuid: string
  name: string
  url_resolved: string
  url: string
  tags: string
  country: string
  favicon: string
  codec: string
  bitrate: number
}

export async function searchRadios(query: { tag?: string; name?: string; limit?: number }): Promise<RadioStation[]> {
  const params = new URLSearchParams({
    hidebroken: 'true',
    order: 'clickcount',
    reverse: 'true',
    limit: String(Math.min(query.limit ?? 60, 200))
  })
  if (query.tag) params.set('tag', query.tag)
  if (query.name) params.set('name', query.name)
  let lastErr: unknown
  for (const host of RADIO_HOSTS) {
    try {
      const res = await fetch(`https://${host}/json/stations/search?${params}`, {
        headers: { 'User-Agent': 'HYPERCORE-Studio/0.1' },
        signal: AbortSignal.timeout(10_000)
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const list = (await res.json()) as RbStation[]
      return list
        .filter((s) => /^https?:/.test(s.url_resolved || s.url))
        .map((s) => ({
          id: s.stationuuid,
          name: s.name.trim(),
          url: s.url_resolved || s.url,
          tags: s.tags ? s.tags.split(',').slice(0, 5) : [],
          country: s.country,
          favicon: s.favicon || undefined,
          codec: s.codec,
          bitrate: s.bitrate
        }))
    } catch (e) {
      lastErr = e
    }
  }
  throw new AppError('NETWORK', trMain('Annuaire des radios injoignable : {error}', { error: (lastErr as Error)?.message ?? '' }))
}
