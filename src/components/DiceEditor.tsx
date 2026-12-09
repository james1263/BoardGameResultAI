import { useEffect, useRef, useState } from 'react'
import { DeleteButton, SwipeRow } from './SwipeRow'
import {
  MAX_DICE,
  MAX_FACES,
  MAX_LABEL,
  diceTemplate,
  faceTotal,
  newDiceGroup,
  type DiceFace,
  type DiceGroup,
} from '../lib/gameTable'
import '../styles/dice-tray.css'

// 骰子組編輯器（遊戲桌與小工具工作區共用）
// 數字欄位可以整個清空再重新輸入（輸入中允許空白，離開欄位才補回合法值）
// 圖示一律用 Emoji 11（2018）以前的符號

const ICONS = ['🎲', '⚔️', '🕊️', '🛡️', '🏹', '💀', '🔥', '💎', '🍀', '❤️', '⚡', '🎯', '👑', '🐎', '🧪', '⭐']

// 一鍵加骰：d4／d6／d8／d10／d12／d20，名稱自動叫「N 面骰」，不同面數用不同圖案
export const QUICK_DICE = [4, 6, 8, 10, 12, 20]

// 預設骰子圖示：每種標準骰畫成自己的立體外形（粗線外框＋細線稜邊），面上寫面數；
// 自訂骰面（不是 1～N 的標準骰）一律用微傾的菱形；使用者換成別的圖示就照用
type Art = { outer: string; edges: string; x?: number; y: number; size: number }

const DIE_ART: Record<number, Art> = {
  4: { outer: 'M12 2L22.8 20.5H1.2Z', edges: 'M12 2V8.5M1.2 20.5L6 18M22.8 20.5L18 18', y: 18, size: 9 },
  6: { outer: 'M2.5 7L7 2.5H21.5V17L17 21.5H2.5Z', edges: 'M2.5 7H17V21.5M17 7L21.5 2.5', x: 9.8, y: 17.6, size: 10 },
  8: { outer: 'M12 1L22.5 12L12 23L1.5 12Z', edges: 'M1.5 12L12 17L22.5 12M12 17V23', y: 14, size: 9.5 },
  10: {
    outer: 'M12 1L22.5 10V14L12 23L1.5 14V10Z',
    edges: 'M12 1L18.5 13.5L12 17.5L5.5 13.5ZM18.5 13.5L22.5 14M5.5 13.5L1.5 14M12 17.5V23',
    y: 14,
    size: 7,
  },
  12: {
    outer: 'M12 1L18.5 3.1L22.5 8.6V15.4L18.5 20.9L12 23L5.5 20.9L1.5 15.4V8.6L5.5 3.1Z',
    edges: 'M12 4.8L19 9.9L16.3 18H7.7L5 9.9ZM12 4.8V1M19 9.9L22.5 8.6M16.3 18L18.5 20.9M7.7 18L5.5 20.9M5 9.9L1.5 8.6',
    y: 15,
    size: 8,
  },
  20: {
    outer: 'M12 1L21.8 6.5V17.5L12 23L2.2 17.5V6.5Z',
    edges:
      'M12 4.5L19.2 16.8H4.8ZM12 1V4.5M2.2 6.5L12 4.5L21.8 6.5L19.2 16.8L21.8 17.5M19.2 16.8L12 23L4.8 16.8L2.2 17.5M4.8 16.8L2.2 6.5',
    y: 14.8,
    size: 7,
  },
}

const CUSTOM_ART = 'M13.2 1.5L22 11L10.8 22.5L2 13Z'

export function DieShape({ n, std }: { n: number; std: boolean }) {
  const art = std ? DIE_ART[n] : undefined
  const size = art ? art.size : n >= 100 ? 6.5 : n >= 10 ? 8.5 : 11
  return (
    <svg
      viewBox="0 0 24 24"
      width="1.5em"
      height="1.5em"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinejoin="round"
      strokeLinecap="round"
      aria-hidden="true"
      style={{ verticalAlign: '-0.35em' }}
    >
      <path d={art ? art.outer : CUSTOM_ART} style={{ fill: 'none', stroke: 'currentColor', strokeWidth: 1.5 }} />
      {art && <path d={art.edges} opacity="0.65" style={{ fill: 'none', stroke: 'currentColor', strokeWidth: 0.7 }} />}
      <text
        x={art?.x ?? 12}
        y={art ? art.y : 12 + size * 0.36}
        textAnchor="middle"
        fontSize={size}
        fontWeight="700"
        fill="currentColor"
        stroke="none"
      >
        {n}
      </text>
    </svg>
  )
}

// 標準骰＝骰面剛好是 1～N 各一個，而且 N 是 4／6／8／10／12／20
function isStandardDie(faces: DiceFace[]): boolean {
  return QUICK_DICE.includes(faces.length) && faces.every((f, i) => f.qty === 1 && f.label === String(i + 1))
}

export function DieIcon({ icon, faces }: { icon?: string; faces: DiceFace[] }) {
  if (icon && icon !== '🎲') return <>{icon}</>
  return <DieShape n={faceTotal(faces)} std={isStandardDie(faces)} />
}

export function quickDiceGroup(n: number): DiceGroup {
  return { ...newDiceGroup(), name: `${n} 面骰`, faces: diceTemplate(n) }
}

// 沒填名稱的自訂骰子：自訂1、自訂2、自訂3…（依目前已有幾個「自訂N」往下排）
export function customDiceName(groups: DiceGroup[]): string {
  const used = new Set(groups.map((g) => g.name))
  let n = 1
  while (used.has(`自訂${n}`)) n++
  return `自訂${n}`
}

// 每個骰面各有幾個（自訂骰子在房間裡顯示）；純 1～N 的標準骰只寫面數
export function faceCountText(g: DiceGroup): string {
  const plain = g.faces.every((f, i) => f.qty === 1 && f.label === String(i + 1))
  if (plain) return `${g.faces.length} 面`
  return g.faces.map((f) => `${f.label}×${f.qty}`).join(' ')
}

export function DiceQuickBar({
  groups,
  max,
  onAdd,
  onCustom,
}: {
  groups: DiceGroup[]
  max: number
  onAdd: (g: DiceGroup) => void
  onCustom: () => void
}) {
  const full = groups.length >= max
  return (
    <div className="de-quickbar">
      <div className="de-quick">
        {QUICK_DICE.map((n) => (
          <button
            key={n}
            type="button"
            className="de-chip"
            disabled={full}
            aria-label={`加一組 ${n} 面骰`}
            onClick={() => onAdd(quickDiceGroup(n))}
          >
            <DieShape n={n} std />
          </button>
        ))}
      </div>
      <button type="button" className="de-chip de-customtoggle" disabled={full} aria-expanded="false" onClick={onCustom}>
        ▸ 自訂骰面（自訂名稱、骰面、出現次數）
      </button>
    </div>
  )
}

export function NumField({
  value,
  min,
  max,
  onCommit,
  label,
}: {
  value: number
  min: number
  max: number
  onCommit: (n: number) => void
  label: string
}) {
  const [txt, setTxt] = useState(String(value))
  useEffect(() => {
    setTxt(String(value))
  }, [value])
  return (
    <input
      className="de-num"
      type="text"
      inputMode="numeric"
      aria-label={label}
      value={txt}
      onFocus={(event) => event.target.select()}
      onChange={(event) => {
        const t = event.target.value.replace(/\D/g, '').slice(0, 3)
        setTxt(t)
        if (t !== '') onCommit(Math.max(min, Math.min(max, Number(t))))
      }}
      onBlur={() => setTxt(String(value))}
    />
  )
}

export default function DiceEditor({
  initial,
  onSave,
  onCancel,
  hideCount,
  autoName,
}: {
  initial: DiceGroup
  onSave: (g: DiceGroup) => void
  onCancel: () => void
  hideCount?: boolean
  // 沒填名稱時自動用這個名字（例：自訂1）
  autoName?: string
}) {
  const [name, setName] = useState(initial.name)
  const [icon, setIcon] = useState(initial.icon ?? '🎲')
  const [iconOpen, setIconOpen] = useState(false)
  const [count, setCount] = useState(initial.count)
  const [dnTxt, setDnTxt] = useState(String(Math.min(MAX_FACES, Math.max(2, initial.faces.length))))
  const [faces, setFaces] = useState<DiceFace[]>(initial.faces)
  // 每個骰面一個固定編號：刪掉中間一個時，右滑刪除的狀態不會跑到下一列
  const nextKey = useRef(initial.faces.length)
  const [keys, setKeys] = useState<number[]>(() => initial.faces.map((_, i) => i))
  // 「同一面出現多次」平常收起來（絕大多數骰子每面只有一個），有骰面多於 1 個時一定顯示
  const anyMulti = faces.some((f) => f.qty > 1)
  const [qtyOn, setQtyOn] = useState(anyMulti)
  const showQty = qtyOn || anyMulti

  const total = faceTotal(faces)
  const emptyLabel = faces.some((f) => !f.label.trim())
  const canSave = faces.length > 0 && !emptyLabel && total <= MAX_FACES && total > 0

  function setFace(i: number, patch: Partial<DiceFace>) {
    setFaces((cur) => cur.map((f, k) => (k === i ? { ...f, ...patch } : f)))
  }

  function resetFaces(next: DiceFace[]) {
    setFaces(next)
    setKeys(next.map(() => nextKey.current++))
  }

  function addFace() {
    const k = nextKey.current++
    setFaces((cur) => [...cur, { label: '', qty: 1 }])
    setKeys((cur) => [...cur, k])
  }

  function removeFace(i: number) {
    setFaces((cur) => cur.filter((_, k) => k !== i))
    setKeys((cur) => cur.filter((_, k) => k !== i))
  }

  function save() {
    if (!canSave) return
    onSave({
      ...initial,
      name: name.trim().slice(0, 12) || autoName || '',
      icon,
      count,
      faces: faces.map((f) => ({ label: f.label.trim().slice(0, MAX_LABEL), qty: f.qty })),
      results: [],
    })
  }

  return (
    <div className="de-root">
      <div className="de-head">
        <button
          type="button"
          className="de-iconbtn"
          aria-expanded={iconOpen}
          aria-label={`圖示 ${icon}，點一下更換`}
          onClick={() => setIconOpen((v) => !v)}
        >
          <DieIcon icon={icon} faces={faces} />
        </button>
        <input
          className="de-text"
          type="text"
          maxLength={12}
          value={name}
          aria-label="骰子名稱"
          onChange={(event) => setName(event.target.value)}
          placeholder={autoName ? `名稱（選填，沒填叫${autoName}）` : '名稱（例：戰鬥骰）'}
        />
      </div>

      {iconOpen && (
        <div className="de-field">
          <div className="de-icons">
            {ICONS.map((ic) => (
              <button
                key={ic}
                type="button"
                className={`de-ic${ic === icon ? ' on' : ''}`}
                aria-pressed={ic === icon}
                aria-label={`圖示 ${ic}`}
                onClick={() => {
                  setIcon(ic)
                  setIconOpen(false)
                }}
              >
                {ic}
              </button>
            ))}
          </div>
        </div>
      )}

      {!hideCount && (
        <div className="de-row">
          <span>顆數</span>
          <NumField value={count} min={1} max={MAX_DICE} onCommit={setCount} label={`顆數（1～${MAX_DICE}）`} />
        </div>
      )}

      <div className="de-field">
        <div className="de-dn">
          <span>骰面數 d</span>
          <input
            className="de-num"
            type="text"
            inputMode="numeric"
            aria-label={`骰面數（2～${MAX_FACES}）`}
            value={dnTxt}
            onFocus={(event) => event.target.select()}
            onChange={(event) => setDnTxt(event.target.value.replace(/\D/g, '').slice(0, 2))}
          />
          <button
            type="button"
            className="de-chip"
            disabled={dnTxt === ''}
            onClick={() => {
              const n = Math.max(2, Math.min(MAX_FACES, Number(dnTxt) || 6))
              setDnTxt(String(n))
              resetFaces(diceTemplate(n))
            }}
          >
            產生 1～{dnTxt || 'N'}
          </button>
        </div>
      </div>

      <div className="de-field">
        <div className="de-facehead">
          <span className="de-count">
            骰面 {total}／{MAX_FACES}
          </span>
          <label className="de-qtyopt">
            <input
              type="checkbox"
              checked={showQty}
              disabled={anyMulti}
              onChange={(event) => setQtyOn(event.target.checked)}
            />
            同一面出現多次
          </label>
        </div>
        {showQty && (
          <div className="de-fcols" aria-hidden="true">
            <span>骰面內容</span>
            <span>出現次數</span>
          </div>
        )}
        <ul className="de-faces">
          {faces.map((f, i) => (
            <li key={keys[i] ?? i}>
              <SwipeRow onDelete={() => removeFace(i)}>
                <div className="de-frow">
                  <input
                    className="de-text de-face"
                    type="text"
                    maxLength={MAX_LABEL}
                    value={f.label}
                    aria-label={`第 ${i + 1} 個骰面（最多 ${MAX_LABEL} 字）`}
                    onChange={(event) => setFace(i, { label: event.target.value })}
                  />
                  {showQty && (
                    <NumField
                      value={f.qty}
                      min={1}
                      max={Math.max(1, MAX_FACES - (total - f.qty))}
                      onCommit={(n) => setFace(i, { qty: n })}
                      label={`第 ${i + 1} 個骰面的數量`}
                    />
                  )}
                  <DeleteButton className="de-del" onDelete={() => removeFace(i)} />
                </div>
              </SwipeRow>
            </li>
          ))}
        </ul>
        <button
          type="button"
          className="de-chip de-addface"
          aria-label="新增骰面"
          disabled={total >= MAX_FACES}
          onClick={addFace}
        >
          ＋
        </button>
      </div>

      {emptyLabel && <p className="de-warn">有骰面還沒填內容。</p>}
      {total > MAX_FACES && <p className="de-warn">骰面合計超過 {MAX_FACES} 面。</p>}

      <div className="de-btns">
        <button type="button" className="de-btn" onClick={onCancel}>
          取消
        </button>
        <button type="button" className="de-btn main" disabled={!canSave} onClick={save}>
          儲存
        </button>
      </div>
    </div>
  )
}
