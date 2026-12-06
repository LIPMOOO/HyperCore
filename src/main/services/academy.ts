import { promises as fs } from 'node:fs'
import { basename, join } from 'node:path'
import type { AcademyDomain, Course, CourseMeta, LabDef, PdfDoc } from '@shared/types'
import { exists, readJson } from './fsutil'
import { uid } from './ids'
import { AppError, type ProfileService } from './profiles'
import { trMain } from '@shared/i18n'

interface CourseFile extends Omit<CourseMeta, 'hasLab'> {
  lab?: LabDef
}

const SAFE_ID = /^[a-z0-9][a-z0-9-]{0,80}$/

/**
 * Catalogue de HYPERCORE Academy : cours intégrés (dossier content/academy)
 * et cours importés par l'utilisateur (même format, stockés dans le profil),
 * plus la bibliothèque de PDF personnels.
 */
export class AcademyService {
  private cache: Map<string, Course> | null = null

  constructor(
    private contentDir: string,
    private profiles: ProfileService
  ) {}

  private userCoursesDir(): string {
    return join(this.profiles.dir, 'courses')
  }

  async domains(): Promise<AcademyDomain[]> {
    return readJson<AcademyDomain[]>(join(this.contentDir, 'domains.json'), [])
  }

  private async loadDir(root: string, into: Map<string, Course>): Promise<void> {
    let ids: string[] = []
    try {
      ids = (await fs.readdir(root, { withFileTypes: true })).filter((d) => d.isDirectory()).map((d) => d.name)
    } catch {
      return
    }
    for (const dir of ids) {
      const file = join(root, dir, 'course.json')
      const def = await readJson<CourseFile | null>(file, null)
      if (!def || !def.id || !Array.isArray(def.chapters)) continue
      const chapterContent: Record<string, string> = {}
      for (const ch of def.chapters) {
        if (!SAFE_ID.test(ch.id)) continue
        chapterContent[ch.id] = await fs.readFile(join(root, dir, `${ch.id}.md`), 'utf8').catch(() => '')
      }
      const { lab, ...meta } = def
      into.set(def.id, { ...meta, resources: meta.resources ?? [], tags: meta.tags ?? [], hasLab: Boolean(lab), chapterContent, lab })
    }
  }

  private async all(): Promise<Map<string, Course>> {
    if (this.cache) return this.cache
    const map = new Map<string, Course>()
    await this.loadDir(join(this.contentDir, 'courses'), map)
    await this.loadDir(this.userCoursesDir(), map)
    this.cache = map
    return map
  }

  invalidate(): void {
    this.cache = null
  }

  async catalog(): Promise<CourseMeta[]> {
    return [...(await this.all()).values()].map(({ chapterContent: _c, lab: _l, ...meta }) => meta)
  }

  async course(id: string): Promise<Course> {
    const c = (await this.all()).get(id)
    if (!c) throw new AppError('NOT_FOUND', trMain('Cours introuvable'))
    return c
  }

  /** Importe un dossier de cours au format HYPERCORE (course.json + chapitres .md). */
  async importCourse(folder: string): Promise<CourseMeta> {
    const def = await readJson<CourseFile | null>(join(folder, 'course.json'), null)
    if (!def || !def.id || !SAFE_ID.test(def.id)) throw new AppError('INVALID', trMain('Dossier de cours invalide : course.json manquant ou identifiant incorrect'))
    const dest = join(this.userCoursesDir(), def.id)
    await fs.mkdir(dest, { recursive: true })
    await fs.copyFile(join(folder, 'course.json'), join(dest, 'course.json'))
    for (const ch of def.chapters ?? []) {
      if (SAFE_ID.test(ch.id) && (await exists(join(folder, `${ch.id}.md`)))) await fs.copyFile(join(folder, `${ch.id}.md`), join(dest, `${ch.id}.md`))
    }
    this.invalidate()
    const c = await this.course(def.id)
    const { chapterContent: _c, lab: _l, ...meta } = c
    return meta
  }

  /* ---------------- PDF personnels ---------------- */

  private pdfDir(): string {
    return join(this.profiles.dir, 'pdfs')
  }

  async pdfs(): Promise<PdfDoc[]> {
    return this.profiles.get<PdfDoc[]>('pdfs', [])
  }

  async importPdfs(files: string[]): Promise<PdfDoc[]> {
    await fs.mkdir(this.pdfDir(), { recursive: true })
    const list = await this.pdfs()
    for (const file of files) {
      const buf = await fs.readFile(file)
      if (buf.subarray(0, 5).toString('latin1') !== '%PDF-') throw new AppError('INVALID', trMain('{file} n’est pas un PDF valide', { file: basename(file) }))
      const id = uid()
      await fs.writeFile(join(this.pdfDir(), `${id}.pdf`), buf)
      list.push({ id, title: basename(file).replace(/\.pdf$/i, ''), fileName: basename(file), size: buf.length, importedAt: Date.now() })
    }
    await this.profiles.set('pdfs', list)
    return list
  }

  async updatePdf(id: string, patch: Partial<Pick<PdfDoc, 'title' | 'domain'>>): Promise<PdfDoc[]> {
    const list = (await this.pdfs()).map((p) => (p.id === id ? { ...p, ...patch } : p))
    await this.profiles.set('pdfs', list)
    return list
  }

  async removePdf(id: string): Promise<PdfDoc[]> {
    const list = (await this.pdfs()).filter((p) => p.id !== id)
    await fs.rm(join(this.pdfDir(), `${id.replace(/[^a-f0-9-]/g, '')}.pdf`), { force: true })
    await this.profiles.set('pdfs', list)
    return list
  }

  async readPdf(id: string): Promise<Uint8Array> {
    if (!(await this.pdfs()).some((p) => p.id === id)) throw new AppError('NOT_FOUND', trMain('Document introuvable'))
    return new Uint8Array(await fs.readFile(join(this.pdfDir(), `${id}.pdf`)))
  }
}
