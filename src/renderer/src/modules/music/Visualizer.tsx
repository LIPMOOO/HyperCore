import { useEffect, useRef } from 'react'
import type { VisualizerStyle } from '@shared/types'
import { getAnalyser, usePlayer } from '../../stores/player'
import { useSession } from '../../stores/session'

/**
 * Visualiseur audio (Web Audio API) : barres, onde ou cercle.
 * Économe : dessin uniquement pendant la lecture et quand le composant est visible.
 */
export function Visualizer({ style, height = 160, subtle }: { style?: VisualizerStyle; height?: number; subtle?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const playing = usePlayer((s) => s.playing)
  const setting = useSession((s) => s.settings.music.visualizer)
  const anim = useSession((s) => s.settings.animations)
  const mode = style ?? setting

  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const g = canvas.getContext('2d')!
    let raf = 0
    let visible = true
    const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting))
    io.observe(canvas)
    const accent = (): string => getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#7c5cff'
    const analyser = playing ? getAnalyser() : null
    const freq = new Uint8Array(analyser?.frequencyBinCount ?? 1024)
    const wave = new Uint8Array(analyser?.fftSize ?? 2048)
    const smooth = new Float32Array(96)

    const draw = (): void => {
      raf = requestAnimationFrame(draw)
      if (!visible) return
      const dpr = window.devicePixelRatio || 1
      const w = canvas.clientWidth
      const h = canvas.clientHeight
      if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
        canvas.width = w * dpr
        canvas.height = h * dpr
      }
      g.setTransform(dpr, 0, 0, dpr, 0, 0)
      g.clearRect(0, 0, w, h)
      const col = accent()
      if (analyser) {
        analyser.getByteFrequencyData(freq)
        analyser.getByteTimeDomainData(wave)
      } else {
        freq.fill(0)
        wave.fill(128)
      }
      const grad = g.createLinearGradient(0, h, 0, 0)
      grad.addColorStop(0, col)
      grad.addColorStop(1, '#38bdf8')

      if (mode === 'bars') {
        const n = subtle ? 48 : 72
        const bw = w / n
        for (let i = 0; i < n; i++) {
          const idx = Math.floor(Math.pow(i / n, 1.6) * freq.length * 0.7)
          const v = freq[idx] / 255
          smooth[i] = Math.max(v, smooth[i] * 0.9)
          const bh = Math.max(2, smooth[i] * h * 0.95)
          g.fillStyle = grad
          g.globalAlpha = subtle ? 0.6 : 0.9
          const r = Math.min(3, bw / 3)
          g.beginPath()
          g.roundRect(i * bw + 1, h - bh, bw - 2, bh, [r, r, 0, 0])
          g.fill()
        }
      } else if (mode === 'wave') {
        g.lineWidth = 2
        g.strokeStyle = grad
        g.shadowColor = col
        g.shadowBlur = 12
        g.beginPath()
        const step = wave.length / w
        for (let x = 0; x < w; x++) {
          const v = wave[Math.floor(x * step)] / 128 - 1
          const y = h / 2 + v * h * 0.42
          if (x === 0) g.moveTo(x, y)
          else g.lineTo(x, y)
        }
        g.stroke()
        g.shadowBlur = 0
      } else {
        const cx = w / 2
        const cy = h / 2
        const base = Math.min(w, h) * 0.22
        const n = 96
        g.strokeStyle = col
        g.lineWidth = 2
        for (let i = 0; i < n; i++) {
          const v = freq[Math.floor((i / n) * freq.length * 0.6)] / 255
          smooth[i] = Math.max(v, smooth[i] * 0.92)
          const a = (i / n) * Math.PI * 2 - Math.PI / 2
          const len = base + smooth[i] * Math.min(w, h) * 0.26
          g.globalAlpha = 0.35 + smooth[i] * 0.65
          g.beginPath()
          g.moveTo(cx + Math.cos(a) * base, cy + Math.sin(a) * base)
          g.lineTo(cx + Math.cos(a) * len, cy + Math.sin(a) * len)
          g.stroke()
        }
        g.globalAlpha = 1
        g.beginPath()
        g.arc(cx, cy, base - 6, 0, Math.PI * 2)
        g.strokeStyle = grad
        g.stroke()
      }
      g.globalAlpha = 1
      if (!analyser || anim === 'off') cancelAnimationFrame(raf)
    }
    draw()
    return () => {
      cancelAnimationFrame(raf)
      io.disconnect()
    }
  }, [playing, mode, subtle, anim])

  return <canvas ref={ref} style={{ width: '100%', height, display: 'block' }} />
}
