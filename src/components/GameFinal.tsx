import { useState } from 'react'
import { createPortal } from 'react-dom'
import { useBackClose } from '../lib/useBackClose'
import { cellValue, toolActive, totalOf, type GameTableData } from '../lib/gameTable'
import { rowPoints } from '../lib/scoreSheet'
import type { RoomTablesApi } from '../lib/gameTableSync'

// 倒數回合與終局記分板（Let's start 6-3＋6-4 的第一版）。
// RoundControl：全螢幕底部導覽列最右邊的箭頭。管理者：沒設定時按一下設定回合數 N（0＝馬上終局），
//   設定後每按一次 N-1，歸 0 時資料庫記下 final_at，每支手機（Realtime）自動跳出終局記分板；其他人只看到「剩 N 回合」。
// FinalBoard：第一列是自己，其後依目前總分由高到低；有人改分數就即時重排。

const MAX_ROUNDS = 99
const LINE_COLORS = ['#e4572e', '#17a398', '#f3a712', '#6a4c93', '#2e86ab', '#8ac926', '#ff6b9d', '#6c757d', '#b5651d', '#00b4d8', '#9b2226', '#588157']

// 走勢圖：橫軸是計分項目的順序（第 1 項、第 2 項…），縱軸是到這一項為止的累計分數；每位玩家一條線，自己較粗
function ScoreChart({ table, meId }: { table: GameTableData; meId: string | undefined }) {
  const rows = table.scoreRows
  const k = rows.length
  if (k === 0 || table.players.length === 0) return null
  const series = table.players.map((p, idx) => {
    let sum = 0
    const pts = [0]
    for (const row of rows) {
      sum += rowPoints(row, cellValue(table, row, p.id))
      pts.push(sum)
    }
    return { id: p.id, name: p.name, color: LINE_COLORS[idx % LINE_COLORS.length], pts }
  })
  const all = series.flatMap((s) => s.pts)
  const lo = Math.min(0, ...all)
  const hi = Math.max(1, ...all)
  const W = 300
  const H = 130
  const L = 30
  const R = 10
  const T = 10
  const B = 18
  const x = (i: number) => L + (i * (W - L - R)) / k
  const y = (v: number) => T + ((hi - v) * (H - T - B)) / (hi - lo || 1)
  return (
    <div className="gfb-chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="各計分項目累計分數走勢">
        <line x1={L} y1={y(lo)} x2={W - R} y2={y(lo)} className="gfb-axis" />
        <line x1={L} y1={T} x2={L} y2={y(lo)} className="gfb-axis" />
        <text x={L - 4} y={y(hi) + 4} textAnchor="end" className="gfb-tick">
          {hi}
        </text>
        <text x={L - 4} y={y(lo) + 4} textAnchor="end" className="gfb-tick">
          {lo}
        </text>
        {Array.from({ length: k }, (_, i) => (
          <text key={i} x={x(i + 1)} y={H - 4} textAnchor="middle" className="gfb-tick">
            {i + 1}
          </text>
        ))}
        {series.map((s) => (
          <g key={s.id}>
            <polyline
              points={s.pts.map((v, i) => `${x(i)},${y(v)}`).join(' ')}
              fill="none"
              stroke={s.color}
              strokeWidth={s.id === meId ? 3.2 : 1.8}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
            <circle cx={x(k)} cy={y(s.pts[k])} r={s.id === meId ? 4 : 3} fill={s.color} />
          </g>
        ))}
      </svg>
      <ul className="gfb-legend">
        {series.map((s) => (
          <li key={s.id}>
            <span className="gfb-dot" style={{ background: s.color }} />
            {s.name}
          </li>
        ))}
      </ul>
      <p className="gfb-hint">橫軸是第幾個計分項目，縱軸是累計分數，隨大家填分即時更新。</p>
    </div>
  )
}

export function RoundControl({
  table,
  api,
  isAdmin,
  onOpenBoard,
}: {
  table: GameTableData
  api: RoomTablesApi
  isAdmin: boolean
  onOpenBoard: () => void
}) {
  const [setOpen, setSetOpen] = useState(false)
  const [value, setValue] = useState('3')
  const [busy, setBusy] = useState(false)
  useBackClose(() => setSetOpen(false), setOpen)

  const left = table.roundsLeft ?? null
  const final = table.finalAt ?? null
  const counting = left !== null && final === null

  async function apply(n: number | null) {
    setBusy(true)
    const ok = await api.setRounds(table.id, n)
    setBusy(false)
    if (ok) setSetOpen(false)
  }

  function openSet() {
    setValue(String(left ?? 3))
    setSetOpen(true)
  }

  let control = null
  if (final !== null) {
    control = (
      <button type="button" className="gtb-btn gtb-arrow" onClick={onOpenBoard}>
        記分板
      </button>
    )
  } else if (isAdmin) {
    control = (
      <>
        {counting && (
          <button type="button" className="gtb-btn gtb-arrow" aria-label="修改倒數回合" onClick={openSet}>
            剩 {left}
          </button>
        )}
        <button
          type="button"
          className="gtb-btn gtb-arrow"
          aria-label={counting ? '下一回合' : '設定倒數回合'}
          disabled={table.closed}
          onClick={() => (counting ? void api.nextRound(table.id) : openSet())}
        >
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M5 12h14M13 6l6 6-6 6" />
          </svg>
        </button>
      </>
    )
  } else if (counting) {
    control = <span className="gtb-rounds">剩 {left} 回合</span>
  }

  return (
    <>
      {control}
      {setOpen &&
        createPortal(
          <div className="gfb-backdrop" onClick={() => setSetOpen(false)}>
            <div className="gfb-sheet gfb-small" role="dialog" aria-label="倒數回合" onClick={(event) => event.stopPropagation()}>
              <div className="gfb-head">
                <b>倒數幾回合</b>
              </div>
              <input
                className="gfb-input"
                type="number"
                inputMode="numeric"
                min={0}
                max={MAX_ROUNDS}
                value={value}
                aria-label="回合數"
                onChange={(event) => setValue(event.target.value)}
              />
              <p className="gfb-hint">
                之後每按一次箭頭少 1 回合，到 0 時每個人的手機會跳出終局記分板。填 0＝現在就跳出。
              </p>
              <div className="gfb-btns">
                {counting && (
                  <button type="button" className="gfb-btn" disabled={busy} onClick={() => void apply(null)}>
                    取消倒數
                  </button>
                )}
                <button type="button" className="gfb-btn" disabled={busy} onClick={() => setSetOpen(false)}>
                  關閉
                </button>
                <button
                  type="button"
                  className="gfb-btn main"
                  disabled={busy || value.trim() === '' || !Number.isFinite(Number(value)) || Number(value) < 0 || Number(value) > MAX_ROUNDS}
                  onClick={() => void apply(Math.round(Number(value)))}
                >
                  {Number(value) === 0 ? '馬上終局' : '開始倒數'}
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  )
}

export function FinalBoard({
  table,
  myId,
  isAdmin,
  open,
  onClose,
  onAgain,
}: {
  table: GameTableData
  myId: string | null
  isAdmin: boolean
  open: boolean
  onClose: () => void
  onAgain: (rounds: number) => void
}) {
  const [again, setAgain] = useState('1')
  useBackClose(onClose, open)
  if (!open) return null

  const hasScore = toolActive(table, 'score') && table.scoreRows.length > 0
  const totals = new Map(table.players.map((p) => [p.id, hasScore ? totalOf(table, p.id) : 0]))
  const rankOf = (pid: string) => 1 + table.players.filter((p) => (totals.get(p.id) ?? 0) > (totals.get(pid) ?? 0)).length
  const me = myId ? table.players.find((p) => p.userId === myId) : undefined
  const others = table.players
    .filter((p) => p.id !== me?.id)
    .sort((a, b) => (totals.get(b.id) ?? 0) - (totals.get(a.id) ?? 0) || a.sort - b.sort)
  const ordered = me ? [me, ...others] : others
  const n = Math.round(Number(again))
  const hasTie = hasScore && new Set(totals.values()).size < totals.size
  const againOk = again.trim() !== '' && Number.isFinite(n) && n >= 1 && n <= MAX_ROUNDS

  return createPortal(
    <div className="gfb-backdrop" onClick={onClose}>
      <div className="gfb-sheet" role="dialog" aria-label="終局記分板" onClick={(event) => event.stopPropagation()}>
        <div className="gfb-head">
          <b>終局記分板</b>
          <button type="button" className="ui-iconbtn" aria-label="關閉" onClick={onClose}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
        {hasScore ? (
          <ol className="gfb-list">
            {ordered.map((p) => (
              <li key={p.id} className={`gfb-row${p.id === me?.id ? ' me' : ''}${p.left ? ' left' : ''}`}>
                <span className="gfb-rank">{rankOf(p.id)}</span>
                <span className="gfb-name">
                  {p.name}
                  {p.id === me?.id ? '（你）' : ''}
                </span>
                <span className="gfb-total">{totals.get(p.id)}</span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="gfb-hint">遊戲結束！這桌沒有計分表，所以沒有記分板。</p>
        )}
        {hasScore && hasTie && <p className="gfb-hint">有同分的玩家，名次相同；同分怎麼判定，請參閱規則書。</p>}
        {hasScore && <ScoreChart table={table} meId={me?.id} />}
        {isAdmin && !table.closed && (
          <div className="gfb-again">
            <input
              className="gfb-input"
              type="number"
              inputMode="numeric"
              min={1}
              max={MAX_ROUNDS}
              value={again}
              aria-label="再來幾回合"
              onChange={(event) => setAgain(event.target.value)}
            />
            <button
              type="button"
              className="gfb-btn"
              disabled={!againOk}
              onClick={() => {
                onAgain(n)
                onClose()
              }}
            >
              再來 {againOk ? n : ''} 回合
            </button>
          </div>
        )}
      </div>
    </div>,
    document.body,
  )
}
