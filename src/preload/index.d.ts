export interface HcBridge {
  invoke(channel: string, ...args: unknown[]): Promise<unknown>
  on(channel: string, listener: (...args: any[]) => void): () => void
  send(channel: string, ...args: unknown[]): void
  platform: string
}

declare global {
  interface Window {
    hc: HcBridge
  }
}
