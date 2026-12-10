import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useBackClose } from '../lib/useBackClose'
import { useDiceRolls, type RollRow } from '../lib/diceRollSync'
import DiceRollFeed, { rollLine } from './DiceRollFeed'
import '../styles/dice-tray.css'

// 大家的擲骰：抽屜（歷史）＋ 最新一筆的小跑馬燈。
// RollsView 管「抽屜與跑馬燈的資料來源」：誰把擲骰紀錄傳進來都行（遊戲桌用 DiceRollsScope，小工具房間直接用 RollsView）；
// 跑馬燈（DiceTicker）放在 RollsView 裡面，點了開抽屜。
// DiceRollsScope 包住整個遊戲桌畫面，擲骰同步只訂閱一次；骰子分頁用 useRollsCtx() 寫入。

type Dr = ReturnType<typeof useDiceRolls>
const RollsCtx = createContext<Dr | null>(null)

export function useRollsCtx() {
  const c = useContext(RollsCtx)
  if (!c) throw new Error('DiceRollsScope missing')
  return c
}

type View = { rolls: RollRow[]; setOpen: (v: boolean) => void }
const ViewCtx = createContext<View | null>(null)

export function RollsView({
  rolls,
  error,
  canClear,
  onClear,
  high,
  children,
}: {
  rolls: RollRow[]
  error: string
  canClear: boolean
  onClear: () => void
  // 在比 1242 更高的視窗裡用（例如掃碼加入的視窗）
  high?: boolean
  children?: ReactNode
}) {
  const [open, setOpen] = useState(false)
  // 手機返回鍵先關抽屜
  useBackClose(() => setOpen(false), open)
  return (
    <ViewCtx.Provider value={{ rolls, setOpen }}>
      {children}
      {open &&
        createPortal(
          <div className={`drl-backdrop${high ? ' high' : ''}`} onClick={() => setOpen(false)}>
            <div className="drl-sheet" role="dialog" aria-label="大家的擲骰" onClick={(e) => e.stopPropagation()}>
              <div className="drl-head">
                <b>大家的擲骰</b>
                <button type="button" className="ui-iconbtn" aria-label="關閉" onClick={() => setOpen(false)}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                    <path d="M6 6l12 12M18 6L6 18" />
                  </svg>
                </button>
              </div>
              <div className="drl-body">
                <DiceRollFeed rolls={rolls} error={error} canClear={canClear} onClear={onClear} />
              </div>
            </div>
          </div>,
          document.body,
        )}
    </ViewCtx.Provider>
  )
}

export function DiceRollsScope({ tableId, isAdmin, children }: { tableId: string; isAdmin: boolean; children: ReactNode }) {
  const dr = useDiceRolls(tableId)
  return (
    <RollsCtx.Provider value={dr}>
      <RollsView rolls={dr.rolls} error={dr.error} canClear={isAdmin} onClear={() => void dr.clear()}>
        {children}
      </RollsView>
    </RollsCtx.Provider>
  )
}

const FRESH_MS = 15000 // 剛載入時，超過這個時間的舊結果不當成「新結果」
const SHOW_MS = 6000 // 新結果在跑馬燈停留多久

// 跑馬燈列出「所有組」的結果（和盅裡看到的一樣）；組數太多才收成「…共 N 組」
const TICKER_MAX = 6
function tickerText(x: RollRow): string {
  if (x.parts.length === 0) return `${x.who} 擲骰`
  const shown = x.parts
    .slice(0, TICKER_MAX)
    .map((p) => `${p.i} ${rollLine(p.r)}`)
    .join('　')
  const more = x.parts.length > TICKER_MAX ? `…共 ${x.parts.length} 組` : ''
  return `${x.who} 擲出 ${shown}${more}`
}

export function DiceTicker() {
  const view = useContext(ViewCtx)
  if (!view) throw new Error('RollsView missing')
  const { rolls, setOpen } = view
  const top = rolls[0]
  const seen = useRef<string | null>(null)
  const [freshId, setFreshId] = useState<string | null>(null)
  const topId = top?.id ?? null
  const topAt = top?.at ?? 0

  useEffect(() => {
    if (topId === null || seen.current === topId) return
    const firstLoad = seen.current === null
    seen.current = topId
    if (firstLoad && Date.now() - topAt > FRESH_MS) return
    setFreshId(topId)
    const t = window.setTimeout(() => setFreshId(null), SHOW_MS)
    return () => window.clearTimeout(t)
  }, [topId, topAt])

  if (!top) return null
  // 〔規則 194，防殘影〕新結果進來的那一次重畫，freshId 還是舊值（要等 effect 才更新），以前這一格會先閃出「🎲 擲骰紀錄 ▲」或舊畫面，下一格才換成新結果。
  // 這裡在重畫當下就判斷：這筆還沒看過、而且不是「剛載入時就很舊的紀錄」，直接當新結果顯示。
  const unseen = seen.current !== top.id && !(seen.current === null && Date.now() - topAt > FRESH_MS)
  const fresh = freshId === top.id || unseen
  return (
    <button type="button" className={`drl-ticker${fresh ? ' fresh' : ''}`} aria-label="開啟大家的擲骰" onClick={() => setOpen(true)}>
      {fresh ? (
        <span key={top.id} className="drl-line">
          {tickerText(top)}
        </span>
      ) : (
        <span className="drl-idle">🎲 擲骰紀錄 ▲</span>
      )}
    </button>
  )
}
