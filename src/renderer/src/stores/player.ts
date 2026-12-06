import { create } from 'zustand'
import type { Ambiance, HistoryEntry, Playlist, RadioStation, Track } from '@shared/types'
import { api, mediaUrl } from '../lib/api'
import { useSession } from './session'
import { tr } from '../lib/i18n'

type Current = { kind: 'track'; track: Track } | { kind: 'radio'; station: RadioStation } | null

interface PlayerState {
  library: Track[]
  playlists: Playlist[]
  history: HistoryEntry[]
  favorites: RadioStation[]
  ambiances: Ambiance[]
  loaded: boolean
  queue: string[]
  index: number
  current: Current
  playing: boolean
  buffering: boolean
  position: number
  duration: number
  volume: number
  muted: boolean
  shuffle: boolean
  repeat: 'off' | 'all' | 'one'
  error: string | null

  load(): Promise<void>
  setLibrary(l: Track[]): void
  playTracks(ids: string[], start?: number): void
  playRadio(s: RadioStation): void
  toggle(): void
  next(auto?: boolean): void
  prev(): void
  seek(sec: number): void
  setVolume(v: number): void
  toggleMute(): void
  toggleShuffle(): void
  cycleRepeat(): void
  stop(): void
  savePlaylists(p: Playlist[]): void
  saveFavorites(f: RadioStation[]): void
  saveAmbiances(a: Ambiance[]): void
  applyAmbiance(a: Ambiance): void
}

/* ---------------- Moteur audio (un seul élément pour toute l'application) ---------------- */

const audio = new Audio()
audio.crossOrigin = 'anonymous'
audio.preload = 'auto'
let ctx: AudioContext | null = null
let analyser: AnalyserNode | null = null

/** Analyseur partagé pour les visualiseurs (créé au premier usage). */
export function getAnalyser(): AnalyserNode | null {
  try {
    if (!ctx) {
      ctx = new AudioContext()
      const src = ctx.createMediaElementSource(audio)
      analyser = ctx.createAnalyser()
      analyser.fftSize = 2048
      analyser.smoothingTimeConstant = 0.8
      src.connect(analyser)
      analyser.connect(ctx.destination)
    }
    if (ctx.state === 'suspended') void ctx.resume()
    return analyser
  } catch {
    return null
  }
}

let histTimer: ReturnType<typeof setTimeout> | undefined

export const usePlayer = create<PlayerState>((set, get) => {
  const pushHistory = (e: HistoryEntry): void => {
    const h = [e, ...get().history].slice(0, 300)
    set({ history: h })
    clearTimeout(histTimer)
    histTimer = setTimeout(() => void api.store.set('history', h).catch(() => undefined), 1000)
  }

  const mediaSession = (title: string, artist: string, album: string, artwork?: string): void => {
    if (!('mediaSession' in navigator)) return
    navigator.mediaSession.metadata = new MediaMetadata({ title, artist, album, artwork: artwork ? [{ src: artwork, sizes: '512x512' }] : [] })
  }

  const startTrack = (index: number): void => {
    const { queue, library } = get()
    const track = library.find((t) => t.id === queue[index])
    if (!track) return
    getAnalyser()
    audio.src = mediaUrl.track(track.id)
    audio.play().catch((e) => set({ error: (e as Error).message, playing: false }))
    set({ index, current: { kind: 'track', track }, position: 0, duration: track.duration, error: null })
    pushHistory({ kind: 'track', refId: track.id, title: track.title, artist: track.artist, playedAt: Date.now() })
    mediaSession(track.title, track.artist, track.album, track.hasCover ? mediaUrl.cover(track.id) : undefined)
  }

  audio.addEventListener('timeupdate', () => set({ position: audio.currentTime }))
  audio.addEventListener('durationchange', () => isFinite(audio.duration) && set({ duration: audio.duration }))
  audio.addEventListener('play', () => set({ playing: true }))
  audio.addEventListener('pause', () => set({ playing: false }))
  audio.addEventListener('waiting', () => set({ buffering: true }))
  audio.addEventListener('playing', () => set({ buffering: false }))
  audio.addEventListener('ended', () => get().next(true))
  audio.addEventListener('error', () => {
    if (!audio.src) return
    set({ error: tr('Lecture impossible'), playing: false, buffering: false })
  })

  if ('mediaSession' in navigator) {
    navigator.mediaSession.setActionHandler('play', () => get().toggle())
    navigator.mediaSession.setActionHandler('pause', () => get().toggle())
    navigator.mediaSession.setActionHandler('nexttrack', () => get().next())
    navigator.mediaSession.setActionHandler('previoustrack', () => get().prev())
  }

  const saveSettings = (): void => {
    const s = useSession.getState()
    const { volume, shuffle, repeat } = get()
    s.updateSettings({ music: { ...s.settings.music, volume, shuffle, repeat } })
  }

  return {
    library: [],
    playlists: [],
    history: [],
    favorites: [],
    ambiances: [],
    loaded: false,
    queue: [],
    index: -1,
    current: null,
    playing: false,
    buffering: false,
    position: 0,
    duration: 0,
    volume: 0.7,
    muted: false,
    shuffle: false,
    repeat: 'off',
    error: null,

    async load() {
      const [library, playlists, history, favorites, ambiances] = await Promise.all([
        api.music.library(),
        api.store.get<Playlist[]>('playlists', []),
        api.store.get<HistoryEntry[]>('history', []),
        api.store.get<RadioStation[]>('favoriteRadios', []),
        api.store.get<Ambiance[]>('ambiances', [])
      ])
      const m = useSession.getState().settings.music
      audio.volume = m.volume
      set({ library, playlists, history, favorites, ambiances, loaded: true, volume: m.volume, shuffle: m.shuffle, repeat: m.repeat })
    },

    setLibrary(library) {
      set({ library })
    },

    playTracks(ids, start = 0) {
      if (!ids.length) return
      let queue = [...ids]
      let idx = start
      if (get().shuffle) {
        const first = queue[start]
        queue = queue.filter((_, i) => i !== start).sort(() => Math.random() - 0.5)
        queue.unshift(first)
        idx = 0
      }
      set({ queue })
      startTrack(idx)
    },

    playRadio(station) {
      getAnalyser()
      audio.src = mediaUrl.radio(station.url)
      set({ current: { kind: 'radio', station }, queue: [], index: -1, position: 0, duration: 0, error: null, buffering: true })
      audio.play().catch((e) => set({ error: (e as Error).message, playing: false }))
      pushHistory({ kind: 'radio', refId: station.id, title: station.name, artist: station.tags.join(', ') || 'Radio', playedAt: Date.now() })
      mediaSession(station.name, 'Radio', station.country ?? '', station.favicon)
    },

    toggle() {
      if (!get().current) {
        const lib = get().library
        if (lib.length) get().playTracks(lib.map((t) => t.id))
        return
      }
      getAnalyser()
      if (audio.paused) void audio.play().catch(() => undefined)
      else audio.pause()
    },

    next(auto = false) {
      const { queue, index, repeat, current } = get()
      if (current?.kind !== 'track') return
      if (auto && repeat === 'one') {
        audio.currentTime = 0
        void audio.play()
        return
      }
      if (index + 1 < queue.length) startTrack(index + 1)
      else if (repeat === 'all' || !auto) startTrack(0)
      else set({ playing: false })
    },

    prev() {
      const { index, current } = get()
      if (current?.kind !== 'track') return
      if (audio.currentTime > 4 || index === 0) audio.currentTime = 0
      else startTrack(index - 1)
    },

    seek(sec) {
      if (isFinite(sec)) audio.currentTime = sec
    },

    setVolume(v) {
      audio.volume = v
      audio.muted = false
      set({ volume: v, muted: false })
      saveSettings()
    },

    toggleMute() {
      audio.muted = !audio.muted
      set({ muted: audio.muted })
    },

    toggleShuffle() {
      set({ shuffle: !get().shuffle })
      saveSettings()
    },

    cycleRepeat() {
      const order: PlayerState['repeat'][] = ['off', 'all', 'one']
      set({ repeat: order[(order.indexOf(get().repeat) + 1) % 3] })
      saveSettings()
    },

    stop() {
      audio.pause()
      audio.removeAttribute('src')
      audio.load()
      set({ current: null, playing: false, queue: [], index: -1, position: 0 })
    },

    savePlaylists(playlists) {
      set({ playlists })
      void api.store.set('playlists', playlists)
    },

    saveFavorites(favorites) {
      set({ favorites })
      void api.store.set('favoriteRadios', favorites)
    },

    saveAmbiances(ambiances) {
      set({ ambiances })
      void api.store.set('ambiances', ambiances)
    },

    applyAmbiance(a) {
      const s = useSession.getState()
      s.updateSettings({ accent: a.accent, music: { ...s.settings.music, visualizer: a.visualizer } })
      if (a.radio) get().playRadio(a.radio)
      else if (a.playlistId) {
        const pl = get().playlists.find((p) => p.id === a.playlistId)
        if (pl?.trackIds.length) get().playTracks(pl.trackIds)
      }
      s.toast('info', tr('Ambiance « {name} »', { name: tr(a.name) }), tr(a.activity))
    }
  }
})
