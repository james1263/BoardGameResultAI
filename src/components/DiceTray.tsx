import { useEffect, useRef, useState } from 'react'
import { MAX_DICE, diceSummaryText, type DiceGroup } from '../lib/gameTable'
import '../styles/dice-tray.css'

// 遊戲桌的骰子分頁：骰子庫（左右滑動的圖示列）＋這次要擲的組合＋結果
// 點圖示加 1 顆；長按（電腦按右鍵）顯示名字；可混搭多組骰子一起擲

function Chip({
  g,
  index,
  n,
  onAdd,
}: {
  g: DiceGroup
  index: number
  n: number
  onAdd: () => void
}) {
  const [tip, setTip] = useState(false)
  const timer = useRef<number | null>(null)
  const start = useRef<{ x: number; y: number } | null>(null)
  const shown = useRef(false)
  const hide = useRef<number | null>(null)
  const name = g.name || `骰子 ${index + 1}`

  useEffect(
    () => () => {
      if (timer.current !== null) window.clearTimeout(timer.current)
      if (hide.current !== null) window.clearTimeout(hide.current)
    },
    [],
  )

  function cancel() {
    if (timer.current !== null) {
      window.clearTimeout(timer.current)
      timer.current = null
    }
  }

  function showTip() {
    shown.current = true
    setTip(true)
    if (hide.current !== null) window.clearTimeout(hide.current)
    hide.current = window.setTimeout(() => setTip(false), 1600)
  }

  return (
    <span className="dt-chipwrap">
      {tip && <span className="dt-tip">{name}</span>}
      <button
        type="button"
        className={`dt-chip${n > 0 ? ' on' : ''}`}
        aria-label={`${name}，點一下加一顆`}
        onPointerDown={(event) => {
          shown.current = false
          start.current = { x: event.clientX, y: event.clientY }
          cancel()
          timer.current = window.setTimeout(showTip, 450)
        }}
        onPointerMove={(event) => {
          const s = start.current
          if (s && Math.hypot(event.clientX - s.x, event.clientY - s.y) > 10) cancel()
        }}
        onPointerUp={cancel}
        onPointerCancel={cancel}
        onContextMenu={(event) => {
          event.preventDefault()
          showTip()
        }}
        onClick={() => {
          if (shown.current) {
            shown.current = false
            return
          }
          onAdd()
        }}
      >
        <span className="dt-ic" aria-hidden="true">
          {g.icon ?? '🎲'}
        </span>
        {n > 0 && <span className="dt-badge">{n}</span>}
      </button>
    </span>
  )
}

const IS_NUM = /^-?\d+(\.\d+)?$/

// 結果整理：同一面放一起、顯示各面幾顆；全是數字由小到大，文字面照骰面設定的順序
function grouped(g: DiceGroup): { label: string; n: number }[] {
  const count = new Map<string, number>()
  for (const r of g.results) count.set(r, (count.get(r) ?? 0) + 1)
  const order = g.faces.map((f) => f.label)
  const labels = [...count.keys()]
  const allNum = labels.every((l) => IS_NUM.test(l))
  labels.sort((a, b) =>
    allNum ? Number(a) - Number(b) : order.indexOf(a) - order.indexOf(b) || a.localeCompare(b),
  )
  return labels.map((label) => ({ label, n: count.get(label) ?? 0 }))
}

function sumText(g: DiceGroup): string {
  if (g.results.length < 2 || !g.results.every((r) => IS_NUM.test(r))) return ''
  const sum = g.results.reduce((s, x) => s + Number(x), 0)
  return `合計 ${Math.round(sum * 100) / 100}`
}

const SV = {
  viewBox: '0 0 24 24',
  width: 18,
  height: 18,
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
}

export default function DiceTray({
  groups,
  pick,
  log,
  maxGroups,
  onPick,
  onRoll,
  onEdit,
  onDelete,
  onAdd,
}: {
  groups: DiceGroup[]
  pick: Record<string, number>
  log: string[]
  maxGroups: number
  onPick: (next: Record<string, number>) => void
  onRoll: () => void
  // 舊版「點單顆重擲」已改成整批再擲一次；保留選填屬性，GameTable 仍可傳入
  onReroll?: (gid: string, index: number) => void
  onEdit: (g: DiceGroup) => void
  onDelete: (id: string) => void
  onAdd: () => void
}) {
  const [armed, setArmed] = useState<string | null>(null)
  const [help, setHelp] = useState(false)
  const armTimer = useRef<number | null>(null)
  useEffect(
    () => () => {
      if (armTimer.current !== null) window.clearTimeout(armTimer.current)
    },
    [],
  )

  const picked = groups.filter((g) => (pick[g.id] ?? 0) > 0)
  const totalPicked = picked.reduce((s, g) => s + (pick[g.id] ?? 0), 0)
  const rolled = groups.filter((g) => g.results.length > 0)

  function change(id: string, delta: number) {
    const n = Math.max(0, Math.min(MAX_DICE, (pick[id] ?? 0) + delta))
    onPick({ ...pick, [id]: n })
  }

  function press(id: string, fn: () => void) {
    if (armed === id) {
      setArmed(null)
      fn()
      return
    }
    setArmed(id)
    if (armTimer.current !== null) window.clearTimeout(armTimer.current)
    armTimer.current = window.setTimeout(() => setArmed(null), 3000)
  }

  return (
    <div className="dt-root">
      <div className="dt-top">
        <div className="dt-strip">
          {groups.map((g, i) => (
            <Chip key={g.id} g={g} index={i} n={pick[g.id] ?? 0} onAdd={() => change(g.id, 1)} />
          ))}
          <button
            type="button"
            className="dt-chip dt-add"
            aria-label="新增骰子組"
            disabled={groups.length >= maxGroups}
            onClick={onAdd}
          >
            <span className="dt-ic" aria-hidden="true">
              ＋
            </span>
          </button>
        </div>
        <button
          type="button"
          className="ui-help"
          aria-label="說明"
          aria-expanded={help}
          onClick={() => setHelp((v) => !v)}
        >
          !
        </button>
      </div>
      {help && (
        <p className="dt-muted">
          點圖示加 1 顆，長按看名字；可混搭多組一起擲。骰子只存在這支手機，別人看不到結果。
        </p>
      )}

      {picked.length > 0 && (
        <ul className="dt-picked">
          {picked.map((g) => (
            <li key={g.id}>
              <span className="dt-ic" aria-hidden="true">
                {g.icon ?? '🎲'}
              </span>
              <span className="dt-pname">{g.name || '骰子'}</span>
              <button type="button" className="dt-step" aria-label="少一顆" onClick={() => change(g.id, -1)}>
                −
              </button>
              <b className="dt-n">{pick[g.id]}</b>
              <button type="button" className="dt-step" aria-label="多一顆" onClick={() => change(g.id, 1)}>
                ＋
              </button>
            </li>
          ))}
        </ul>
      )}

      {groups.length > 0 && (
        <div className="dt-btns">
          <button
            type="button"
            className="dt-btn main"
            aria-label={`擲 ${totalPicked} 顆`}
            disabled={totalPicked === 0}
            onClick={onRoll}
          >
            <svg {...SV}>
              <rect x="4" y="4" width="16" height="16" rx="3" />
              <circle cx="9" cy="9" r="1" />
              <circle cx="15" cy="15" r="1" />
              <circle cx="12" cy="12" r="1" />
            </svg>
            <b>{totalPicked}</b>
          </button>
          <button
            type="button"
            className="dt-btn dt-btn-icon"
            aria-label="清空選擇"
            disabled={totalPicked === 0}
            onClick={() => onPick({})}
          >
            <svg {...SV}>
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
      )}

      {rolled.length > 0 && (
        <div className="dt-results">
          {rolled.map((g) => (
            <div key={g.id} className="dt-res">
              <p className="dt-rname">
                <span aria-hidden="true">{g.icon ?? '🎲'}</span> {g.name || '骰子'}
                {sumText(g) && <span className="dt-sum">{sumText(g)}</span>}
              </p>
              <div className="dt-faces">
                {grouped(g).map((x) => (
                  <span key={x.label} className="dt-face">
                    <b>{x.label}</b>
                    <i>×{x.n}</i>
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {groups.length > 0 && (
        <details className="dt-manage">
          <summary>管理骰子（{groups.length}／{maxGroups}）</summary>
          <ul>
            {groups.map((g, i) => (
              <li key={g.id}>
                <span className="dt-ic" aria-hidden="true">
                  {g.icon ?? '🎲'}
                </span>
                <span className="dt-mname">
                  <b>{g.name || `骰子 ${i + 1}`}</b>
                  <small>{diceSummaryText(g)}</small>
                </span>
                <button type="button" className="dt-step" aria-label="編輯" onClick={() => onEdit(g)}>
                  <svg {...SV}>
                    <path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4" />
                  </svg>
                </button>
                <button
                  type="button"
                  className={`dt-step${armed === g.id ? ' armed' : ''}`}
                  aria-label={armed === g.id ? '再按一次確定刪除' : '刪除'}
                  onClick={() => press(g.id, () => onDelete(g.id))}
                >
                  {armed === g.id ? (
                    <svg {...SV}>
                      <path d="M5 12.5l4.5 4.5L19 7.5" />
                    </svg>
                  ) : (
                    <svg {...SV}>
                      <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
                    </svg>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}

      {log.length > 0 && (
        <details className="dt-manage">
          <summary>紀錄</summary>
          <ul className="dt-log">
            {log.map((x, i) => (
              <li key={i}>{x}</li>
            ))}
          </ul>
        </details>
      )}
    </div>
  )
}
