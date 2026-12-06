import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, Brain, Layers, Pencil, Plus, RotateCcw, Trash2, Trophy } from 'lucide-react'
import { isDue, LEITNER_DAYS, reviewCard, type ReviewGrade } from '@shared/academy'
import type { Flashcard } from '@shared/types'
import { useLang, useT } from '../../lib/i18n'
import { cx } from '../../lib/util'
import { useAcademy } from '../../stores/academy'
import { useSession } from '../../stores/session'
import { Badge, Button, Empty, IconButton, Meter } from '../../components/ui'
import { Markdown } from './Markdown'
import { CardEditor } from './CourseView'

export function Flashcards() {
  const t = useT()
  const lang = useLang()
  const { cards, saveCards } = useAcademy()
  const confirm = useSession((s) => s.confirm)
  const [review, setReview] = useState<string | null>(null) // nom du paquet, ou '*' pour tous
  const [editing, setEditing] = useState<Flashcard | 'new' | null>(null)
  const [deckFilter, setDeckFilter] = useState<string>('')
  const now = Date.now()

  const decks = useMemo(() => {
    const m = new Map<string, { total: number; due: number; mastered: number }>()
    for (const c of cards) {
      const d = m.get(c.deck) ?? { total: 0, due: 0, mastered: 0 }
      d.total++
      if (isDue(c, now)) d.due++
      if (c.box >= LEITNER_DAYS.length) d.mastered++
      m.set(c.deck, d)
    }
    return [...m.entries()].sort((a, b) => b[1].due - a[1].due || a[0].localeCompare(b[0]))
  }, [cards, now])

  if (review) return <Review deck={review} onExit={() => setReview(null)} />

  const totalDue = cards.filter((c) => isDue(c, now)).length
  const listed = cards.filter((c) => !deckFilter || c.deck === deckFilter)
  const dueLabel = (c: Flashcard): string => {
    if (isDue(c, now)) return t('à réviser')
    const days = Math.ceil((c.dueAt - now) / 86_400_000)
    return lang === 'fr' ? `dans ${days} j` : `in ${days} d`
  }

  return (
    <div className="anim-in">
      <div className="page-head">
        <div>
          <h1>{t('Révisions')}</h1>
          <div className="sub">{t('Fiches de révision avec répétition espacée (système de Leitner, 5 boîtes).')}</div>
        </div>
        <div className="actions">
          <Button icon={<Plus size={14} />} onClick={() => setEditing('new')}>
            {t('Nouvelle fiche')}
          </Button>
          <Button variant="primary" icon={<Brain size={14} />} disabled={!totalDue} onClick={() => setReview('*')}>
            {totalDue ? t('Réviser maintenant ({n})', { n: totalDue }) : t('Rien à réviser')}
          </Button>
        </div>
      </div>

      {!cards.length ? (
        <Empty
          icon={<Layers size={30} />}
          title={t('Aucune fiche')}
          text={t('Créez des fiches depuis un chapitre (bouton « Fiche de révision ») ou ici. Chaque bonne réponse espace la prochaine révision : 1, 3, 7 puis 14 jours.')}
          action={
            <Button variant="primary" icon={<Plus size={14} />} onClick={() => setEditing('new')}>
              {t('Créer une fiche')}
            </Button>
          }
        />
      ) : (
        <>
          <div className="ac-decks">
            {decks.map(([name, d]) => (
              <div key={name} className={cx('ac-deck', deckFilter === name && 'active')} onClick={() => setDeckFilter(deckFilter === name ? '' : name)}>
                <div className="row">
                  <Layers size={16} className="accent" />
                  <strong className="grow ellipsis" title={name}>
                    {name}
                  </strong>
                  {d.due > 0 && <Badge tone="accent">{d.due}</Badge>}
                </div>
                <div className="small faint">
                  {t('{n} fiches', { n: d.total })} · {t('{n} maîtrisées', { n: d.mastered })}
                </div>
                <Meter progress value={d.mastered} max={d.total} />
                <Button
                  size="sm"
                  variant={d.due ? 'primary' : 'ghost'}
                  disabled={!d.due}
                  onClick={(e) => {
                    e.stopPropagation()
                    setReview(name)
                  }}
                >
                  {d.due ? t('Réviser') : t('À jour')}
                </Button>
              </div>
            ))}
          </div>

          <div className="card" style={{ marginTop: 18, padding: 0 }}>
            <table className="table">
              <thead>
                <tr>
                  <th>{t('Question')}</th>
                  <th>{t('Paquet')}</th>
                  <th style={{ width: 120 }}>{t('Boîte')}</th>
                  <th style={{ width: 110 }}>{t('Prochaine')}</th>
                  <th style={{ width: 80 }} />
                </tr>
              </thead>
              <tbody>
                {listed.map((c) => (
                  <tr key={c.id}>
                    <td className="ellipsis" style={{ maxWidth: 420 }}>
                      {c.front}
                    </td>
                    <td className="dim small">{c.deck}</td>
                    <td>
                      <span className="ac-boxes">
                        {LEITNER_DAYS.map((_, i) => (
                          <i key={i} className={i < c.box ? 'on' : ''} />
                        ))}
                      </span>
                    </td>
                    <td className={cx('small', isDue(c, now) ? 'accent' : 'faint')}>{dueLabel(c)}</td>
                    <td>
                      <div className="row" style={{ gap: 2, justifyContent: 'flex-end' }}>
                        <IconButton size="sm" title={t('Modifier')} icon={<Pencil size={13} />} onClick={() => setEditing(c)} />
                        <IconButton
                          size="sm"
                          title={t('Supprimer')}
                          icon={<Trash2 size={13} />}
                          onClick={async () => {
                            if (await confirm({ title: t('Supprimer cette fiche ?'), message: c.front, danger: true, confirmLabel: t('Supprimer') })) saveCards(cards.filter((x) => x.id !== c.id))
                          }}
                        />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      {editing && <CardEditor deck={deckFilter || decks[0]?.[0] || t('Général')} card={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
    </div>
  )
}

function Review({ deck, onExit }: { deck: string; onExit: () => void }) {
  const t = useT()
  const { cards, saveCards } = useAcademy()
  // La file est figée au démarrage ; les fiches ratées y sont remises à la fin.
  const [queue, setQueue] = useState<string[]>(() =>
    cards
      .filter((c) => (deck === '*' || c.deck === deck) && isDue(c))
      .sort((a, b) => a.box - b.box || a.dueAt - b.dueAt)
      .map((c) => c.id)
  )
  const [total] = useState(queue.length)
  const [flipped, setFlipped] = useState(false)
  const [stats, setStats] = useState({ good: 0, hard: 0, again: 0 })
  const card = cards.find((c) => c.id === queue[0])

  const grade = (g: ReviewGrade): void => {
    if (!card) return
    const list = useAcademy.getState().cards
    saveCards(list.map((c) => (c.id === card.id ? reviewCard(c, g) : c)))
    setStats((s) => ({ ...s, [g]: s[g] + 1 }))
    setQueue((q) => (g === 'again' ? [...q.slice(1), q[0]] : q.slice(1)))
    setFlipped(false)
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if ((e.target as HTMLElement).closest('input, textarea')) return
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault()
        setFlipped(true)
      } else if (flipped && e.key === '1') grade('again')
      else if (flipped && e.key === '2') grade('hard')
      else if (flipped && e.key === '3') grade('good')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const doneCount = total - queue.length
  return (
    <div className="ac-review anim-in">
      <div className="row">
        <Button size="sm" variant="ghost" icon={<ArrowLeft size={14} />} onClick={onExit}>
          {t('Terminer')}
        </Button>
        <span className="grow dim small" style={{ textAlign: 'center' }}>
          {deck === '*' ? t('Toutes les fiches') : deck}
        </span>
        <span className="small faint mono">
          {Math.min(doneCount + 1, total)} / {total}
        </span>
      </div>
      <Meter progress value={doneCount} max={total || 1} />

      {!card ? (
        <div className="ac-review-done">
          <Trophy size={40} />
          <h2>{t('Session terminée !')}</h2>
          <div className="row" style={{ gap: 18 }}>
            <span className="lvl-success">{t('{n} sues', { n: stats.good })}</span>
            <span className="lvl-warning">{t('{n} difficiles', { n: stats.hard })}</span>
            <span className="lvl-error">{t('{n} à revoir', { n: stats.again })}</span>
          </div>
          <Button variant="primary" onClick={onExit}>
            {t('Retour aux paquets')}
          </Button>
        </div>
      ) : (
        <>
          <div className={cx('ac-flash', flipped && 'flipped')} onClick={() => setFlipped(true)}>
            <div className="ac-flash-deck">
              <Layers size={12} /> {card.deck} · {t('boîte {n}', { n: card.box })}
            </div>
            <div className="ac-flash-front">{card.front}</div>
            {flipped ? (
              <div className="ac-flash-back">
                <Markdown source={card.back} compact />
              </div>
            ) : (
              <div className="ac-flash-hint">{t('Cliquez ou appuyez sur Espace pour voir la réponse')}</div>
            )}
          </div>
          {flipped && (
            <div className="ac-grade">
              <button className="again" onClick={() => grade('again')}>
                <RotateCcw size={15} />
                {t('À revoir')}
                <kbd>1</kbd>
              </button>
              <button className="hard" onClick={() => grade('hard')}>
                {t('Difficile')}
                <kbd>2</kbd>
              </button>
              <button className="good" onClick={() => grade('good')}>
                {t('Je savais')}
                <kbd>3</kbd>
              </button>
            </div>
          )}
        </>
      )}
    </div>
  )
}
