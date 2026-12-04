import { useEffect, useRef, useState } from 'react'
import { DeleteButton, SwipeRow } from './SwipeRow'
import {
  MAX_DICE,
  MAX_FACES,
  MAX_LABEL,
  diceTemplate,
  faceTotal,
  type DiceFace,
  type DiceGroup,
} from '../lib/gameTable'
import '../styles/dice-tray.css'

// 骰子組編輯器（遊戲桌與小工具工作區共用）
// 數字欄位可以整個清空再重新輸入（輸入中允許空白，離開欄位才補回合法值）
// 圖示一律用 Emoji 11（2018）以前的符號

const ICONS = ['🎲', '⚔️', '🕊️', '🛡️', '🏹', '💀', '🔥', '💎', '🍀', '❤️', '⚡', '🎯', '👑', '🐎', '🧪', '⭐']
const QUICK = [3, 4, 5, 6, 8, 10, 12, 20]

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
}: {
  initial: DiceGroup
  onSave: (g: DiceGroup) => void
  onCancel: () => void
  hideCount?: boolean
}) {
  const [name, setName] = useState(initial.name)
  const [icon, setIcon] = useState(initial.icon ?? '🎲')
  const [iconOpen, setIconOpen] = useState(false)
  const [count, setCount] = useState(initial.count)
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
      name: name.trim().slice(0, 12),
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
          {icon}
        </button>
        <input
          className="de-text"
          type="text"
          maxLength={12}
          value={name}
          aria-label="骰子名稱"
          onChange={(event) => setName(event.target.value)}
          placeholder="名稱（例：戰鬥骰）"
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
        <div className="de-quick">
          {QUICK.map((n) => (
            <button key={n} type="button" className="de-chip" onClick={() => resetFaces(diceTemplate(n))}>
              d{n}
            </button>
          ))}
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
