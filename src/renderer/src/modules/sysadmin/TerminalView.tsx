import { useEffect, useRef, useState } from 'react'
import { Terminal } from '@xterm/xterm'
import { FitAddon } from '@xterm/addon-fit'
import '@xterm/xterm/css/xterm.css'
import { RefreshCw, ShieldAlert } from 'lucide-react'
import type { ServerEntry } from '@shared/types'
import { api, ApiError } from '../../lib/api'
import { useT } from '../../lib/i18n'
import { useSession } from '../../stores/session'
import { Button, Callout, Spinner } from '../../components/ui'

function termTheme(): Record<string, string> {
  const css = getComputedStyle(document.documentElement)
  const light = css.colorScheme === 'light' || document.documentElement.dataset.theme === 'daylight'
  return {
    background: light ? '#fbfcff' : '#07090f',
    foreground: light ? '#1b2234' : '#dfe3f0',
    cursor: css.getPropertyValue('--accent').trim() || '#7c5cff',
    selectionBackground: 'rgba(124,92,255,0.35)',
    black: '#1b1e2b',
    blue: '#5ea2ff',
    cyan: '#4fd6e3',
    green: '#3ddc97',
    magenta: '#c792ea',
    red: '#ff6b81',
    white: '#e6e8f0',
    yellow: '#ffcb6b'
  }
}

/** Terminal SSH interactif (xterm.js) relié à une session ssh2 du processus principal. */
export function TerminalView({ server, active }: { server: ServerEntry; active: boolean }) {
  const t = useT()
  const ref = useRef<HTMLDivElement>(null)
  const termRef = useRef<Terminal | null>(null)
  const fitRef = useRef<FitAddon | null>(null)
  const sessionRef = useRef<string | null>(null)
  const [state, setState] = useState<'connecting' | 'open' | 'closed' | 'error'>('connecting')
  const [error, setError] = useState<{ message: string; fingerprint?: string } | null>(null)
  const [attempt, setAttempt] = useState(0)
  const theme = useSession((s) => s.settings.theme)

  useEffect(() => {
    if (!ref.current) return
    const term = new Terminal({
      fontFamily: "'Cascadia Code', 'Cascadia Mono', Consolas, monospace",
      fontSize: 13.5,
      cursorBlink: true,
      allowProposedApi: false,
      scrollback: 5000,
      theme: termTheme()
    })
    const fit = new FitAddon()
    term.loadAddon(fit)
    term.open(ref.current)
    termRef.current = term
    fitRef.current = fit
    try {
      fit.fit()
    } catch {
      /* pas encore visible */
    }
    let alive = true
    setState('connecting')
    setError(null)
    term.writeln(`\x1b[2m${t('Connexion à {host}…', { host: `${server.username}@${server.host}:${server.sshPort}` })}\x1b[0m`)

    const offData = api.on.sshData((id, data) => id === sessionRef.current && term.write(data))
    const offClosed = api.on.sshClosed((id, reason) => {
      if (id !== sessionRef.current) return
      sessionRef.current = null
      term.writeln(`\r\n\x1b[33m● ${reason ?? t('Session terminée')}\x1b[0m`)
      setState('closed')
    })
    term.onData((d) => sessionRef.current && void api.ssh.write(sessionRef.current, d))
    term.onResize(({ cols, rows }) => sessionRef.current && void api.ssh.resize(sessionRef.current, cols, rows))
    // Copier/coller : Ctrl+Maj+C / Ctrl+Maj+V
    term.attachCustomKeyEventHandler((e) => {
      if (e.type === 'keydown' && e.ctrlKey && e.shiftKey && e.code === 'KeyC') {
        void navigator.clipboard.writeText(term.getSelection())
        return false
      }
      if (e.type === 'keydown' && e.ctrlKey && e.shiftKey && e.code === 'KeyV') {
        void navigator.clipboard.readText().then((txt) => sessionRef.current && void api.ssh.write(sessionRef.current, txt))
        return false
      }
      return true
    })

    api.ssh
      .open(server.id, term.cols, term.rows)
      .then((id) => {
        if (!alive) {
          void api.ssh.close(id)
          return
        }
        sessionRef.current = id
        setState('open')
        term.focus()
      })
      .catch((e: ApiError) => {
        if (!alive) return
        const [message, fingerprint] = e.message.split('|')
        setError({ message, fingerprint: e.code === 'HOSTKEY_MISMATCH' ? fingerprint : undefined })
        term.writeln(`\r\n\x1b[31m✖ ${message}\x1b[0m`)
        setState('error')
      })

    const ro = new ResizeObserver(() => {
      try {
        fit.fit()
      } catch {
        /* masqué */
      }
    })
    ro.observe(ref.current)

    return () => {
      alive = false
      ro.disconnect()
      offData()
      offClosed()
      if (sessionRef.current) void api.ssh.close(sessionRef.current)
      sessionRef.current = null
      term.dispose()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [server.id, server.host, server.sshPort, server.username, attempt])

  useEffect(() => {
    if (termRef.current) termRef.current.options.theme = termTheme()
  }, [theme])

  useEffect(() => {
    if (active) {
      setTimeout(() => {
        try {
          fitRef.current?.fit()
        } catch {
          /* ignoré */
        }
        termRef.current?.focus()
      }, 50)
    }
  }, [active])

  return (
    <div className="term-wrap">
      {error?.fingerprint && (
        <Callout tone="danger" icon={<ShieldAlert size={17} className="lvl-error" />}>
          <div>{error.message}</div>
          <Button
            size="sm"
            variant="danger"
            style={{ marginTop: 8 }}
            onClick={async () => {
              await api.ssh.trust(server.id, error.fingerprint!)
              setAttempt((a) => a + 1)
            }}
          >
            {t('Faire confiance à la nouvelle clé et se reconnecter')}
          </Button>
        </Callout>
      )}
      <div className="term-status">
        {state === 'connecting' && <Spinner />}
        <span className={`dot ${state === 'open' ? 'up' : state === 'connecting' ? 'paused' : 'down'}`} />
        <span className="small dim">
          {state === 'open' ? t('Connecté') : state === 'connecting' ? t('Connexion…') : state === 'closed' ? t('Déconnecté') : t('Échec de connexion')}
        </span>
        <span className="faint small mono">
          {server.username}@{server.host}
        </span>
        <div className="grow" />
        <span className="faint small">{t('Copier : Ctrl+Maj+C · Coller : Ctrl+Maj+V')}</span>
        {(state === 'closed' || state === 'error') && (
          <Button size="sm" icon={<RefreshCw size={13} />} onClick={() => setAttempt((a) => a + 1)}>
            {t('Reconnecter')}
          </Button>
        )}
      </div>
      <div className="term" ref={ref} />
    </div>
  )
}
