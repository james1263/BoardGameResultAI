import { useEffect, useRef, useState } from 'react'
import { summarize } from '../lib/gameTable'
import { KEEP_ROLLS, type RollRow } from '../lib/diceRollSync'
import '../styles/dice-feed.css'

// 遊戲桌骰子分頁下方：這桌最近 5 筆擲骰結果（大家同步看到），管理者可清除

function timeText(at: number): string {
  return new Date(at).toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit', hour12: false })
}

export default function DiceRollFeed({
  rolls,
  error,
  canClear,
  onClear,
}: {
  rolls: RollRow[]
  error: string
  canClear: boolean
  onClear: () => void
}) {
  const [armed, setArmed] = useState(false)
  const timer = useRef<number | null>(null)

  useEffect(
    () => () => {
      if (timer.current !== null) window.clearTimeout(timer.current)
    },
    [],
  )

  function pressClear() {
    if (!armed) {
      setArmed(true)
      timer.current = window.setTimeout(() => setArmed(false), 3000)
      return
    }
    if (timer.current !== null) window.clearTimeout(timer.current)
    setArmed(false)
    onClear()
  }

  if (rolls.length === 0 && !error) return null

  return (
    <div className="dtf-root">
      <div className="dtf-head">
        <b>大家的擲骰（最近 {KEEP_ROLLS} 筆）</b>
        {canClear && rolls.length > 0 && (
          <button
            type="button"
            className={`dtf-clear${armed ? ' armed' : ''}`}
            aria-label={armed ? '再按一次，清除紀錄' : '清除紀錄'}
            onClick={pressClear}
          >
            {armed ? (
              '再按一次'
            ) : (
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" />
              </svg>
            )}
          </button>
        )}
      </div>
      {error && <p className="dtf-err">{error}</p>}
      <ul className="dtf-list">
        {rolls.map((x) => (
          <li key={x.id}>
            <p className="dtf-who">
              <b>{x.who}</b>
              <span>{timeText(x.at)}</span>
            </p>
            {x.parts.map((p, i) => (
              <p key={i} className="dtf-part">
                <span aria-hidden="true">{p.i}</span> {p.n}：{summarize(p.r)}
              </p>
            ))}
          </li>
        ))}
      </ul>
    </div>
  )
}
