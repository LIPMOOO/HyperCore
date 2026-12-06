import { useEffect, useState } from 'react'
import { ArrowLeft, ArrowRight, Lock, Plus, Trash2, UserRound } from 'lucide-react'
import type { Profile } from '@shared/types'
import { ACCENT_PRESETS } from '@shared/defaults'
import { api } from '../lib/api'
import { translate } from '@shared/i18n'
import { cx } from '../lib/util'
import { Button, Field } from './ui'

export function Login({ onLogin }: { onLogin: (p: Profile, lang: 'fr' | 'en') => void }) {
  const [profiles, setProfiles] = useState<Profile[] | null>(null)
  const [selected, setSelected] = useState<Profile | null>(null)
  const [mode, setMode] = useState<'pick' | 'create' | 'delete'>('pick')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [name, setName] = useState('')
  const [color, setColor] = useState(ACCENT_PRESETS[0])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [lang, setLang] = useState<'fr' | 'en'>(() => (localStorage.getItem('hc-lang') as 'fr' | 'en') || (navigator.language.startsWith('fr') ? 'fr' : 'en'))
  const t = (s: string, v?: Record<string, string | number>): string => translate(lang, s, v)

  const load = async (): Promise<void> => {
    const list = await api.auth.list()
    setProfiles(list)
    if (list.length === 0) setMode('create')
    else setSelected((cur) => list.find((p) => p.id === cur?.id) ?? list[0])
  }

  useEffect(() => {
    void load()
  }, [])

  useEffect(() => {
    localStorage.setItem('hc-lang', lang)
    api.window.language(lang)
  }, [lang])

  const submit = async (): Promise<void> => {
    setError('')
    setBusy(true)
    try {
      if (mode === 'create') {
        if (password !== confirm) throw new Error(t('Les mots de passe ne correspondent pas'))
        const p = await api.auth.create(name, password, color)
        const logged = await api.auth.login(p.id, password)
        onLogin(logged, lang)
      } else if (mode === 'delete' && selected) {
        await api.auth.remove(selected.id, password)
        setPassword('')
        setMode('pick')
        await load()
      } else if (selected) {
        onLogin(await api.auth.login(selected.id, password), lang)
      }
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="login">
      <div className="titlebar" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 'var(--titlebar-h)', background: 'transparent', border: 'none' }}>
        <div className="spacer" />
        <div className="win-controls">
          <button onClick={() => api.window.minimize()} aria-label="minimize">
            <svg width="10" height="10">
              <path d="M0 5h10" stroke="currentColor" />
            </svg>
          </button>
          <button className="close" onClick={() => api.window.close()} aria-label="close">
            <svg width="10" height="10">
              <path d="M0 0l10 10M10 0L0 10" stroke="currentColor" />
            </svg>
          </button>
        </div>
      </div>
      <div className="glow" />
      <form
        className="login-card col"
        style={{ gap: 16 }}
        onSubmit={(e) => {
          e.preventDefault()
          void submit()
        }}
      >
        <div className="row">
          <div className="logo" style={{ width: 40, height: 40, borderRadius: 12 }} />
          <div className="grow" />
          <div className="segmented">
            {(['fr', 'en'] as const).map((l) => (
              <button type="button" key={l} className={cx(lang === l && 'active')} onClick={() => setLang(l)}>
                {l.toUpperCase()}
              </button>
            ))}
          </div>
        </div>
        <div>
          <h1>HYPERCORE</h1>
          <div className="dim">{mode === 'create' ? t('Créez votre profil local pour commencer') : t('Centre de gestion informatique personnel')}</div>
        </div>

        {mode === 'create' ? (
          <>
            <Field label={t('Nom du profil')}>
              <input className="input" autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder={t('ex. Admin, Lab, Perso…')} />
            </Field>
            <Field label={t('Couleur')}>
              <div className="row wrap" style={{ gap: 6 }}>
                {ACCENT_PRESETS.map((c) => (
                  <button type="button" key={c} className={cx('color-swatch', c === color && 'active')} style={{ background: c }} onClick={() => setColor(c)} />
                ))}
              </div>
            </Field>
            <Field label={t('Mot de passe')} hint={t('Il protège l’accès à l’application et chiffre vos identifiants. Il ne peut pas être récupéré.')}>
              <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
            </Field>
            <Field label={t('Confirmer le mot de passe')}>
              <input className="input" type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
            </Field>
          </>
        ) : (
          <>
            <div className="col" style={{ gap: 6, maxHeight: 220, overflow: 'auto' }}>
              {profiles?.map((p) => (
                <button type="button" key={p.id} className={cx('profile-pick', selected?.id === p.id && 'active')} onClick={() => setSelected(p)}>
                  <div className="avatar" style={{ background: p.color }}>
                    {p.name.slice(0, 1).toUpperCase()}
                  </div>
                  <div className="grow">
                    <div style={{ fontWeight: 600 }}>{p.name}</div>
                    <div className="faint small">{t('Profil local')}</div>
                  </div>
                  <UserRound size={16} className="faint" />
                </button>
              ))}
            </div>
            {mode === 'delete' && (
              <div className="callout danger small">{t('Le profil « {name} » et toutes ses données seront supprimés définitivement.', { name: selected?.name ?? '' })}</div>
            )}
            <Field label={mode === 'delete' ? t('Mot de passe du profil à supprimer') : t('Mot de passe')}>
              <input className="input" type="password" autoFocus value={password} onChange={(e) => setPassword(e.target.value)} />
            </Field>
          </>
        )}

        {error && <div className="error-text">{error}</div>}

        <Button
          variant={mode === 'delete' ? 'danger-solid' : 'primary'}
          type="submit"
          loading={busy}
          disabled={!password || (mode === 'create' && !name)}
          icon={mode === 'delete' ? <Trash2 size={16} /> : mode === 'create' ? <Plus size={16} /> : <Lock size={16} />}
          style={{ height: 40 }}
        >
          {mode === 'create' ? t('Créer et ouvrir') : mode === 'delete' ? t('Supprimer le profil') : t('Déverrouiller')}
          {mode === 'pick' && <ArrowRight size={16} />}
        </Button>

        <div className="row" style={{ justifyContent: 'space-between' }}>
          {mode === 'pick' ? (
            <>
              <Button type="button" variant="ghost" size="sm" icon={<Plus size={14} />} onClick={() => (setMode('create'), setError(''), setPassword(''))}>
                {t('Nouveau profil')}
              </Button>
              {selected && (
                <Button type="button" variant="ghost" size="sm" className="danger" icon={<Trash2 size={14} />} onClick={() => (setMode('delete'), setError(''), setPassword(''))}>
                  {t('Supprimer')}
                </Button>
              )}
            </>
          ) : (
            profiles &&
            profiles.length > 0 && (
              <Button type="button" variant="ghost" size="sm" icon={<ArrowLeft size={14} />} onClick={() => (setMode('pick'), setError(''), setPassword(''))}>
                {t('Retour')}
              </Button>
            )
          )}
        </div>
      </form>
    </div>
  )
}
