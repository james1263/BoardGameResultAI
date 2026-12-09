import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import IconView from './IconView'
import { PLAYER_COLORS } from './ScoreRace'
import { cellValue, clampValue, linkedResource, type GameTableData, type TablePlayer } from '../lib/gameTable'
import { fmt } from '../lib/scoreSheet'
import { missingIds, revealedTotal, showViz, useTvStatus, useUnseen } from '../lib/scoreReveal'
import { useBackClose } from '../lib/useBackClose'
import '../styles/score-sheet.css'
import '../styles/score-paper.css'

// 聚會房間的計分紙：左邊一欄是計分項目（圖示、＋／－），右邊每位玩家一欄。
// 「你」的那一欄固定在最左邊、放大；其他人縮小到剛好放 3 位數；其他人依總分由高到低排，分數一變就滑動換位。
// 只有自己那一欄能輸入（管理者可以改所有人）；電腦按 Enter 跳到下一項，手機鍵盤上方有「上一格｜下一格｜完成」。
// 〔使用者決定 2026-12-08〕背景像一張計分紙；排序、放大、Enter、上一格／下一格都照此。
// 〔使用者決定 2026-12-08〕打字中不送出分數：按 Enter、「下一格」、「完成」或離開輸入框才存，賽馬與折線圖才開始動。
// 〔使用者決定 2026-12-08〕沒主動填數字就離開，格子維持原狀（不會變 0）；某一項目所有人都填完才揭曉，揭曉前別人的格子顯示「?」；
// 只剩一人沒填時，在那個人的格子上顯示 ⏳；管理者可以幫忙填。

const AUTO_RE = /^(項目|資源)\d+$/
const TINTS = ['#ffd9a8', '#c9e7b5', '#bfe0f5', '#f2c6e0', '#fff0a6', '#d6cdf5']

function ScoreCell({
  value,
  size,
  hidden,
  label,
  reg,
  onFocusCell,
  onCommit,
  onEnter,
}: {
  value: number | undefined
  size: 'big' | 'mid' | 'small'
  // 別人的格子、還沒揭曉：只顯示「?」，點進去是空白，可以重填（管理者幫忙填用）
  hidden: boolean
  label: string
  reg: (el: HTMLInputElement | null) => void
  onFocusCell: () => void
  onCommit: (n: number) => void
  onEnter: () => void
}) {
  // 打字時顯示自己打的字（可以清空重打）；離開欄位（Enter、下一格、完成、點別處）才送出並回到存起來的數字
  const [draft, setDraft] = useState<string | null>(null)
  const shown = draft !== null ? draft : hidden ? (value === undefined ? '' : '?') : value === undefined ? '' : String(value)
  return (
    <input
      ref={reg}
      className={`sg-in sg-${size}`}
      type="text"
      inputMode="numeric"
      pattern="[0-9]*"
      enterKeyHint="next"
      autoComplete="off"
      placeholder={hidden ? '?' : '–'}
      value={shown}
      aria-label={label}
      onFocus={(e) => {
        setDraft(hidden || value === undefined ? '' : String(value))
        onFocusCell()
        e.currentTarget.select()
      }}
      onChange={(e) => {
        const d = e.target.value.replace(/\D/g, '').slice(0, 5)
        setDraft(d)
      }}
      onBlur={() => {
        const d = draft ?? ''
        // 沒主動打數字就離開：什麼都不存（不會變 0）；有打才送出
        if (d !== '' && (hidden || Number(d) !== value)) onCommit(clampValue(Number(d)))
        setDraft(null)
      }}
      onKeyDown={(e) => {
        if (e.nativeEvent.isComposing) return
        if (e.key === 'Enter') {
          e.preventDefault()
          onEnter()
        }
      }}
    />
  )
}

export default function ScoreGrid({
  table,
  order,
  meId,
  canEdit,
  nameOf,
  onSet,
  revealAll = false,
}: {
  table: GameTableData
  // 座位順序（顏色依它，要和賽馬／折線圖傳同一份）
  order: TablePlayer[]
  // 我的玩家格 id（沒有座位的管理者傳 null）
  meId: string | null
  canEdit: (p: TablePlayer) => boolean
  nameOf: (p: TablePlayer) => string
  onSet: (playerId: string, rowId: string, value: number) => void
  // 終局（記分板出現或已結束）：全部揭曉
  revealAll?: boolean
}) {
  useTvStatus(table.id) // 電視轉播播放中，最後三分之一先不揭曉；播完才重畫
  const unseen = useUnseen(table.id) // 鍵盤開著時，下方賽馬有幾項新揭曉還沒看到
  const rows = table.scoreRows
  const live = order.filter((p) => !p.left)
  const liveIds = live.map((p) => p.id)
  // 每個項目還沒填的人；揭曉前總分、名次只算已揭曉的項目
  const missing = new Map(rows.map((r) => [r.id, revealAll ? [] : missingIds(table, r, liveIds)]))
  const totals = new Map(order.map((p) => [p.id, revealedTotal(table, p.id, liveIds, revealAll)]))
  const rankOf = (pid: string) => 1 + order.filter((p) => (totals.get(p.id) ?? 0) > (totals.get(pid) ?? 0)).length
  const seat = (p: TablePlayer) => order.findIndex((x) => x.id === p.id)

  // 欄位順序：自己固定第一，其他人依總分由高到低（同分依座位），離開的人排最後
  const cols: TablePlayer[] = [
    ...live.filter((p) => p.id === meId),
    ...live.filter((p) => p.id !== meId).sort((a, b) => (totals.get(b.id) ?? 0) - (totals.get(a.id) ?? 0) || seat(a) - seat(b)),
    ...order.filter((p) => p.left),
  ]
  const hasMe = cols.some((p) => p.id === meId)
  const sizeOf = (p: TablePlayer): 'big' | 'mid' | 'small' => (p.id === meId ? 'big' : hasMe ? 'small' : 'mid')
  const colorOf = (p: TablePlayer) => (p.left ? '#9aa097' : PLAYER_COLORS[Math.max(0, live.findIndex((x) => x.id === p.id)) % PLAYER_COLORS.length])

  // 換位動畫：欄位順序一變，每一欄從舊位置滑到新位置
  const colRefs = useRef(new Map<string, HTMLDivElement>())
  const lastLeft = useRef(new Map<string, number>())
  const orderKey = cols.map((p) => p.id).join('|')
  useLayoutEffect(() => {
    const next = new Map<string, number>()
    colRefs.current.forEach((el, id) => {
      const left = el.offsetLeft
      next.set(id, left)
      const before = lastLeft.current.get(id)
      if (before !== undefined && before !== left) {
        el.style.transition = 'none'
        el.style.transform = `translateX(${before - left}px)`
        void el.offsetWidth
        el.style.transition = 'transform 0.5s cubic-bezier(0.3, 0.8, 0.3, 1)'
        el.style.transform = ''
      }
    })
    lastLeft.current = next
  }, [orderKey])

  // 輸入格：key＝玩家格 id｜項目 id；閱讀順序＝一欄一欄、由上往下
  const inputs = useRef(new Map<string, HTMLInputElement>())
  const keyOf = (pid: string, rowId: string) => `${pid}|${rowId}`
  const editable: string[] = []
  for (const p of cols) {
    if (!canEdit(p)) continue
    for (const row of rows) if (!linkedResource(table, row)) editable.push(keyOf(p.id, row.id))
  }
  const [active, setActive] = useState<string | null>(null)
  const [typing, setTyping] = useState(false)
  const [kbBottom, setKbBottom] = useState(0)
  // 全螢幕：只顯示完整計分表（不含賽馬、折線圖）；手機返回鍵先收全螢幕
  const [full, setFull] = useState(false)
  useBackClose(() => setFull(false), full)

  function focusKey(k: string | undefined) {
    if (!k) return
    const el = inputs.current.get(k)
    if (el) el.focus()
  }
  const hopTo = (dir: 1 | -1): string | undefined => {
    if (!active) return undefined
    const i = editable.indexOf(active)
    return i < 0 ? undefined : editable[i + dir]
  }
  // Enter：同一欄的下一項；已經是最後一項就收鍵盤
  function enter(pid: string, rowId: string) {
    const here = keyOf(pid, rowId)
    const i = editable.indexOf(here)
    const next = editable[i + 1]
    if (next && next.startsWith(`${pid}|`)) focusKey(next)
    else (document.activeElement as HTMLElement | null)?.blur()
  }

  // 手機鍵盤高度：讓「上一格｜下一格｜完成」貼在鍵盤上方
  useLayoutEffect(() => {
    if (!typing) return
    const vv = window.visualViewport
    if (!vv) return
    const update = () => setKbBottom(Math.max(0, window.innerHeight - vv.height - vv.offsetTop))
    update()
    vv.addEventListener('resize', update)
    vv.addEventListener('scroll', update)
    return () => {
      vv.removeEventListener('resize', update)
      vv.removeEventListener('scroll', update)
    }
  }, [typing])

  const noFocus = (event: { preventDefault: () => void }) => event.preventDefault()
  // 欄寬：自己的欄比較寬，其他人等寬；人少時撐滿整張紙，人多時才橫向捲動
  const BASE = { big: 92, mid: 60, small: 52 }
  const boardMin = 64 + cols.reduce((sum, p) => sum + BASE[sizeOf(p)], 0)
  const nameShown = (n: string) => (AUTO_RE.test(n.trim()) ? '' : n)

  const paper = (
    <div className={`sg-paper${typing ? ' sg-typing' : ''}${full ? ' sg-full' : ''}`} style={{ '--sg-rows': Math.max(1, rows.length) } as CSSProperties}>
      <div
        className="sg-scroll"
        onFocus={(e) => setTyping(e.target instanceof HTMLInputElement)}
        onBlur={(e) => {
          if (!(e.relatedTarget instanceof HTMLInputElement)) setTyping(false)
        }}
      >
        <div className="sg-board" style={{ minWidth: boardMin }}>
          <div className="sg-labels">
            <div className="sg-head sg-lab-head">
              <button type="button" className="sg-fs" aria-label={full ? '離開全螢幕' : '全螢幕'} onClick={() => setFull((v) => !v)}>
                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  {full ? <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" /> : <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />}
                </svg>
              </button>
            </div>
            {rows.map((row, i) => {
              const nm = nameShown(row.name)
              return (
                <div key={row.id} className="sg-cell sg-lab" style={{ '--tint': TINTS[i % TINTS.length] } as CSSProperties}>
                  <span className={`sg-sign${row.sign === -1 ? ' neg' : ''}`} aria-label={row.sign === -1 ? '扣分' : '加分'}>
                    {row.sign === -1 ? '－' : '＋'}
                  </span>
                  <span className="sg-glyph">
                    <IconView icon={row.icon} />
                  </span>
                  {nm && <span className="sg-nm">{nm}</span>}
                </div>
              )
            })}
            <div className="sg-sum sg-lab-sum">總分</div>
            <div className="sg-rk sg-lab-rk">名次</div>
          </div>

          {cols.map((p) => {
            const size = sizeOf(p)
            const editing = canEdit(p)
            return (
              <div
                key={p.id}
                ref={(el) => {
                  if (el) colRefs.current.set(p.id, el)
                  else colRefs.current.delete(p.id)
                }}
                className={`sg-col sg-col-${size}${p.id === meId ? ' me' : ''}${p.left ? ' left' : ''}`}
              >
                <div className="sg-head" title={nameOf(p)}>
                  <span className="sg-chip" style={{ background: colorOf(p) }} aria-hidden="true">
                    {(nameOf(p) || '?').slice(0, 1)}
                  </span>
                  <span className="sg-pn">{p.id === meId ? '你' : nameOf(p)}</span>
                </div>
                {rows.map((row) => {
                  const link = linkedResource(table, row)
                  const k = keyOf(p.id, row.id)
                  const stored = table.scores[p.id]?.[row.id]
                  const miss = missing.get(row.id) ?? []
                  const revealed = miss.length === 0
                  const hidden = !revealed && p.id !== meId
                  const lastOne = !revealed && miss.length === 1 && miss[0] === p.id
                  return (
                    <div key={row.id} className="sg-cell">
                      {link ? (
                        <span className="sg-val">{cellValue(table, row, p.id)}</span>
                      ) : !editing ? (
                        <span className="sg-val">{hidden ? '?' : stored === undefined ? '–' : stored}</span>
                      ) : (
                        <ScoreCell
                          value={stored}
                          size={size}
                          hidden={hidden}
                          label={`${nameOf(p)}・${nameShown(row.name) || '這一項'}`}
                          reg={(el) => {
                            if (el) inputs.current.set(k, el)
                            else inputs.current.delete(k)
                          }}
                          onFocusCell={() => setActive(k)}
                          onCommit={(n) => onSet(p.id, row.id, n)}
                          onEnter={() => enter(p.id, row.id)}
                        />
                      )}
                      {lastOne && (
                        <span className="sg-wait" role="img" aria-label={`還差${nameOf(p)}這一項`} title="只差這一位還沒填">
                          ⏳
                        </span>
                      )}
                    </div>
                  )
                })}
                <div className="sg-sum">{fmt(totals.get(p.id) ?? 0)}</div>
                <div className="sg-rk">{rankOf(p.id)}</div>
              </div>
            )
          })}
        </div>
      </div>

      {typing &&
        createPortal(
          <>
          {unseen > 0 && (
            <button type="button" className="ss-kb-hint" style={{ bottom: kbBottom }} onMouseDown={noFocus} onClick={() => showViz(table.id)}>
              🐎 賽況有 {unseen} 項更新 ↓
            </button>
          )}
          <div className="ss-kbbar" style={{ bottom: kbBottom }} role="toolbar" aria-label="輸入工具列">
            <button type="button" disabled={!hopTo(-1)} onMouseDown={noFocus} onClick={() => focusKey(hopTo(-1))}>
              上一格
            </button>
            <button type="button" disabled={!hopTo(1)} onMouseDown={noFocus} onClick={() => focusKey(hopTo(1))}>
              下一格
            </button>
            <button type="button" className="ss-kb-done" onMouseDown={noFocus} onClick={() => (document.activeElement as HTMLElement | null)?.blur()}>
              完成
            </button>
          </div>
          </>,
          document.body,
        )}
    </div>
  )
  return full ? createPortal(paper, document.body) : paper
}
