import os from 'node:os'
import type { HostMetrics } from '@shared/types'

let prev = os.cpus().map((c) => c.times)

/** Utilisation CPU de l'hôte depuis le dernier appel (différentiel des temps CPU). */
export function hostMetrics(): HostMetrics {
  const cpus = os.cpus()
  let idle = 0
  let total = 0
  cpus.forEach((c, i) => {
    const p = prev[i] ?? c.times
    const t = c.times
    const dIdle = t.idle - p.idle
    const dTotal = t.user - p.user + (t.nice - p.nice) + (t.sys - p.sys) + (t.irq - p.irq) + dIdle
    idle += dIdle
    total += dTotal
  })
  prev = cpus.map((c) => c.times)
  return {
    cpu: total > 0 ? Math.round((1 - idle / total) * 1000) / 10 : 0,
    memUsedMB: Math.round((os.totalmem() - os.freemem()) / 1048576),
    memTotalMB: Math.round(os.totalmem() / 1048576),
    uptimeSec: Math.round(os.uptime()),
    hostname: os.hostname(),
    platform: `${os.type()} ${os.release()}`,
    cpuModel: cpus[0]?.model.trim() ?? '',
    cores: cpus.length
  }
}
