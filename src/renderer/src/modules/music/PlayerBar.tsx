import { Music2, Pause, Play, Radio, Repeat, Repeat1, Shuffle, SkipBack, SkipForward, Volume1, Volume2, VolumeX } from 'lucide-react'
import { mediaUrl } from '../../lib/api'
import { useT } from '../../lib/i18n'
import { cx, formatDuration } from '../../lib/util'
import { usePlayer } from '../../stores/player'
import { useSession } from '../../stores/session'
import { IconButton, Spinner } from '../../components/ui'

export function Cover({ trackId, hasCover, size = 46, radio }: { trackId?: string; hasCover?: boolean; size?: number; radio?: string }) {
  return (
    <div className="cover" style={{ width: size, height: size, borderRadius: size > 60 ? 16 : 10 }}>
      {radio ? (
        <img src={radio} alt="" onError={(e) => ((e.target as HTMLImageElement).style.display = 'none')} />
      ) : trackId && hasCover ? (
        <img src={mediaUrl.cover(trackId)} alt="" />
      ) : (
        <Music2 size={size * 0.4} />
      )}
    </div>
  )
}

/** Barre de lecture persistante : la musique continue quel que soit le module affiché. */
export function PlayerBar() {
  const t = useT()
  const p = usePlayer()
  const openTab = useSession((s) => s.openTab)
  const cur = p.current
  if (!cur) return null
  const isRadio = cur.kind === 'radio'
  const title = cur.kind === 'radio' ? cur.station.name : cur.track.title
  const artist = cur.kind === 'radio' ? cur.station.tags.join(' · ') || t('Radio en direct') : cur.track.artist
  const pct = p.duration ? (p.position / p.duration) * 100 : 0
  const VolIcon = p.muted || p.volume === 0 ? VolumeX : p.volume < 0.5 ? Volume1 : Volume2
  return (
    <div className="player-bar anim-in">
      <div className="row" style={{ minWidth: 0, cursor: 'pointer' }} onClick={() => openTab('music')}>
        {cur.kind === 'radio' ? <Cover radio={cur.station.favicon} /> : <Cover trackId={cur.track.id} hasCover={cur.track.hasCover} />}
        <div style={{ minWidth: 0 }}>
          <div className="ellipsis" style={{ fontWeight: 600 }}>
            {title}
          </div>
          <div className="ellipsis dim small">{artist}</div>
        </div>
      </div>
      <div className="col" style={{ gap: 4, alignItems: 'center' }}>
        <div className="row" style={{ gap: 6 }}>
          <IconButton size="sm" title={t('Aléatoire')} className={cx(p.shuffle && 'lvl-info')} icon={<Shuffle size={15} color={p.shuffle ? 'var(--accent)' : undefined} />} onClick={p.toggleShuffle} disabled={isRadio} />
          <IconButton size="sm" title={t('Précédent')} icon={<SkipBack size={17} />} onClick={p.prev} disabled={isRadio} />
          <button
            className="btn primary icon"
            style={{ borderRadius: '50%', width: 38, height: 38 }}
            onClick={p.toggle}
            title={p.playing ? t('Pause') : t('Lecture')}
          >
            {p.buffering && p.playing ? <Spinner /> : p.playing ? <Pause size={18} /> : <Play size={18} style={{ marginLeft: 2 }} />}
          </button>
          <IconButton size="sm" title={t('Suivant')} icon={<SkipForward size={17} />} onClick={() => p.next()} disabled={isRadio} />
          <IconButton
            size="sm"
            title={t('Répéter')}
            icon={p.repeat === 'one' ? <Repeat1 size={15} color="var(--accent)" /> : <Repeat size={15} color={p.repeat === 'all' ? 'var(--accent)' : undefined} />}
            onClick={p.cycleRepeat}
            disabled={isRadio}
          />
        </div>
        {isRadio ? (
          <div className="row small dim" style={{ gap: 6 }}>
            <Radio size={13} className="lvl-error" /> {t('En direct')}
            {p.error && <span className="lvl-error">· {p.error}</span>}
          </div>
        ) : (
          <div className="row" style={{ width: '100%', gap: 10 }}>
            <span className="faint small mono">{formatDuration(p.position)}</span>
            <input
              type="range"
              className="range"
              min={0}
              max={p.duration || 1}
              step={0.5}
              value={p.position}
              style={{ ['--p' as string]: `${pct}%` }}
              onChange={(e) => p.seek(Number(e.target.value))}
            />
            <span className="faint small mono">{formatDuration(p.duration)}</span>
          </div>
        )}
      </div>
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <IconButton size="sm" title={t('Muet')} icon={<VolIcon size={17} />} onClick={p.toggleMute} />
        <input
          type="range"
          className="range"
          style={{ width: 110, ['--p' as string]: `${(p.muted ? 0 : p.volume) * 100}%` }}
          min={0}
          max={1}
          step={0.01}
          value={p.muted ? 0 : p.volume}
          onChange={(e) => p.setVolume(Number(e.target.value))}
        />
      </div>
    </div>
  )
}
