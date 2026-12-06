import { execFile, spawn } from 'node:child_process'
import { AppError } from './profiles'
import { trMain } from '@shared/i18n'

export interface RunOptions {
  timeoutMs?: number
  cwd?: string
  input?: string
}

export interface RunResult {
  code: number | null
  stdout: string
  stderr: string
}

/** Exécute une commande sans shell (pas d'injection), avec délai maximal. */
export function run(file: string, args: string[], opts: RunOptions = {}): Promise<RunResult> {
  return new Promise((resolve, reject) => {
    const child = execFile(
      file,
      args,
      { timeout: opts.timeoutMs ?? 60_000, cwd: opts.cwd, windowsHide: true, maxBuffer: 32 * 1024 * 1024, encoding: 'utf8' },
      (err, stdout, stderr) => {
        if (err && (err as NodeJS.ErrnoException).code === 'ENOENT') {
          reject(new AppError('NOT_INSTALLED', `Programme introuvable : ${file}`))
          return
        }
        if (err && (err as { killed?: boolean }).killed) {
          reject(new AppError('TIMEOUT', trMain('Délai dépassé : {cmd}', { cmd: `${file} ${args.slice(0, 2).join(' ')}` })))
          return
        }
        const code = err ? ((err as { code?: number }).code ?? 1) : 0
        resolve({ code: typeof code === 'number' ? code : 1, stdout: String(stdout), stderr: String(stderr) })
      }
    )
    if (opts.input !== undefined) {
      child.stdin?.end(opts.input)
    }
  })
}

/** Comme run() mais lève une erreur si le code de sortie n'est pas 0. */
export async function runOk(file: string, args: string[], opts: RunOptions = {}): Promise<string> {
  const r = await run(file, args, opts)
  if (r.code !== 0) {
    const msg = (r.stderr || r.stdout).trim().split(/\r?\n/).filter(Boolean).slice(-3).join(' — ')
    throw new AppError('COMMAND_FAILED', msg || trMain('Échec de {file} (code {code})', { file, code: String(r.code) }))
  }
  return r.stdout
}

/** Lance un programme détaché (ex. mstsc, interface d'un hyperviseur). */
export function launchDetached(file: string, args: string[]): void {
  const child = spawn(file, args, { detached: true, stdio: 'ignore', windowsHide: false })
  child.on('error', () => undefined)
  child.unref()
}
