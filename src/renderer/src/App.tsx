import { useEffect, useState } from 'react'
import type { Profile, Tab } from '@shared/types'
import { api } from './lib/api'
import { Login } from './components/Login'
import { DetachedShell, Shell } from './components/Shell'
import { Spinner } from './components/ui'
import { useSession } from './stores/session'
import { usePlayer } from './stores/player'
import { useVms } from './stores/vms'
import { useNetwork } from './stores/network'
import { startAutomations, stopAutomations } from './modules/automation/engine'
import { tr } from './lib/i18n'

function hexToRgb(hex: string): string {
  const m = /^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(hex)
  return m ? `${parseInt(m[1], 16)}, ${parseInt(m[2], 16)}, ${parseInt(m[3], 16)}` : '124, 92, 255'
}

/** Applique thème, couleur d'accent, effets et taille de police. */
function useThemeEffect(): void {
  const s = useSession((st) => st.settings)
  useEffect(() => {
    const el = document.documentElement
    el.dataset.theme = s.theme
    el.dataset.glass = String(s.glass)
    el.dataset.anim = s.animations
    el.lang = s.language
    api.window.language(s.language)
    el.style.setProperty('--accent', s.accent)
    el.style.setProperty('--accent-rgb', hexToRgb(s.accent))
    el.style.setProperty('--font-scale', String(s.fontScale))
  }, [s.theme, s.glass, s.animations, s.accent, s.fontScale, s.language])
}

const detachedTab = ((): Tab | null => {
  const m = /detached=([^&]+)/.exec(location.hash)
  if (!m) return null
  try {
    return JSON.parse(decodeURIComponent(m[1])) as Tab
  } catch {
    return null
  }
})()

export function App() {
  const { ready, profile, bootstrap, locked, notify, updateSettings } = useSession()
  const [checking, setChecking] = useState(true)
  useThemeEffect()

  const start = async (p: Profile, lang?: 'fr' | 'en'): Promise<void> => {
    await bootstrap(p)
    if (lang && !detachedTab) updateSettings({ language: lang })
    void usePlayer.getState().load()
    void useVms.getState().refresh()
    void useNetwork.getState().load()
    if (!detachedTab) void startAutomations()
  }

  useEffect(() => {
    api.auth
      .current()
      .then((p) => (p ? start(p) : undefined))
      .finally(() => setChecking(false))
    const offLock = api.on.locked(() => {
      stopAutomations()
      usePlayer.getState().stop()
      locked()
    })
    const offNotify = api.on.notify((n) => {
      if (!detachedTab) notify(n.level, n.title, n.message, n.source as never)
    })
    // Le processus principal a déjà enregistré l'heure de sauvegarde : on met seulement l'état local à jour,
    // pour que la prochaine sauvegarde des paramètres par l'interface ne l'écrase pas.
    const offBackup = api.on.backupDone((b) =>
      useSession.setState((st) => ({ settings: { ...st.settings, backup: { ...st.settings.backup, lastBackupAt: b.createdAt } } }))
    )
    return () => {
      offLock()
      offNotify()
      offBackup()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Rafraîchissement périodique des machines et des métriques de l'hôte.
  useEffect(() => {
    if (!ready) return
    const a = setInterval(() => void useVms.getState().refresh(), 5000)
    const b = setInterval(() => void useVms.getState().refreshHost(), 2000)
    void useVms.getState().refreshHost()
    return () => {
      clearInterval(a)
      clearInterval(b)
    }
  }, [ready])

  if (checking) {
    return (
      <div className="login">
        <Spinner />
      </div>
    )
  }
  if (!profile || !ready) {
    if (detachedTab) {
      return (
        <div className="login">
          <div className="dim">{tr('Session verrouillée — fermez cette fenêtre.')}</div>
        </div>
      )
    }
    return <Login onLogin={(p, lang) => void start(p, lang)} />
  }
  return detachedTab ? <DetachedShell tab={detachedTab} /> : <Shell />
}
