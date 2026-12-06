import { useEffect, useMemo, useState, type ReactNode } from 'react'
import {
  Clock3,
  Disc3,
  FilePlus2,
  FolderPlus,
  Heart,
  History,
  Home,
  ListMusic,
  Maximize2,
  Mic2,
  Music2,
  Pause,
  Pencil,
  Play,
  Plus,
  Radio,
  RefreshCw,
  Sparkles,
  Trash2,
  X
} from 'lucide-react'
import type { Ambiance, Playlist, RadioStation, Track, VisualizerStyle } from '@shared/types'
import { ACCENT_PRESETS } from '@shared/defaults'
import { api } from '../../lib/api'
import { useLang, useT } from '../../lib/i18n'
import type { ModuleProps } from '../../lib/modules'
import { cx, formatDuration, timeAgo, uid } from '../../lib/util'
import { usePlayer } from '../../stores/player'
import { attempt, useSession } from '../../stores/session'
import { Button, Empty, Field, IconButton, Modal, SearchInput, Segmented, Spinner } from '../../components/ui'
import { Cover } from './PlayerBar'
import { Visualizer } from './Visualizer'
import './music.css'
import { N_ } from '@shared/i18n'

type View = 'home' | 'tracks' | 'albums' | 'artists' | 'playlists' | 'radios' | 'favorites' | 'history' | 'ambiances' | 'library'

const RADIO_TAGS = ['lofi', 'chillout', 'jazz', 'ambient', 'electronic', 'synthwave', 'classical', 'rock', 'pop', 'hiphop', 'house', 'news']

/* ------------------------------------------------------------------ */
/* Liste de titres                                                     */
/* ------------------------------------------------------------------ */

function TrackList({ tracks, onRemove, removeLabel }: { tracks: Track[]; onRemove?: (t: Track) => void; removeLabel?: string }) {
  const t = useT()
  const { current, playing, playTracks, toggle, playlists, savePlaylists } = usePlayer()
  const [menu, setMenu] = useState<string | null>(null)
  if (!tracks.length) return <div className="faint small" style={{ padding: 16 }}>{t('Aucun titre')}</div>
  const ids = tracks.map((x) => x.id)
  return (
    <table className="table track-table">
      <thead>
        <tr>
          <th style={{ width: 44 }}>#</th>
          <th>{t('Titre')}</th>
          <th>{t('Album')}</th>
          <th style={{ width: 70, textAlign: 'right' }}>
            <Clock3 size={13} />
          </th>
          <th style={{ width: 76 }} />
        </tr>
      </thead>
      <tbody>
        {tracks.map((tr, i) => {
          const isCur = current?.kind === 'track' && current.track.id === tr.id
          return (
            <tr key={tr.id} className={cx(isCur && 'current')} onDoubleClick={() => playTracks(ids, i)}>
              <td>
                <button className="track-num" onClick={() => (isCur ? toggle() : playTracks(ids, i))}>
                  <span className="n">{isCur && playing ? <span className="eq"><i /><i /><i /></span> : i + 1}</span>
                  <span className="p">{isCur && playing ? <Pause size={14} /> : <Play size={14} />}</span>
                </button>
              </td>
              <td>
                <div className="row" style={{ gap: 10, minWidth: 0 }}>
                  <Cover trackId={tr.id} hasCover={tr.hasCover} size={36} />
                  <div style={{ minWidth: 0 }}>
                    <div className="ellipsis track-title">{tr.title}</div>
                    <div className="ellipsis small dim">{tr.artist}</div>
                  </div>
                </div>
              </td>
              <td className="dim ellipsis" style={{ maxWidth: 240 }}>
                {tr.album}
              </td>
              <td className="faint mono small" style={{ textAlign: 'right' }}>
                {formatDuration(tr.duration)}
              </td>
              <td style={{ position: 'relative' }}>
                <div className="row track-actions" style={{ gap: 2, justifyContent: 'flex-end' }}>
                  <IconButton size="sm" title={t('Ajouter à une playlist')} icon={<Plus size={14} />} onClick={() => setMenu(menu === tr.id ? null : tr.id)} />
                  {onRemove && <IconButton size="sm" title={removeLabel ?? t('Retirer')} icon={<X size={14} />} onClick={() => onRemove(tr)} />}
                </div>
                {menu === tr.id && (
                  <div className="pop-menu" onMouseLeave={() => setMenu(null)}>
                    <div className="small faint" style={{ padding: '4px 10px' }}>
                      {t('Ajouter à…')}
                    </div>
                    {playlists.map((p) => (
                      <button
                        key={p.id}
                        onClick={() => {
                          savePlaylists(playlists.map((x) => (x.id === p.id && !x.trackIds.includes(tr.id) ? { ...x, trackIds: [...x.trackIds, tr.id] } : x)))
                          setMenu(null)
                        }}
                      >
                        <ListMusic size={14} /> {p.name}
                      </button>
                    ))}
                    <button
                      onClick={() => {
                        savePlaylists([...playlists, { id: uid(), name: t('Nouvelle playlist'), trackIds: [tr.id], createdAt: Date.now() }])
                        setMenu(null)
                      }}
                    >
                      <Plus size={14} /> {t('Nouvelle playlist')}
                    </button>
                  </div>
                )}
              </td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

/* ------------------------------------------------------------------ */
/* Accueil : lecture en cours + grand visualiseur                      */
/* ------------------------------------------------------------------ */

function NowPlaying({ onFullscreen }: { onFullscreen: () => void }) {
  const t = useT()
  const lang = useLang()
  const p = usePlayer()
  const { settings, updateSettings } = useSession()
  const cur = p.current
  const queueTracks = useMemo(() => (cur?.kind === 'track' ? p.queue.slice(p.index + 1, p.index + 9).map((id) => p.library.find((x) => x.id === id)).filter((x): x is Track => !!x) : []), [cur, p.queue, p.index, p.library])
  const setStyle = (visualizer: VisualizerStyle): void => updateSettings({ music: { ...settings.music, visualizer } })
  const recentAlbums = useMemo(() => {
    const seen = new Set<string>()
    return [...p.library]
      .sort((a, b) => b.addedAt - a.addedAt)
      .filter((x) => {
        const k = `${x.artist}|${x.album}`
        if (seen.has(k)) return false
        seen.add(k)
        return true
      })
      .slice(0, 8)
  }, [p.library])

  return (
    <div className="col" style={{ gap: 18 }}>
      <div className="now-hero card">
        <div className="now-left">
          {cur?.kind === 'radio' ? <Cover radio={cur.station.favicon} size={168} /> : <Cover trackId={cur?.kind === 'track' ? cur.track.id : undefined} hasCover={cur?.kind === 'track' && cur.track.hasCover} size={168} />}
          <div style={{ minWidth: 0 }}>
            <div className="small faint upper">{cur ? (cur.kind === 'radio' ? t('Radio en direct') : t('En lecture')) : t('Prêt')}</div>
            <div className="now-title ellipsis">{cur ? (cur.kind === 'radio' ? cur.station.name : cur.track.title) : t('Rien en lecture')}</div>
            <div className="dim ellipsis">
              {cur ? (cur.kind === 'radio' ? cur.station.tags.slice(0, 4).join(' · ') : `${cur.track.artist} — ${cur.track.album}`) : t('Choisissez un titre, une playlist ou une radio.')}
            </div>
            <div className="row" style={{ marginTop: 14 }}>
              <Button variant="primary" icon={p.playing ? <Pause size={16} /> : <Play size={16} />} onClick={p.toggle} disabled={!cur && !p.library.length}>
                {p.playing ? t('Pause') : t('Lecture')}
              </Button>
              {!cur && p.library.length > 0 && (
                <Button
                  onClick={() => {
                    if (!p.shuffle) p.toggleShuffle()
                    p.playTracks(p.library.map((x) => x.id), Math.floor(Math.random() * p.library.length))
                  }}
                >
                  {t('Lecture aléatoire')}
                </Button>
              )}
            </div>
          </div>
        </div>
        <div className="now-viz">
          <Visualizer height={190} />
          <div className="row now-viz-tools">
            <Segmented
              value={settings.music.visualizer}
              onChange={setStyle}
              options={[
                { value: 'bars', label: t('Barres') },
                { value: 'wave', label: t('Onde') },
                { value: 'circle', label: t('Cercle') }
              ]}
            />
            <IconButton title={t('Visualiseur plein écran')} size="sm" icon={<Maximize2 size={15} />} onClick={onFullscreen} />
          </div>
        </div>
      </div>

      <div className="music-grid-2">
        <section className="card">
          <h3>
            <ListMusic size={15} /> {t('À suivre')}
          </h3>
          {queueTracks.length ? (
            queueTracks.map((tr, i) => (
              <div key={tr.id + i} className="list-item" onDoubleClick={() => p.playTracks(p.queue, p.index + 1 + i)}>
                <Cover trackId={tr.id} hasCover={tr.hasCover} size={34} />
                <div className="grow" style={{ minWidth: 0 }}>
                  <div className="ellipsis">{tr.title}</div>
                  <div className="ellipsis small faint">{tr.artist}</div>
                </div>
                <span className="faint small mono">{formatDuration(tr.duration)}</span>
              </div>
            ))
          ) : (
            <div className="small faint">{t('La file d’attente est vide.')}</div>
          )}
        </section>
        <section className="card">
          <h3>
            <History size={15} /> {t('Écoutés récemment')}
          </h3>
          {p.history.slice(0, 8).map((h, i) => (
            <div key={i} className="list-item">
              {h.kind === 'radio' ? <Radio size={16} className="dim" /> : <Music2 size={16} className="dim" />}
              <div className="grow" style={{ minWidth: 0 }}>
                <div className="ellipsis">{h.title}</div>
                <div className="ellipsis small faint">{h.artist}</div>
              </div>
              <span className="faint small">{timeAgo(h.playedAt, lang)}</span>
            </div>
          ))}
          {!p.history.length && <div className="small faint">{t('Votre historique d’écoute apparaîtra ici.')}</div>}
        </section>
      </div>

      {recentAlbums.length > 0 && (
        <section>
          <h3 className="section-title">{t('Ajoutés récemment')}</h3>
          <div className="album-grid">
            {recentAlbums.map((tr) => (
              <AlbumCard
                key={tr.id}
                title={tr.album}
                subtitle={tr.artist}
                cover={tr}
                onPlay={() => p.playTracks(p.library.filter((x) => x.album === tr.album && x.artist === tr.artist).sort((a, b) => (a.trackNo ?? 0) - (b.trackNo ?? 0)).map((x) => x.id))}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  )
}

function AlbumCard({ title, subtitle, cover, onPlay, onOpen }: { title: string; subtitle: string; cover?: Track; onPlay: () => void; onOpen?: () => void }) {
  return (
    <div className="album-card" onClick={onOpen ?? onPlay}>
      <div className="album-cover">
        <Cover trackId={cover?.id} hasCover={cover?.hasCover} size={160} />
        <button
          className="album-play"
          onClick={(e) => {
            e.stopPropagation()
            onPlay()
          }}
        >
          <Play size={18} style={{ marginLeft: 2 }} />
        </button>
      </div>
      <div className="ellipsis album-title">{title}</div>
      <div className="ellipsis small dim">{subtitle}</div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Albums / Artistes                                                   */
/* ------------------------------------------------------------------ */

function Albums({ search }: { search: string }) {
  const t = useT()
  const { library, playTracks } = usePlayer()
  const [open, setOpen] = useState<string | null>(null)
  const albums = useMemo(() => {
    const m = new Map<string, Track[]>()
    for (const tr of library) {
      const k = `${tr.artist}|${tr.album}`
      m.set(k, [...(m.get(k) ?? []), tr])
    }
    return [...m.entries()]
      .map(([k, tracks]) => ({ key: k, album: tracks[0].album, artist: tracks[0].artist, year: tracks.find((x) => x.year)?.year, tracks: tracks.sort((a, b) => (a.trackNo ?? 0) - (b.trackNo ?? 0)) }))
      .filter((a) => !search || `${a.album} ${a.artist}`.toLowerCase().includes(search.toLowerCase()))
      .sort((a, b) => a.album.localeCompare(b.album))
  }, [library, search])
  const sel = albums.find((a) => a.key === open)
  if (sel)
    return (
      <div className="col" style={{ gap: 16 }}>
        <div className="row" style={{ gap: 20, alignItems: 'flex-end' }}>
          <Cover trackId={sel.tracks[0].id} hasCover={sel.tracks.some((x) => x.hasCover)} size={150} />
          <div className="grow">
            <div className="small faint upper">{t('Album')}</div>
            <div className="now-title">{sel.album}</div>
            <div className="dim">
              {sel.artist}
              {sel.year ? ` · ${sel.year}` : ''} · {t('{n} titres', { n: sel.tracks.length })} · {formatDuration(sel.tracks.reduce((s, x) => s + x.duration, 0))}
            </div>
            <div className="row" style={{ marginTop: 12 }}>
              <Button variant="primary" icon={<Play size={15} />} onClick={() => playTracks(sel.tracks.map((x) => x.id))}>
                {t('Lecture')}
              </Button>
              <Button variant="ghost" onClick={() => setOpen(null)}>
                {t('Tous les albums')}
              </Button>
            </div>
          </div>
        </div>
        <TrackList tracks={sel.tracks} />
      </div>
    )
  if (!albums.length) return <Empty icon={<Disc3 size={26} />} title={t('Aucun album')} text={t('Ajoutez des dossiers de musique à votre bibliothèque.')} />
  return (
    <div className="album-grid">
      {albums.map((a) => (
        <AlbumCard key={a.key} title={a.album} subtitle={a.artist} cover={a.tracks.find((x) => x.hasCover) ?? a.tracks[0]} onOpen={() => setOpen(a.key)} onPlay={() => playTracks(a.tracks.map((x) => x.id))} />
      ))}
    </div>
  )
}

function Artists({ search }: { search: string }) {
  const t = useT()
  const { library, playTracks } = usePlayer()
  const [open, setOpen] = useState<string | null>(null)
  const artists = useMemo(() => {
    const m = new Map<string, Track[]>()
    for (const tr of library) m.set(tr.artist, [...(m.get(tr.artist) ?? []), tr])
    return [...m.entries()]
      .map(([name, tracks]) => ({ name, tracks, albums: new Set(tracks.map((x) => x.album)).size }))
      .filter((a) => !search || a.name.toLowerCase().includes(search.toLowerCase()))
      .sort((a, b) => a.name.localeCompare(b.name))
  }, [library, search])
  const sel = artists.find((a) => a.name === open)
  if (sel)
    return (
      <div className="col" style={{ gap: 16 }}>
        <div className="row" style={{ gap: 18 }}>
          <div className="artist-avatar big">{sel.name.slice(0, 1).toUpperCase()}</div>
          <div className="grow">
            <div className="small faint upper">{t('Artiste')}</div>
            <div className="now-title">{sel.name}</div>
            <div className="dim">{t('{a} albums · {n} titres', { a: sel.albums, n: sel.tracks.length })}</div>
          </div>
          <Button variant="primary" icon={<Play size={15} />} onClick={() => playTracks(sel.tracks.map((x) => x.id))}>
            {t('Lecture')}
          </Button>
          <Button variant="ghost" onClick={() => setOpen(null)}>
            {t('Tous les artistes')}
          </Button>
        </div>
        <TrackList tracks={sel.tracks} />
      </div>
    )
  if (!artists.length) return <Empty icon={<Mic2 size={26} />} title={t('Aucun artiste')} text={t('Ajoutez des dossiers de musique à votre bibliothèque.')} />
  return (
    <div className="artist-grid">
      {artists.map((a) => (
        <button key={a.name} className="artist-card" onClick={() => setOpen(a.name)}>
          <div className="artist-avatar">{a.name.slice(0, 1).toUpperCase()}</div>
          <div className="ellipsis" style={{ fontWeight: 600 }}>
            {a.name}
          </div>
          <div className="small faint">{t('{n} titres', { n: a.tracks.length })}</div>
        </button>
      ))}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Playlists                                                           */
/* ------------------------------------------------------------------ */

function Playlists() {
  const t = useT()
  const { playlists, library, savePlaylists, playTracks } = usePlayer()
  const { prompt, confirm } = useSession()
  const [open, setOpen] = useState<string | null>(null)
  const sel = playlists.find((p) => p.id === open)
  const create = async (): Promise<void> => {
    const name = await prompt({ title: t('Nouvelle playlist'), label: t('Nom'), value: '' })
    if (name?.trim()) {
      const p: Playlist = { id: uid(), name: name.trim(), trackIds: [], createdAt: Date.now() }
      savePlaylists([...playlists, p])
      setOpen(p.id)
    }
  }
  if (sel) {
    const tracks = sel.trackIds.map((id) => library.find((x) => x.id === id)).filter((x): x is Track => !!x)
    return (
      <div className="col" style={{ gap: 16 }}>
        <div className="row" style={{ gap: 18, alignItems: 'flex-end' }}>
          <div className="playlist-art big">
            <ListMusic size={46} />
          </div>
          <div className="grow">
            <div className="small faint upper">{t('Playlist')}</div>
            <div className="now-title">{sel.name}</div>
            <div className="dim">
              {t('{n} titres', { n: tracks.length })} · {formatDuration(tracks.reduce((s, x) => s + x.duration, 0))}
            </div>
            <div className="row" style={{ marginTop: 12 }}>
              <Button variant="primary" icon={<Play size={15} />} disabled={!tracks.length} onClick={() => playTracks(tracks.map((x) => x.id))}>
                {t('Lecture')}
              </Button>
              <IconButton
                title={t('Renommer')}
                icon={<Pencil size={15} />}
                onClick={async () => {
                  const name = await prompt({ title: t('Renommer la playlist'), label: t('Nom'), value: sel.name })
                  if (name?.trim()) savePlaylists(playlists.map((p) => (p.id === sel.id ? { ...p, name: name.trim() } : p)))
                }}
              />
              <IconButton
                title={t('Supprimer')}
                icon={<Trash2 size={15} />}
                onClick={async () => {
                  if (await confirm({ title: t('Supprimer la playlist « {name} » ?', { name: sel.name }), message: t('Les fichiers audio ne sont pas supprimés.'), danger: true }, true)) {
                    savePlaylists(playlists.filter((p) => p.id !== sel.id))
                    setOpen(null)
                  }
                }}
              />
              <Button variant="ghost" onClick={() => setOpen(null)}>
                {t('Toutes les playlists')}
              </Button>
            </div>
          </div>
        </div>
        {tracks.length ? (
          <TrackList tracks={tracks} removeLabel={t('Retirer de la playlist')} onRemove={(tr) => savePlaylists(playlists.map((p) => (p.id === sel.id ? { ...p, trackIds: p.trackIds.filter((id) => id !== tr.id) } : p)))} />
        ) : (
          <div className="small faint">{t('Ajoutez des titres avec le bouton + dans la liste des titres.')}</div>
        )}
      </div>
    )
  }
  return (
    <div className="album-grid">
      <button className="album-card new-playlist" onClick={() => void create()}>
        <div className="playlist-art">
          <Plus size={34} />
        </div>
        <div className="album-title">{t('Nouvelle playlist')}</div>
      </button>
      {playlists.map((p) => {
        const first = library.find((x) => x.id === p.trackIds.find((id) => library.find((l) => l.id === id)?.hasCover))
        return (
          <AlbumCard key={p.id} title={p.name} subtitle={t('{n} titres', { n: p.trackIds.length })} cover={first} onOpen={() => setOpen(p.id)} onPlay={() => playTracks(p.trackIds.filter((id) => library.some((x) => x.id === id)))} />
        )
      })}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Webradios                                                           */
/* ------------------------------------------------------------------ */

function StationRow({ s }: { s: RadioStation }) {
  const t = useT()
  const { current, playing, playRadio, toggle, favorites, saveFavorites } = usePlayer()
  const isCur = current?.kind === 'radio' && current.station.id === s.id
  const fav = favorites.some((f) => f.id === s.id)
  return (
    <div className={cx('station', isCur && 'current')}>
      <Cover radio={s.favicon} size={44} />
      <div className="grow" style={{ minWidth: 0 }}>
        <div className="ellipsis" style={{ fontWeight: 600 }}>
          {s.name}
        </div>
        <div className="ellipsis small faint">
          {[s.country, s.codec && `${s.codec}${s.bitrate ? ` ${s.bitrate} kb/s` : ''}`, s.tags.slice(0, 3).join(', ')].filter(Boolean).join(' · ')}
        </div>
      </div>
      <IconButton size="sm" title={fav ? t('Retirer des favoris') : t('Ajouter aux favoris')} icon={<Heart size={15} fill={fav ? 'var(--accent)' : 'none'} color={fav ? 'var(--accent)' : undefined} />} onClick={() => saveFavorites(fav ? favorites.filter((f) => f.id !== s.id) : [...favorites, s])} />
      <button className="btn primary icon" style={{ borderRadius: '50%', width: 34, height: 34 }} title={t('Écouter')} onClick={() => (isCur ? toggle() : playRadio(s))}>
        {isCur && playing ? <Pause size={15} /> : <Play size={15} style={{ marginLeft: 2 }} />}
      </button>
    </div>
  )
}

function Radios() {
  const t = useT()
  const [tag, setTag] = useState('lofi')
  const [name, setName] = useState('')
  const [list, setList] = useState<RadioStation[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const search = (q: { tag?: string; name?: string }): void => {
    setList(null)
    setError(null)
    api.music
      .radios({ ...q, limit: 40 })
      .then(setList)
      .catch((e: Error) => {
        setError(e.message)
        setList([])
      })
  }
  useEffect(() => search({ tag }), [tag])
  return (
    <div className="col" style={{ gap: 14 }}>
      <div className="row wrap" style={{ gap: 6 }}>
        {RADIO_TAGS.map((g) => (
          <button key={g} className={cx('chip', tag === g && !name && 'active')} onClick={() => (setName(''), setTag(g))}>
            {g}
          </button>
        ))}
      </div>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault()
          if (name.trim()) search({ name: name.trim() })
        }}
      >
        <div className="grow">
          <SearchInput value={name} onChange={setName} placeholder={t('Rechercher une station par nom…')} />
        </div>
        <Button type="submit" disabled={!name.trim()}>
          {t('Rechercher')}
        </Button>
      </form>
      {error && <div className="callout warning small">{t('Annuaire des radios injoignable : {e}', { e: error })}</div>}
      {list === null ? (
        <Spinner />
      ) : list.length ? (
        <div className="station-list">
          {list.map((s) => (
            <StationRow key={s.id} s={s} />
          ))}
        </div>
      ) : (
        !error && <div className="small faint">{t('Aucune station trouvée.')}</div>
      )}
      <div className="small faint">{t('Annuaire fourni par radio-browser.info.')}</div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Ambiances                                                           */
/* ------------------------------------------------------------------ */

const AMBIANCE_PRESETS: Omit<Ambiance, 'id'>[] = [
  { name: N_('Concentration'), activity: N_('Révisions et lecture de cours'), accent: '#22c3a6', visualizer: 'wave' },
  { name: N_('Lab de nuit'), activity: N_('Manipulations sur les VM'), accent: '#7c5cff', visualizer: 'bars' },
  { name: N_('Dépannage'), activity: N_('Administration et incidents'), accent: '#f97316', visualizer: 'circle' }
]

function AmbianceForm({ initial, onClose }: { initial: Ambiance; onClose: () => void }) {
  const t = useT()
  const { ambiances, saveAmbiances, playlists, favorites } = usePlayer()
  const [a, setA] = useState(initial)
  const isNew = !ambiances.some((x) => x.id === initial.id)
  const source = a.radio ? `radio:${a.radio.id}` : a.playlistId ? `pl:${a.playlistId}` : ''
  return (
    <Modal
      title={isNew ? t('Nouvelle ambiance') : t('Modifier l’ambiance')}
      icon={<Sparkles size={18} />}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t('Annuler')}
          </Button>
          <Button
            variant="primary"
            disabled={!a.name.trim()}
            onClick={() => {
              saveAmbiances(isNew ? [...ambiances, a] : ambiances.map((x) => (x.id === a.id ? a : x)))
              onClose()
            }}
          >
            {t('Enregistrer')}
          </Button>
        </>
      }
    >
      <div className="col" style={{ gap: 12 }}>
        <Field label={t('Nom')}>
          <input className="input" value={a.name} onChange={(e) => setA({ ...a, name: e.target.value })} autoFocus />
        </Field>
        <Field label={t('Activité')}>
          <input className="input" value={a.activity} onChange={(e) => setA({ ...a, activity: e.target.value })} placeholder={t('ex. Révisions, lab réseau…')} />
        </Field>
        <Field label={t('Couleur d’accent')}>
          <div className="row wrap" style={{ gap: 6 }}>
            {ACCENT_PRESETS.map((c) => (
              <button key={c} className={cx('color-swatch', c === a.accent && 'active')} style={{ background: c }} onClick={() => setA({ ...a, accent: c })} />
            ))}
          </div>
        </Field>
        <Field label={t('Visualiseur')}>
          <Segmented
            value={a.visualizer}
            onChange={(visualizer) => setA({ ...a, visualizer })}
            options={[
              { value: 'bars', label: t('Barres') },
              { value: 'wave', label: t('Onde') },
              { value: 'circle', label: t('Cercle') }
            ]}
          />
        </Field>
        <Field label={t('Musique')} hint={t('Une playlist ou une radio favorite à lancer avec l’ambiance.')}>
          <select
            className="select"
            value={source}
            onChange={(e) => {
              const v = e.target.value
              if (v.startsWith('radio:')) setA({ ...a, playlistId: undefined, radio: favorites.find((f) => f.id === v.slice(6)) })
              else if (v.startsWith('pl:')) setA({ ...a, radio: undefined, playlistId: v.slice(3) })
              else setA({ ...a, radio: undefined, playlistId: undefined })
            }}
          >
            <option value="">{t('Aucune')}</option>
            {playlists.length > 0 && (
              <optgroup label={t('Playlists')}>
                {playlists.map((p) => (
                  <option key={p.id} value={`pl:${p.id}`}>
                    {p.name}
                  </option>
                ))}
              </optgroup>
            )}
            {favorites.length > 0 && (
              <optgroup label={t('Radios favorites')}>
                {favorites.map((f) => (
                  <option key={f.id} value={`radio:${f.id}`}>
                    {f.name}
                  </option>
                ))}
              </optgroup>
            )}
          </select>
        </Field>
      </div>
    </Modal>
  )
}

function Ambiances() {
  const t = useT()
  const { ambiances, saveAmbiances, applyAmbiance, playlists } = usePlayer()
  const confirm = useSession((s) => s.confirm)
  const [edit, setEdit] = useState<Ambiance | null>(null)
  return (
    <div className="col" style={{ gap: 14 }}>
      <div className="small dim">{t('Une ambiance applique une couleur, un style de visualiseur et lance une musique adaptée à votre activité. Vous pouvez aussi la lier à un espace de travail.')}</div>
      <div className="ambiance-grid">
        {ambiances.map((a) => (
          <div key={a.id} className="ambiance-card" style={{ ['--amb' as string]: a.accent }}>
            <div className="row">
              <Sparkles size={18} style={{ color: a.accent }} />
              <strong className="grow ellipsis">{a.name}</strong>
              <IconButton size="sm" title={t('Modifier')} icon={<Pencil size={14} />} onClick={() => setEdit(a)} />
              <IconButton
                size="sm"
                title={t('Supprimer')}
                icon={<Trash2 size={14} />}
                onClick={async () => {
                  if (await confirm({ title: t('Supprimer l’ambiance « {name} » ?', { name: a.name }), message: t('La musique et les playlists associées sont conservées.'), danger: true }, true)) saveAmbiances(ambiances.filter((x) => x.id !== a.id))
                }}
              />
            </div>
            <div className="small dim">{a.activity}</div>
            <div className="small faint">{a.radio ? `📻 ${a.radio.name}` : a.playlistId ? `♫ ${playlists.find((p) => p.id === a.playlistId)?.name ?? '—'}` : t('Sans musique')}</div>
            <Button size="sm" variant="primary" icon={<Play size={13} />} onClick={() => applyAmbiance(a)}>
              {t('Appliquer')}
            </Button>
          </div>
        ))}
        <button className="ambiance-card new" onClick={() => setEdit({ id: uid(), name: '', activity: '', accent: ACCENT_PRESETS[0], visualizer: 'bars' })}>
          <Plus size={22} />
          {t('Nouvelle ambiance')}
        </button>
      </div>
      {AMBIANCE_PRESETS.some((p) => !ambiances.some((a) => a.name === t(p.name))) && (
        <div className="row wrap" style={{ gap: 8 }}>
          <span className="small faint">{t('Suggestions :')}</span>
          {AMBIANCE_PRESETS.filter((p) => !ambiances.some((a) => a.name === t(p.name))).map((p) => (
            <button key={p.name} className="chip" onClick={() => saveAmbiances([...ambiances, { ...p, id: uid(), name: t(p.name), activity: t(p.activity) }])}>
              <Plus size={12} /> {t(p.name)}
            </button>
          ))}
        </div>
      )}
      {edit && <AmbianceForm initial={edit} onClose={() => setEdit(null)} />}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Bibliothèque : dossiers et fichiers                                 */
/* ------------------------------------------------------------------ */

function Library() {
  const t = useT()
  const { settings, updateSettings, toast } = useSession()
  const { library, setLibrary } = usePlayer()
  const [scan, setScan] = useState<{ scanned: number; found: number; current?: string } | null>(null)
  const folders = settings.music.folders
  useEffect(() => api.on.musicScan((p) => setScan(p.done ? null : p)), [])
  const rescan = async (list: string[]): Promise<void> => {
    setScan({ scanned: 0, found: 0 })
    const res = await attempt(() => api.music.scan(list), t('Analyse impossible'))
    setScan(null)
    if (res) {
      setLibrary(res)
      toast('success', t('Bibliothèque à jour'), t('{n} titres', { n: res.length }))
    }
  }
  return (
    <div className="col" style={{ gap: 16 }}>
      <section className="card">
        <h3>
          <FolderPlus size={15} /> {t('Dossiers surveillés')}
        </h3>
        {folders.length === 0 && <div className="small faint" style={{ marginBottom: 10 }}>{t('Ajoutez les dossiers qui contiennent votre musique (MP3, FLAC, M4A, OGG, WAV, OPUS…).')}</div>}
        {folders.map((f) => (
          <div key={f} className="list-item">
            <FolderPlus size={16} className="dim" />
            <span className="grow mono small ellipsis">{f}</span>
            <IconButton
              size="sm"
              title={t('Retirer')}
              icon={<X size={14} />}
              onClick={() => {
                const next = folders.filter((x) => x !== f)
                updateSettings({ music: { ...settings.music, folders: next } })
                void rescan(next)
              }}
            />
          </div>
        ))}
        <div className="row wrap" style={{ marginTop: 12 }}>
          <Button
            variant="primary"
            icon={<FolderPlus size={15} />}
            onClick={async () => {
              const dir = await api.dialog.openFolder(t('Choisir un dossier de musique'))
              if (!dir || folders.includes(dir)) return
              const next = [...folders, dir]
              updateSettings({ music: { ...settings.music, folders: next } })
              void rescan(next)
            }}
          >
            {t('Ajouter un dossier')}
          </Button>
          <Button
            icon={<FilePlus2 size={15} />}
            onClick={async () => {
              const files = await api.dialog.openFiles({ title: t('Ajouter des fichiers audio'), multi: true, filters: [{ name: 'Audio', extensions: ['mp3', 'flac', 'm4a', 'aac', 'ogg', 'opus', 'wav', 'wma'] }] })
              if (!files.length) return
              const res = await attempt(() => api.music.addFiles(files), t('Ajout impossible'))
              if (res) setLibrary(res)
            }}
          >
            {t('Ajouter des fichiers')}
          </Button>
          <Button icon={<RefreshCw size={15} />} disabled={!folders.length || !!scan} onClick={() => void rescan(folders)}>
            {t('Réanalyser')}
          </Button>
        </div>
        {scan && (
          <div className="row small dim" style={{ marginTop: 12 }}>
            <Spinner /> {t('{s} fichiers analysés · {f} titres', { s: scan.scanned, f: scan.found })}
            <span className="faint ellipsis mono grow">{scan.current}</span>
          </div>
        )}
      </section>
      <div className="small faint">{t('{n} titres dans la bibliothèque. Les fichiers ne sont jamais modifiés ni déplacés.', { n: library.length })}</div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Visualiseur plein écran                                             */
/* ------------------------------------------------------------------ */

function FullscreenViz({ onClose }: { onClose: () => void }) {
  const t = useT()
  const p = usePlayer()
  const cur = p.current
  useEffect(() => {
    const k = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose()
      if (e.key === ' ') {
        e.preventDefault()
        p.toggle()
      }
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [onClose, p])
  return (
    <div className="viz-full" onDoubleClick={onClose}>
      <div className="viz-full-canvas">
        <Visualizer height={window.innerHeight * 0.62} />
      </div>
      <div className="viz-full-info">
        {cur?.kind === 'radio' ? <Cover radio={cur.station.favicon} size={84} /> : <Cover trackId={cur?.kind === 'track' ? cur.track.id : undefined} hasCover={cur?.kind === 'track' && cur.track.hasCover} size={84} />}
        <div style={{ minWidth: 0 }}>
          <div className="now-title ellipsis">{cur ? (cur.kind === 'radio' ? cur.station.name : cur.track.title) : t('Rien en lecture')}</div>
          <div className="dim ellipsis">{cur ? (cur.kind === 'radio' ? t('Radio en direct') : cur.track.artist) : ''}</div>
        </div>
      </div>
      <IconButton className="viz-full-close" title={t('Fermer (Échap)')} icon={<X size={18} />} onClick={onClose} />
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Module                                                              */
/* ------------------------------------------------------------------ */

export default function Music({ tab }: ModuleProps) {
  const t = useT()
  const lang = useLang()
  const p = usePlayer()
  const updateTab = useSession((s) => s.updateTab)
  const view = (tab.params?.view as View) || 'home'
  const [search, setSearch] = useState('')
  const [full, setFull] = useState(false)
  const go = (v: View): void => updateTab(tab.id, { params: { ...tab.params, view: v } })

  const tracks = useMemo(() => {
    const q = search.toLowerCase()
    return [...p.library].filter((x) => !q || `${x.title} ${x.artist} ${x.album} ${x.genre ?? ''}`.toLowerCase().includes(q)).sort((a, b) => a.artist.localeCompare(b.artist) || a.album.localeCompare(b.album) || (a.trackNo ?? 0) - (b.trackNo ?? 0))
  }, [p.library, search])

  const NAV: { id: View; label: string; icon: ReactNode; count?: number }[] = [
    { id: 'home', label: t('Accueil'), icon: <Home size={16} /> },
    { id: 'tracks', label: t('Titres'), icon: <Music2 size={16} />, count: p.library.length },
    { id: 'albums', label: t('Albums'), icon: <Disc3 size={16} /> },
    { id: 'artists', label: t('Artistes'), icon: <Mic2 size={16} /> },
    { id: 'playlists', label: t('Playlists'), icon: <ListMusic size={16} />, count: p.playlists.length },
    { id: 'radios', label: t('Webradios'), icon: <Radio size={16} /> },
    { id: 'favorites', label: t('Radios favorites'), icon: <Heart size={16} />, count: p.favorites.length },
    { id: 'history', label: t('Historique'), icon: <History size={16} /> },
    { id: 'ambiances', label: t('Ambiances'), icon: <Sparkles size={16} /> }
  ]
  const showSearch = ['tracks', 'albums', 'artists'].includes(view)

  return (
    <div className="page flush music-page">
      <aside className="music-nav">
        <div className="music-nav-title">{t('Musique')}</div>
        {NAV.map((n) => (
          <button key={n.id} className={cx('music-nav-item', view === n.id && 'active')} onClick={() => go(n.id)}>
            {n.icon}
            <span className="grow">{n.label}</span>
            {n.count ? <span className="faint small">{n.count}</span> : null}
          </button>
        ))}
        <div className="grow" />
        <button className={cx('music-nav-item', view === 'library' && 'active')} onClick={() => go('library')}>
          <FolderPlus size={16} />
          <span className="grow">{t('Gérer la bibliothèque')}</span>
        </button>
      </aside>
      <main className="music-main">
        <div className="page-head">
          <div>
            <h1>{NAV.find((n) => n.id === view)?.label ?? t('Bibliothèque')}</h1>
            {view === 'tracks' && <div className="sub">{t('{n} titres · double-cliquez pour écouter', { n: tracks.length })}</div>}
          </div>
          <div className="actions">
            {showSearch && (
              <div style={{ width: 260 }}>
                <SearchInput value={search} onChange={setSearch} placeholder={t('Titre, artiste, album…')} />
              </div>
            )}
            {view === 'tracks' && tracks.length > 0 && (
              <Button variant="primary" icon={<Play size={15} />} onClick={() => p.playTracks(tracks.map((x) => x.id))}>
                {t('Tout lire')}
              </Button>
            )}
          </div>
        </div>

        {!p.library.length && ['tracks', 'albums', 'artists', 'playlists'].includes(view) ? (
          <Empty
            icon={<Music2 size={26} />}
            title={t('Votre bibliothèque est vide')}
            text={t('Ajoutez un dossier de musique, ou écoutez une webradio.')}
            action={
              <Button variant="primary" icon={<FolderPlus size={15} />} onClick={() => go('library')}>
                {t('Ajouter de la musique')}
              </Button>
            }
          />
        ) : (
          <>
            {view === 'home' && <NowPlaying onFullscreen={() => setFull(true)} />}
            {view === 'tracks' && (
              <TrackList
                tracks={tracks}
                removeLabel={t('Retirer de la bibliothèque')}
                onRemove={async (tr) => {
                  const res = await attempt(() => api.music.remove([tr.id]), t('Suppression impossible'))
                  if (res) p.setLibrary(res)
                }}
              />
            )}
            {view === 'albums' && <Albums search={search} />}
            {view === 'artists' && <Artists search={search} />}
            {view === 'playlists' && <Playlists />}
            {view === 'radios' && <Radios />}
            {view === 'favorites' &&
              (p.favorites.length ? (
                <div className="station-list">
                  {p.favorites.map((s) => (
                    <StationRow key={s.id} s={s} />
                  ))}
                </div>
              ) : (
                <Empty icon={<Heart size={26} />} title={t('Aucune radio favorite')} text={t('Ajoutez des stations avec le cœur depuis les webradios.')} action={<Button onClick={() => go('radios')}>{t('Parcourir les webradios')}</Button>} />
              ))}
            {view === 'history' &&
              (p.history.length ? (
                <div className="card tight">
                  {p.history.map((h, i) => {
                    const tr = h.kind === 'track' ? p.library.find((x) => x.id === h.refId) : undefined
                    const st = h.kind === 'radio' ? p.favorites.find((x) => x.id === h.refId) : undefined
                    return (
                      <div key={i} className="list-item">
                        {tr ? <Cover trackId={tr.id} hasCover={tr.hasCover} size={34} /> : h.kind === 'radio' ? <Radio size={18} className="dim" style={{ margin: '0 8px' }} /> : <Music2 size={18} className="dim" style={{ margin: '0 8px' }} />}
                        <div className="grow" style={{ minWidth: 0 }}>
                          <div className="ellipsis">{h.title}</div>
                          <div className="ellipsis small faint">{h.artist}</div>
                        </div>
                        <span className="faint small">{timeAgo(h.playedAt, lang)}</span>
                        {(tr || st) && <IconButton size="sm" title={t('Écouter')} icon={<Play size={14} />} onClick={() => (tr ? p.playTracks([tr.id]) : st && p.playRadio(st))} />}
                      </div>
                    )
                  })}
                </div>
              ) : (
                <Empty icon={<History size={26} />} title={t('Historique vide')} text={t('Les titres et radios écoutés apparaîtront ici.')} />
              ))}
            {view === 'ambiances' && <Ambiances />}
            {view === 'library' && <Library />}
          </>
        )}
      </main>
      {full && <FullscreenViz onClose={() => setFull(false)} />}
    </div>
  )
}
