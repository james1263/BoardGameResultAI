import { useEffect, useLayoutEffect, useReducer, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import IconView from './IconView'
import { PLAYER_COLORS } from './ScoreRace'
import { cellValue, clampValue, linkedResource, type GameTableData, type TablePlayer } from '../lib/gameTable'
import { fmt } from '../lib/scoreSheet'
import { missingIds, revealedTotal, useTvStatus } from '../lib/scoreReveal'
import { useBackClose } from '../lib/useBackClose'
import { kpArm, kpClose, kpOpen, useKeypad } from '../lib/scoreKeypad'
import ScoreKeypad from './ScoreKeypad'
import '../styles/score-sheet.css'
import '../styles/score-paper.css'

// 聚會房間的計分紙：左邊一欄是計分項目（圖示、＋／－），右邊每位玩家一欄。
// 「你」的那一欄固定在最左邊、放大；其他人縮小到剛好放 3 位數；其他人依總分由高到低排，分數一變就滑動換位。
// 只有自己那一欄能輸入（管理者可以改所有人）；電腦按 Enter 跳到下一項，手機鍵盤上方有「上一格｜下一格｜完成」。
// 〔使用者決定 2026-12-08〕背景像一張計分紙；排序、放大、Enter、上一格／下一格都照此。
// 〔使用者決定 2026-12-08〕打字中不送出分數：按 Enter、「下一格」、「完成」或離開輸入框才存，賽馬與折線圖才開始動。
// 〔使用者決定 2026-12-10，規則 195〕手機（觸控裝置）不用系統數字鍵盤，改用自製數字鍵盤（ScoreKeypad，固定在畫面底部）：格子是按鈕，點到才選取；
// 按「下一個」或點別的格子才存；那一排全部玩家都填完的那一瞬間，鍵盤上浮出半透明賽道轉播（見 ScoreViz）。電腦版維持原本的輸入框。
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
  onCommit,
  onEnter,
}: {
  value: number | undefined
  size: 'big' | 'mid' | 'small'
  // 別人的格子、還沒揭曉：只顯示「?」，點進去是空白，可以重填（管理者幫忙填用）
  hidden: boolean
  label: string
  reg: (el: HTMLElement | null) => void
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

// 手機自製鍵盤用的格子：按鈕（不會叫出系統鍵盤、沒有游標與選取）；active＝目前選到的格子，selected＝原本的數字反白（第一個數字會取代它）
function TapCell({
  text,
  placeholder,
  size,
  active,
  selected,
  label,
  reg,
  onPick,
}: {
  text: string
  placeholder: string
  size: 'big' | 'mid' | 'small'
  active: boolean
  selected: boolean
  label: string
  reg: (el: HTMLElement | null) => void
  onPick: () => void
}) {
  return (
    <button
      ref={reg}
      type="button"
      className={`sg-in sg-${size}${active ? ' on' : ''}${selected ? ' sel' : ''}`}
      aria-label={label}
      aria-pressed={active}
      onClick={onPick}
    >
      {text !== '' ? text : active ? '' : <span className="sg-ph">{placeholder}</span>}
    </button>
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
  youLabel = true,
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
  // meId 那一欄的名字寫「你」；單機一支手機幫大家記分時傳 false，顯示玩家名
  youLabel?: boolean
}) {
  useTvStatus(table.id) // 電視轉播播放中，最後三分之一先不揭曉；播完才重畫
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
  const inputs = useRef(new Map<string, HTMLElement>())
  const keyOf = (pid: string, rowId: string) => `${pid}|${rowId}`
  const editable: string[] = []
  // 每個可輸入的格子：玩家、項目、別人的格子還沒揭曉（hidden）、目前存的數字（自製鍵盤存檔時用）
  const meta = new Map<string, { p: TablePlayer; row: (typeof rows)[number]; hidden: boolean; value: number | undefined }>()
  for (const p of cols) {
    if (!canEdit(p)) continue
    for (const row of rows) {
      if (linkedResource(table, row)) continue
      const k = keyOf(p.id, row.id)
      editable.push(k)
      meta.set(k, { p, row, hidden: (missing.get(row.id)?.length ?? 0) > 0 && p.id !== meId, value: table.scores[p.id]?.[row.id] })
    }
  }
  // 全螢幕：只顯示完整計分表（不含賽馬、折線圖）；手機返回鍵先收全螢幕
  const [full, setFull] = useState(false)
  useBackClose(() => setFull(false), full)

  function focusKey(k: string | undefined) {
    if (!k) return
    const el = inputs.current.get(k)
    if (el) el.focus()
  }
  // Enter：同一欄的下一項；已經是最後一項就收鍵盤
  function enter(pid: string, rowId: string) {
    const here = keyOf(pid, rowId)
    const i = editable.indexOf(here)
    const next = editable[i + 1]
    if (next && next.startsWith(`${pid}|`)) focusKey(next)
    else (document.activeElement as HTMLElement | null)?.blur()
  }

  // 欄寬：自己的欄比較寬，其他人等寬；人少時撐滿整張紙，人多時才橫向捲動
  const BASE = { big: 92, mid: 60, small: 52 }
  const boardMin = 64 + cols.reduce((sum, p) => sum + BASE[sizeOf(p)], 0)
  const nameShown = (n: string) => (AUTO_RE.test(n.trim()) ? '' : n)

  // ── 手機自製數字鍵盤（規則 195）：目前選到哪一格、打到一半的數字都放在 ref（鍵盤關掉、TV 開始時也能存起來），改了就 bump 重畫 ──
  const [coarse] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches)
  const kp = useKeypad()
  const ks = useRef({ act: null as string | null, draft: '', repl: false })
  const [, bump] = useReducer((x: number) => x + 1, 0)
  const labelOf = (k: string) => {
    const m = meta.get(k)
    return m ? nameShown(m.row.name) || '這一項' : ''
  }
  // 存一格：沒主動打數字就什麼都不存（不會變 0）；有打才送出。回傳有沒有真的存
  function commitCell(k: string, d: string): boolean {
    const m = meta.get(k)
    if (!m || d === '') return false
    if (m.hidden || Number(d) !== m.value) {
      onSet(m.p.id, m.row.id, clampValue(Number(d)))
      return true
    }
    return false
  }
  // 選一格（點格子、上一個、下一個）：先存上一格；有真的存才「上膛」，ScoreViz 看到這之後馬上揭曉的項目才浮出賽道轉播
  function selectCell(k: string) {
    const s = ks.current
    const m = meta.get(k)
    if (!m) return
    if (s.act === k) {
      kpOpen() // 轉播中點到原本那格：回到數字鍵
      return
    }
    if (s.act !== null && commitCell(s.act, s.draft)) kpArm()
    s.act = k
    s.draft = m.hidden || m.value === undefined ? '' : String(m.value)
    s.repl = s.draft !== ''
    kpOpen()
    bump()
    window.setTimeout(() => inputs.current.get(k)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 60)
  }
  // 收鍵盤（最後一格的下一個、點別處、返回鍵、電視開始、離開畫面）：存掉打到一半的數字
  function closePad() {
    const s = ks.current
    if (s.act !== null) commitCell(s.act, s.draft)
    s.act = null
    s.draft = ''
    s.repl = false
    kpClose()
    bump()
  }
  function step(delta: 1 | -1) {
    const s = ks.current
    if (s.act === null) return
    const next = editable[editable.indexOf(s.act) + delta]
    if (next) selectCell(next)
    else if (delta === 1) closePad()
  }
  function typeDigit(d: string) {
    const s = ks.current
    if (s.act === null) return
    s.draft = s.repl ? d : (s.draft + d).slice(0, 5)
    s.repl = false
    bump()
  }
  function backspace() {
    const s = ks.current
    if (s.act === null) return
    s.draft = s.repl ? '' : s.draft.slice(0, -1)
    s.repl = false
    bump()
  }
  // 事件裡要拿到最新的函式（點別處收鍵盤、電視開始從外面把鍵盤關掉）
  const closePadRef = useRef(closePad)
  closePadRef.current = closePad
  useEffect(() => {
    // 鍵盤被外面關掉（電視開始）而這裡還有選到的格子：存起來、清掉選取
    if (!kp.open && ks.current.act !== null) closePadRef.current()
  }, [kp.open])
  useEffect(
    () => () => {
      if (ks.current.act !== null) closePadRef.current()
    },
    [],
  )
  useBackClose(() => closePadRef.current(), kp.open && ks.current.act !== null)
  useEffect(() => {
    if (!kp.open) return
    // 點計分紙與鍵盤以外的地方就收鍵盤（用 click：手指滑動捲頁不會算）
    const onClick = (e: MouseEvent) => {
      const t = e.target as Element | null
      if (t?.closest?.('.kp-root, .sg-paper')) return
      closePadRef.current()
    }
    document.addEventListener('click', onClick)
    return () => document.removeEventListener('click', onClick)
  }, [kp.open])

  const paper = (
    <div className={`sg-paper${full ? ' sg-full' : ''}${coarse && kp.open ? ' kp-on' : ''}`} style={{ '--sg-rows': Math.max(1, rows.length) } as CSSProperties}>
      <div className="sg-scroll">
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
                  {nm && <span className="sg-nm">{Array.from(nm.split(/[（(：:／/、，\s]/)[0] || nm).slice(0, 4).join('')}</span>}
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
                  <span className="sg-pn">{youLabel && p.id === meId ? '你' : nameOf(p)}</span>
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
                        coarse ? (
                          <TapCell
                            text={ks.current.act === k ? ks.current.draft : hidden ? (stored === undefined ? '' : '?') : stored === undefined ? '' : String(stored)}
                            placeholder={hidden ? '?' : '–'}
                            size={size}
                            active={ks.current.act === k}
                            selected={ks.current.act === k && ks.current.repl && ks.current.draft !== ''}
                            label={`${nameOf(p)}・${nameShown(row.name) || '這一項'}`}
                            reg={(el) => {
                              if (el) inputs.current.set(k, el)
                              else inputs.current.delete(k)
                            }}
                            onPick={() => selectCell(k)}
                          />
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
                            onCommit={(n) => onSet(p.id, row.id, n)}
                            onEnter={() => enter(p.id, row.id)}
                          />
                        )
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

    </div>
  )
  const actKey = ks.current.act
  const pad =
    coarse && kp.open && actKey !== null ? (
      <ScoreKeypad
        label={labelOf(actKey)}
        canPrev={editable.indexOf(actKey) > 0}
        last={editable.indexOf(actKey) === editable.length - 1}
        onDigit={typeDigit}
        onBack={backspace}
        onPrev={() => step(-1)}
        onNext={() => step(1)}
      />
    ) : null
  return (
    <>
      {full ? createPortal(paper, document.body) : paper}
      {pad}
    </>
  )
}
