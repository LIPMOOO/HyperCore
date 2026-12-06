import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'

const INVOKE_PREFIXES = ['auth:', 'store:', 'vault:', 'hv:', 'ssh:', 'servers:', 'net:', 'music:', 'academy:', 'system:', 'backup:', 'update:', 'dialog:', 'shell:']
const EVENTS = new Set(['backup:done', 'ssh:data', 'ssh:closed', 'net:status', 'net:scanProgress', 'notify', 'music:scan', 'update:state', 'window:state', 'auth:locked'])
const SENDS = new Set(['app:language', 'window:reload', 'window:minimize', 'window:maximize', 'window:close', 'window:fullscreen', 'window:detach'])

const bridge = {
  invoke(channel: string, ...args: unknown[]): Promise<unknown> {
    if (!INVOKE_PREFIXES.some((p) => channel.startsWith(p))) return Promise.reject(new Error(`Canal interdit : ${channel}`))
    return ipcRenderer.invoke(channel, ...args)
  },
  on(channel: string, listener: (...args: unknown[]) => void): () => void {
    if (!EVENTS.has(channel)) throw new Error(`Évènement interdit : ${channel}`)
    const wrapped = (_e: IpcRendererEvent, ...args: unknown[]): void => listener(...args)
    ipcRenderer.on(channel, wrapped)
    return () => ipcRenderer.removeListener(channel, wrapped)
  },
  send(channel: string, ...args: unknown[]): void {
    if (SENDS.has(channel)) ipcRenderer.send(channel, ...args)
  },
  platform: process.platform
}

contextBridge.exposeInMainWorld('hc', bridge)

export type Bridge = typeof bridge
