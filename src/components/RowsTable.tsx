import { SwipeRow } from './SwipeRow'
import { useEffect, useState, type KeyboardEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import IconPresetPicker from './IconPresetPicker'
import IconView from './IconView'
import {
  MAX_ROWS,
  loadTemplates,
  newRowId,
  splitByGame,
  useTemplateOnce,
  type PresetItem,
  type SheetRow,
  type SheetTemplate,
} from '../lib/scoreSheet'
import { clampValue } from '../lib/gameTable'
import '../styles/rows-table.css'

// 資源／計分項目的表格編輯（開桌設定、遊戲中的工具設定、成員協助設定共用）
// 點圖示、名稱、數字就直接改；每列只有垃圾桶，刪除前跳出確認視窗。
// 新的一列：選圖示 → 命名 → 填數字。名稱填好才會寫進 rows，名稱空白的新列不會存。

// 確認視窗：掛在 body，層級 2000（確認視窗層）
export function ConfirmPop({
  title,
  text,
  onOk,
  onCancel,
}: {
  title: string
  text?: ReactNode
  onOk: () => void
  onCancel: () => void
}) {
  return createPortal(
    <div className="rtc-backdrop" onClick={onCancel}>
      <div className="rtc-box" role="alertdialog" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <p className="rtc-title">{title}</p>
        {text && <div className="rtc-text">{text}</div>}
        <div className="rtc-btns">
          <button type="button" className="rtc-btn" onClick={onCancel}>
            取消
          </button>
          <button type="button" className="rtc-btn rtc-ok" onClick={onOk}>
            確定
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}

// 一個可點即改的格子裡的輸入框：離開欄位或按 Enter 就存，Esc 放棄
function CellInput({
  initial,
  label,
  mode,
  placeholder,
  onDone,
}: {
  initial: string
  label: string
  mode: 'text' | 'numeric' | 'decimal'
  placeholder?: string
  // value 為 null＝放棄；enter＝按 Enter 結束（新列用它跳到下一格）
  onDone: (value: string | null, enter: boolean) => void
}) {
  const [value, setValue] = useState(initial)
  const [how, setHow] = useState<'blur' | 'enter' | 'esc'>('blur')
  function key(e: KeyboardEvent<HTMLInputElement>) {
    if (e.nativeEvent.isComposing) return // 中文輸入法選字中的 Enter 不算
    if (e.key !== 'Enter' && e.key !== 'Escape') return
    e.preventDefault()
    e.stopPropagation()
    const next = e.key === 'Enter' ? 'enter' : 'esc'
    const el = e.currentTarget
    setHow(next)
    window.setTimeout(() => el.blur(), 0)
  }
  return (
    <input
      className={`rt-in${mode === 'text' ? '' : ' rt-num'}`}
      autoFocus
      value={value}
      inputMode={mode}
      enterKeyHint="done"
      maxLength={mode === 'text' ? 20 : 8}
      placeholder={placeholder}
      aria-label={label}
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => setValue(e.target.value)}
      onKeyDown={key}
      onBlur={() => onDone(how === 'esc' ? null : value, how === 'enter')}
    />
  )
}

type Field = 'name' | 'num' | 'per'
type Cell = { id: string; field: Field }

export default function RowsTable({
  kind,
  rows,
  onChange,
  resNames,
  gameBgg,
  live,
  addSignal,
  onAddHandled,
  noTemplates = false,
}: {
  kind: 'resource' | 'score'
  rows: SheetRow[]
  onChange: (rows: SheetRow[]) => void
  resNames: string[]
  // 知道是哪款遊戲（開桌設定）時：可載入官方範本、把目前設定存成專屬工具
  gameBgg?: string | null
  gameName?: string
  // 遊戲進行中：「＋」在工具標題列（用 addSignal 通知），歷史設定只在還沒有任何列時出現
  live?: boolean
  addSignal?: number
  onAddHandled?: () => void
  // 小工具自己有歷史工具與表單清單：不顯示這裡的「官方範本」「歷史設定」鈕
  noTemplates?: boolean
}) {
  const isRes = kind === 'resource'
  const [pending, setPending] = useState<SheetRow | null>(null)
  const [cell, setCell] = useState<Cell | null>(null)
  const [pickFor, setPickFor] = useState<string | null>(null)
  const [asking, setAsking] = useState<SheetRow | null>(null)
  const [msg, setMsg] = useState('')
  const [showTpl, setShowTpl] = useState(false)
  const [tpls, setTpls] = useState<SheetTemplate[] | null>(null)
  const [tplMsg, setTplMsg] = useState('')

  const isNew = pending !== null && !rows.some((r) => r.id === pending.id)
  const list = isNew && pending ? [...rows, pending] : rows
  const full = list.length >= MAX_ROWS
  const showExtras = !noTemplates && (!live || rows.length === 0)
  const showSource = !isRes && (resNames.length > 0 || rows.some((r) => r.from))

  useEffect(() => {
    if (!gameBgg) return
    let off = false
    void loadTemplates(isRes ? 'resource' : 'score').then((res) => {
      if (!off && res) setTpls(res)
    })
    return () => {
      off = true
    }
  }, [gameBgg, isRes])

  function addRow() {
    setMsg('')
    if (isNew && pending) {
      setPickFor(pending.id)
      return
    }
    if (rows.length >= MAX_ROWS) {
      setMsg(`最多 ${MAX_ROWS} 列。`)
      return
    }
    const row: SheetRow = {
      id: newRowId(),
      name: '',
      icon: '⭐',
      kind: isRes ? 'count' : 'score',
      sign: 1,
      mult: 1,
      init: 0,
    }
    setPending(row)
    setCell(null)
    // 新列的圖示面板預設收起來，點圖示格才展開
    setPickFor(null)
  }

  useEffect(() => {
    if (!addSignal) return
    addRow()
    onAddHandled?.()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [addSignal])

  function nameTaken(id: string, name: string): boolean {
    return rows.some((r) => r.id !== id && r.name.trim() === name)
  }

  // 改某一列：已存在的列直接寫回；新列要有名稱才寫進 rows
  function patch(id: string, p: Partial<SheetRow>) {
    if (rows.some((r) => r.id === id)) {
      onChange(rows.map((r) => (r.id === id ? { ...r, ...p } : r)))
      return
    }
    if (!pending || pending.id !== id) return
    const next = { ...pending, ...p }
    setPending(next)
    if (next.name.trim()) onChange([...rows, next])
  }

  function finish(row: SheetRow, field: Field, value: string | null, enter: boolean) {
    // 只清掉自己這一格：使用者可能已經點到別格了
    setCell((cur) => (cur && cur.id === row.id && cur.field === field ? null : cur))
    if (value === null) return
    if (field === 'name') {
      const name = value.trim()
      if (!name) {
        if (rows.some((r) => r.id === row.id)) setMsg('名稱不能空白，已保留原本的名稱。')
        return
      }
      if (nameTaken(row.id, name)) {
        setMsg(`已經有「${name}」了，換一個名稱。`)
        return
      }
      setMsg('')
      if (name !== row.name) patch(row.id, { name })
      if (enter) setCell({ id: row.id, field: 'num' })
      return
    }
    if (value.trim() === '') return
    const n = Number(value)
    if (!Number.isFinite(n)) return
    if (field === 'num') {
      if (isRes) {
        const init = clampValue(n)
        if (init !== row.init) patch(row.id, { init })
      } else if (n !== row.mult) patch(row.id, { mult: n })
      return
    }
    const per = Math.max(1, Math.round(n))
    if (per !== (row.per ?? 1)) patch(row.id, { per })
  }

  function pickDone(row: SheetRow, p: Partial<SheetRow>) {
    setPickFor(null)
    setMsg('')
    patch(row.id, p)
    // 新列：選完圖示接著命名（常用資源已帶好名稱，仍可再改）
    if (!rows.some((r) => r.id === row.id)) setCell({ id: row.id, field: 'name' })
  }

  function trash(row: SheetRow) {
    if (!rows.some((r) => r.id === row.id)) {
      setPending(null)
      setCell(null)
      setPickFor(null)
      return
    }
    setAsking(row)
  }

  // 列上移／下移：只換位置，列的 id 不變，所以每位玩家的數字與「取自資源」都不會亂
  function move(id: string, dir: -1 | 1) {
    const i = rows.findIndex((r) => r.id === id)
    const j = i + dir
    if (i < 0 || j < 0 || j >= rows.length) return
    const next = [...rows]
    ;[next[i], next[j]] = [next[j], next[i]]
    onChange(next)
  }

  // 常用資源「整組加入」：這一組裡還沒有的名稱全部加成新列（已有同名的跳過，超過上限就截掉）
  function addGroup(items: PresetItem[]) {
    setMsg('')
    const taken = new Set(rows.map((r) => r.name.trim()))
    const fresh = items.filter((it) => !taken.has(it.name)).slice(0, Math.max(0, MAX_ROWS - rows.length))
    if (fresh.length === 0) {
      setMsg(`這一組已經都加過了，或已達上限 ${MAX_ROWS} 列。`)
      return
    }
    const added = fresh.map((it): SheetRow => ({ id: newRowId(), name: it.name, icon: it.icon, kind: 'count', sign: 1, mult: 1, init: 0 }))
    setPending(null)
    setPickFor(null)
    setCell(null)
    onChange([...rows, ...added])
  }

  function remove(id: string) {
    setAsking(null)
    setPickFor(null)
    setCell(null)
    if (pending?.id === id) setPending(null)
    onChange(rows.filter((r) => r.id !== id))
  }

  async function openTemplates() {
    setShowTpl((v) => !v)
    if (tpls !== null) {
      if (tpls.length === 0) setTplMsg('還沒有歷史設定。')
      return
    }
    const res = await loadTemplates(isRes ? 'resource' : 'score')
    if (res === null) {
      setTplMsg('讀不到歷史設定。')
      return
    }
    setTpls(res)
    if (res.length === 0) setTplMsg('還沒有歷史設定。')
  }

  const shownTpls: SheetTemplate[] | null = tpls
    ? gameBgg
      ? (() => {
          const s = splitByGame(tpls, gameBgg)
          return [...s.game, ...s.rest]
        })()
      : tpls
    : null

  const officialTpl: SheetTemplate | undefined =
    gameBgg && tpls ? splitByGame(tpls, gameBgg).game.find((t) => t.isOfficial) : undefined

  function applyTemplate(t: SheetTemplate) {
    if (t.id) void useTemplateOnce(t.id)
    setPending(null)
    setCell(null)
    setPickFor(null)
    onChange(t.rows.map((r): SheetRow => ({ ...r, id: newRowId(), kind: isRes ? 'count' : 'score' })))
    setShowTpl(false)
  }

  const isCell = (id: string, field: Field) => cell?.id === id && cell.field === field

  return (
    <div className="rt-root">
      <div className={`rt-grid rt-headrow${isRes ? '' : ' rt-score'}`}>
        <span className="rt-headname">{isRes ? '資源' : '計分項目'}</span>
        <span>{isRes ? '起始' : '每個幾分'}</span>
        <span />
      </div>

      {list.length === 0 && <p className="rt-empty">還沒有{isRes ? '資源' : '計分項目'}。</p>}

      {list.map((r) => (
        // 手機：整列往右滑出「刪除」，點一下就刪（不再跳確認）；電腦：右邊垃圾桶鈕，跳確認視窗
        <SwipeRow key={r.id} onDelete={() => (rows.some((x) => x.id === r.id) ? remove(r.id) : trash(r))}>
        <div className="rt-item">
          <div className={`rt-grid${isRes ? '' : ' rt-score'}`}>
            <button
              type="button"
              className="rt-icon"
              aria-label={`選擇${r.name || '新項目'}的圖示`}
              aria-expanded={pickFor === r.id}
              onClick={() => setPickFor(pickFor === r.id ? null : r.id)}
            >
              <IconView icon={r.icon} />
            </button>

            {isCell(r.id, 'name') ? (
              <CellInput
                initial={r.name}
                label="名稱"
                mode="text"
                placeholder={isRes ? '資源名稱' : '項目名稱'}
                onDone={(v, enter) => finish(r, 'name', v, enter)}
              />
            ) : (
              <button type="button" className={`rt-cell${r.name ? '' : ' rt-ph'}`} onClick={() => setCell({ id: r.id, field: 'name' })}>
                {r.name || (isRes ? '點這裡命名' : '點這裡輸入項目')}
              </button>
            )}

            <span className="rt-value">
              {!isRes && (
                <button
                  type="button"
                  className="rt-sign"
                  aria-label={r.sign === 1 ? '目前加分，點一下改扣分' : '目前扣分，點一下改加分'}
                  onClick={() => patch(r.id, { sign: r.sign === 1 ? -1 : 1 })}
                >
                  {r.sign === 1 ? '＋' : '－'}
                </button>
              )}
              {isCell(r.id, 'num') ? (
                <CellInput
                  initial={String(isRes ? r.init : r.mult)}
                  label={isRes ? '起始數量' : '每個幾分'}
                  mode={isRes ? 'numeric' : 'decimal'}
                  onDone={(v, enter) => finish(r, 'num', v, enter)}
                />
              ) : (
                <button type="button" className="rt-cell rt-numcell" onClick={() => setCell({ id: r.id, field: 'num' })}>
                  {isRes ? r.init : r.mult}
                </button>
              )}
            </span>

            <span className="rt-ops">
              {rows.some((x) => x.id === r.id) && rows.length > 1 && (
                <span className="rt-mv">
                  <button
                    type="button"
                    className="rt-arrow"
                    aria-label={`${r.name || '這一列'}往上移`}
                    disabled={rows[0]?.id === r.id}
                    onClick={() => move(r.id, -1)}
                  >
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M6 15l6-6 6 6" />
                    </svg>
                  </button>
                  <button
                    type="button"
                    className="rt-arrow"
                    aria-label={`${r.name || '這一列'}往下移`}
                    disabled={rows[rows.length - 1]?.id === r.id}
                    onClick={() => move(r.id, 1)}
                  >
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M6 9l6 6 6-6" />
                    </svg>
                  </button>
                </span>
              )}
              <button type="button" className="ui-iconbtn sw-desk-only" aria-label={`移除${r.name || '這一列'}`} onClick={() => trash(r)}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M4 7h16M10 11v6M14 11v6M6 7l1 12h10l1-12M9 7V4h6v3" />
                </svg>
              </button>
            </span>
          </div>

          {showSource && (
            <div className="rt-source">
              <select
                className="rt-in rt-select"
                aria-label="取自資源（選填）"
                value={r.from ?? ''}
                onChange={(e) => patch(r.id, { from: e.target.value || undefined, per: r.per ?? 1 })}
              >
                <option value="">手動輸入</option>
                {r.from && !resNames.includes(r.from) && <option value={r.from}>取自資源：{r.from}（目前沒有這項資源）</option>}
                {resNames.map((n) => (
                  <option key={n} value={n}>
                    取自資源：{n}
                  </option>
                ))}
              </select>
              {r.from && (
                <span className="rt-per">
                  每
                  {isCell(r.id, 'per') ? (
                    <CellInput initial={String(r.per ?? 1)} label="每幾個" mode="numeric" onDone={(v, enter) => finish(r, 'per', v, enter)} />
                  ) : (
                    <button type="button" className="rt-cell rt-numcell" onClick={() => setCell({ id: r.id, field: 'per' })}>
                      {r.per ?? 1}
                    </button>
                  )}
                  個
                </span>
              )}
            </div>
          )}

          {pickFor === r.id && (
            <IconPresetPicker
              onPreset={isRes ? (it) => pickDone(r, { name: it.name, icon: it.icon }) : undefined}
              onGroup={isRes ? addGroup : undefined}
              isUsed={(name) => nameTaken(r.id, name)}
              onIcon={(icon) => pickDone(r, { icon })}
            />
          )}
        </div>
        </SwipeRow>
      ))}

      {msg && <p className="rt-error">{msg}</p>}

      {(!live || (showExtras && rows.length === 0)) && (
        <div className="gtb-btnrow">
          {!live && (
            <button type="button" className="gtb-btn" aria-label={isRes ? '新增資源' : '新增計分項目'} disabled={full} onClick={addRow}>
              ＋
            </button>
          )}
          {showExtras && officialTpl && (
            <button type="button" className="gtb-btn" onClick={() => applyTemplate(officialTpl)}>
              載入這款遊戲的官方範本
            </button>
          )}
          {showExtras && (
            <button type="button" className="gtb-btn" onClick={() => void openTemplates()}>
              {showTpl ? '收起歷史設定' : '歷史設定'}
            </button>
          )}
        </div>
      )}

      {showTpl && showExtras && (
        <div className="gtb-presets">
          {tpls === null && !tplMsg && <p className="rt-empty">讀取中…</p>}
          {tplMsg && <p className="rt-empty">{tplMsg}</p>}
          {rows.length > 0 && <p className="rt-error">套用歷史設定會取代目前列出的項目。</p>}
          {shownTpls?.map((t) => (
            <button key={t.id ?? t.title} type="button" className="gtb-tpl" onClick={() => applyTemplate(t)}>
              {t.title}（{t.rows.length} 列
              {gameBgg && t.bggName === gameBgg ? '・這款遊戲' : ''}
              {(t.useCount ?? 0) > 0 ? `・用過 ${t.useCount} 次` : ''}）
            </button>
          ))}
        </div>
      )}

      {asking && (
        <ConfirmPop
          title={`刪掉「${asking.name}」嗎？`}
          text={isRes ? '每位玩家的這項數量不會再顯示；用它換算分數的計分項目會變成手動輸入。' : '這個項目的分數不會再算進總分。'}
          onOk={() => remove(asking.id)}
          onCancel={() => setAsking(null)}
        />
      )}
    </div>
  )
}
