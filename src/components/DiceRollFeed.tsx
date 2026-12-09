import { useEffect, useRef, useState } from 'react'
import { KEEP_ROLLS, type RollRow } from '../lib/diceRollSync'

// 一組骰子的結果：同一面放一起（×幾顆），數字由大到小，文字面照出現順序
export function rollLine(r: string[]): string {
  const count = new Map<string, number>()
  for (const x of r) count.set(x, (count.get(x) ?? 0) + 1)
  const labels = [...count.keys()]
  if (labels.every((l) => /^-?\d+(\.\d+)?$/.test(l))) labels.sort((a, b) => Number(b) - Number(a))
  return labels.map((l) => ((count.get(l) ?? 0) > 1 ? `${l}×${count.get(l)}` : l)).join('、')
}

// 大家的擲骰抽屜裡的清單：最新的在最上面，管理者可清除（再按一次才清）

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

  return (
    <div className="drl-list-wrap">
      <div className="drl-sub">
        <span>最近 {KEEP_ROLLS} 筆，最新在最上面</span>
        {canClear && rolls.length > 0 && (
          <button type="button" className={`drl-clear${armed ? ' armed' : ''}`} aria-label={armed ? '再按一次，清除紀錄' : '清除紀錄'} onClick={pressClear}>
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
      {error && <p className="drl-err">{error}</p>}
      {rolls.length === 0 && !error && <p className="drl-empty">還沒有人擲骰。</p>}
      <ul className="drl-list">
        {rolls.map((x) => (
          <li key={x.id}>
            <p className="drl-who">
              <b>{x.who}</b>
              <span>{timeText(x.at)}</span>
            </p>
            {x.parts.map((p, i) => (
              <p key={i} className="drl-part">
                <span aria-hidden="true">{p.i}</span> {p.n}：{rollLine(p.r)}
              </p>
            ))}
          </li>
        ))}
      </ul>
    </div>
  )
}
