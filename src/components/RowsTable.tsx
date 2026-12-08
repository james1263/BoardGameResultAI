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
// 版面像實體計分紙：左邊一欄圓形圖示，右邊是格子；計分表每列圖示後面有「＋／－」，資源計數器右邊是起始數量。
// 「＋」在最後一個圖示的正下方，按了直接多一列；點圖示開小視窗：選圖示、加分或扣分、名稱（選填）、刪除。
// 名稱選填：沒填時系統自動給「項目N／資源N」，只在內部對應用，畫面不顯示。表格外右側有上移／下移，電腦另有垃圾桶，手機右滑刪除。
// 不再有倍率（每個幾分）與「取自資源」：計分表每列就是一個項目，玩的時候直接填總分。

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

// 名稱沒填時的自動名稱：資料庫、總分、資源對應都靠名稱，所以一定要有，但畫面不顯示
const AUTO_RE = /^(項目|資源)\d+$/
function isAuto(name: string): boolean {
  return AUTO_RE.test(name.trim())
}
function autoName(rows: SheetRow[], isRes: boolean): string {
  const base = isRes ? '資源' : '項目'
  const taken = new Set(rows.map((r) => r.name.trim()))
  for (let n = 1; n <= MAX_ROWS + 1; n += 1) {
    if (!taken.has(`${base}${n}`)) return `${base}${n}`
  }
  return `${base}${rows.length + 1}`
}

const TRASH_PATH = 'M4 7h16M10 11v6M14 11v6M6 7l1 12h10l1-12M9 7V4h6v3'

// 起始數量格：離開欄位或按 Enter 就存，Esc 放棄
function CellInput({ initial, label, onDone }: { initial: string; label: string; onDone: (value: string | null) => void }) {
  const [value, setValue] = useState(initial)
  const [how, setHow] = useState<'blur' | 'enter' | 'esc'>('blur')
  function key(e: KeyboardEvent<HTMLInputElement>) {
    if (e.nativeEvent.isComposing) return
    if (e.key !== 'Enter' && e.key !== 'Escape') return
    e.preventDefault()
    e.stopPropagation()
    const el = e.currentTarget
    setHow(e.key === 'Enter' ? 'enter' : 'esc')
    window.setTimeout(() => el.blur(), 0)
  }
  return (
    <input
      className="rtb-in"
      autoFocus
      value={value}
      inputMode="numeric"
      enterKeyHint="done"
      maxLength={8}
      aria-label={label}
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => setValue(e.target.value)}
      onKeyDown={key}
      onBlur={() => onDone(how === 'esc' ? null : value)}
    />
  )
}

// 點圖示開的小視窗：掛在 body，層級 2000（確認視窗層），自己帶配色
function RowPop({
  row,
  isRes,
  isTaken,
  makeAuto,
  onPatch,
  onGroup,
  onDelete,
  onClose,
}: {
  row: SheetRow
  isRes: boolean
  isTaken: (name: string) => boolean
  makeAuto: () => string
  onPatch: (p: Partial<SheetRow>) => void
  onGroup: (items: PresetItem[]) => void
  onDelete: () => void
  onClose: () => void
}) {
  const [draft, setDraft] = useState(isAuto(row.name) ? '' : row.name)
  const [msg, setMsg] = useState('')

  // 名稱空白＝沒有名字（自動名稱）；有填就要不和別列重複
  function commit(): boolean {
    const name = draft.trim()
    if (name === '') {
      if (!isAuto(row.name)) onPatch({ name: makeAuto() })
      setMsg('')
      return true
    }
    if (name === row.name) return true
    if (isTaken(name)) {
      setMsg(`已經有「${name}」了，換一個名稱。`)
      return false
    }
    onPatch({ name })
    setMsg('')
    return true
  }

  function close() {
    if (commit()) onClose()
  }

  return createPortal(
    <div className="rtp-backdrop" onClick={close}>
      <div className="rtp-box" role="dialog" aria-label="編輯項目" onClick={(e) => e.stopPropagation()}>
        <div className="rtp-head">
          <span className="rtp-icon">
            <IconView icon={row.icon} />
          </span>
          <input
            className="rtp-name"
            value={draft}
            maxLength={20}
            placeholder="名稱（選填）"
            aria-label="名稱（選填）"
            onChange={(e) => setDraft(e.target.value)}
            onBlur={() => void commit()}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) return
              if (e.key === 'Enter') e.currentTarget.blur()
            }}
          />
          <button type="button" className="rtp-done" onClick={close}>
            完成
          </button>
        </div>
        {!isRes && (
          <div className="rtp-sign" role="group" aria-label="加分或扣分">
            <button type="button" className={row.sign === 1 ? 'on' : ''} onClick={() => onPatch({ sign: 1 })}>
              ＋ 加分
            </button>
            <button type="button" className={row.sign === -1 ? 'on neg' : ''} onClick={() => onPatch({ sign: -1 })}>
              － 扣分
            </button>
          </div>
        )}
        {msg && <p className="rtp-error">{msg}</p>}
        <div className="rtp-body">
          <IconPresetPicker
            onPreset={
              isRes
                ? (it) => {
                    setDraft(it.name)
                    setMsg('')
                    onPatch({ name: it.name, icon: it.icon })
                  }
                : undefined
            }
            onGroup={isRes ? onGroup : undefined}
            isUsed={isTaken}
            onIcon={(icon) => onPatch({ icon })}
          />
        </div>
        <button type="button" className="rtp-del" onClick={onDelete}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d={TRASH_PATH} />
          </svg>
          刪除
        </button>
      </div>
    </div>,
    document.body,
  )
}

export default function RowsTable({
  kind,
  rows,
  onChange,
  gameBgg,
  live,
  addSignal,
  onAddHandled,
  noTemplates = false,
  cols,
}: {
  kind: 'resource' | 'score'
  rows: SheetRow[]
  onChange: (rows: SheetRow[]) => void
  // 舊版「取自資源」用的資源名單：已不使用，呼叫端可以不傳（傳了也沒關係）
  resNames?: string[]
  // 知道是哪款遊戲（開桌設定）時：可載入官方範本、把目前設定存成專屬工具
  gameBgg?: string | null
  gameName?: string
  // 遊戲進行中：「＋」在工具標題列（用 addSignal 通知），歷史設定只在還沒有任何列時出現
  live?: boolean
  addSignal?: number
  onAddHandled?: () => void
  // 小工具自己有歷史工具與表單清單：不顯示這裡的「官方範本」「歷史設定」鈕
  noTemplates?: boolean
  // 計分表預覽要畫幾格（＝玩家人數，1～8 格）；呼叫端拿不到人數時不傳，畫 4 格
  cols?: number
}) {
  const isRes = kind === 'resource'
  const [pop, setPop] = useState<string | null>(null)
  const [numCell, setNumCell] = useState<string | null>(null)
  const [asking, setAsking] = useState<SheetRow | null>(null)
  const [msg, setMsg] = useState('')
  const [showTpl, setShowTpl] = useState(false)
  const [tpls, setTpls] = useState<SheetTemplate[] | null>(null)
  const [tplMsg, setTplMsg] = useState('')

  const full = rows.length >= MAX_ROWS
  const previewCols = Math.max(1, Math.min(8, Math.round(cols ?? 4)))
  const showExtras = !noTemplates && (!live || rows.length === 0)
  const popRow = pop ? rows.find((r) => r.id === pop) : undefined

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

  // 按「＋」：馬上多一列（自動名稱、預設圖示），點圖示才改
  function addRow() {
    setMsg('')
    if (rows.length >= MAX_ROWS) {
      setMsg(`最多 ${MAX_ROWS} 列。`)
      return
    }
    const row: SheetRow = {
      id: newRowId(),
      name: autoName(rows, isRes),
      icon: '⭐',
      kind: isRes ? 'count' : 'score',
      sign: 1,
      mult: 1,
      init: 0,
    }
    onChange([...rows, row])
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

  function patch(id: string, p: Partial<SheetRow>) {
    onChange(rows.map((r) => (r.id === id ? { ...r, ...p } : r)))
  }

  function finishNum(row: SheetRow, value: string | null) {
    setNumCell((cur) => (cur === row.id ? null : cur))
    if (value === null || value.trim() === '') return
    const n = Number(value)
    if (!Number.isFinite(n)) return
    const init = clampValue(n)
    if (init !== row.init) patch(row.id, { init })
  }

  function remove(id: string) {
    setAsking(null)
    setPop(null)
    setNumCell(null)
    onChange(rows.filter((r) => r.id !== id))
  }

  // 列上移／下移：只換位置，列的 id 不變，所以每位玩家的數字都不會亂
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
    setPop(null)
    setNumCell(null)
    onChange([...rows, ...added])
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
    setPop(null)
    setNumCell(null)
    onChange(t.rows.map((r): SheetRow => ({ ...r, id: newRowId(), kind: isRes ? 'count' : 'score' })))
    setShowTpl(false)
  }

  const shownName = (r: SheetRow) => (isAuto(r.name) ? '' : r.name)

  return (
    <div className="rtb-root">
      <div className="rtb-table">
        {/* 表格最上面那條線（和每一列同寬，右邊留給上移／下移欄） */}
        <div className="rtb-line" aria-hidden="true">
          <div className="rtb-tr rtb-top" />
          <span className="rtb-ops" />
        </div>

        {rows.map((r, i) => (
          // 手機：整列往右滑出「刪除」；電腦：表格外右側的垃圾桶，跳確認視窗
          <SwipeRow key={r.id} onDelete={() => remove(r.id)}>
            <div className="rtb-line">
              <div className="rtb-tr">
                <button type="button" className="rtb-icon" aria-label={`編輯${shownName(r) || '這一列'}`} onClick={() => setPop(r.id)}>
                  <span className="rtb-glyph">
                    <IconView icon={r.icon} />
                  </span>
                  {shownName(r) && <span className="rtb-nm">{shownName(r)}</span>}
                </button>
                {isRes ? (
                  numCell === r.id ? (
                    <CellInput initial={String(r.init)} label="起始數量" onDone={(v) => finishNum(r, v)} />
                  ) : (
                    <button type="button" className="rtb-num" aria-label="起始數量" onClick={() => setNumCell(r.id)}>
                      {r.init}
                    </button>
                  )
                ) : (
                  <>
                    <span className={`rtb-sg${r.sign === 1 ? '' : ' neg'}`} aria-label={r.sign === 1 ? '加分' : '扣分'}>
                      {r.sign === 1 ? '＋' : '－'}
                    </span>
                    {Array.from({ length: previewCols }, (_, k) => (
                      <span key={k} className="rtb-pc" aria-hidden="true" />
                    ))}
                  </>
                )}
              </div>
              <span className="rtb-ops">
                <span className="rtb-mv">
                  <button type="button" className="rtb-arrow" aria-label="往上移" disabled={i === 0} onClick={() => move(r.id, -1)}>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M6 15l6-6 6 6" />
                    </svg>
                  </button>
                  <button type="button" className="rtb-arrow" aria-label="往下移" disabled={i === rows.length - 1} onClick={() => move(r.id, 1)}>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M6 9l6 6 6-6" />
                    </svg>
                  </button>
                </span>
                <button type="button" className="ui-iconbtn sw-desk-only" aria-label="移除這一列" onClick={() => setAsking(r)}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d={TRASH_PATH} />
                  </svg>
                </button>
              </span>
            </div>
          </SwipeRow>
        ))}

        {/* 「＋」在最後一個圖示的正下方；遊戲進行中改用工具標題列的「＋」 */}
        {!live && (
          <div className="rtb-line">
            <div className="rtb-tr rtb-addtr">
              <button type="button" className="rtb-add" aria-label={isRes ? '新增資源' : '新增計分項目'} disabled={full} onClick={addRow}>
                ＋
              </button>
            </div>
            <span className="rtb-ops" />
          </div>
        )}
      </div>

      {msg && <p className="rtb-error">{msg}</p>}

      {showExtras && (
        <div className="gtb-btnrow">
          {officialTpl && (
            <button type="button" className="gtb-btn" onClick={() => applyTemplate(officialTpl)}>
              載入這款遊戲的官方範本
            </button>
          )}
          <button type="button" className="gtb-btn" onClick={() => void openTemplates()}>
            {showTpl ? '收起歷史設定' : '歷史設定'}
          </button>
        </div>
      )}

      {showTpl && showExtras && (
        <div className="gtb-presets">
          {tpls === null && !tplMsg && <p className="rtb-empty">讀取中…</p>}
          {tplMsg && <p className="rtb-empty">{tplMsg}</p>}
          {rows.length > 0 && <p className="rtb-error">套用歷史設定會取代目前列出的項目。</p>}
          {shownTpls?.map((t) => (
            <button key={t.id ?? t.title} type="button" className="gtb-tpl" onClick={() => applyTemplate(t)}>
              {t.title}（{t.rows.length} 列
              {gameBgg && t.bggName === gameBgg ? '・這款遊戲' : ''}
              {(t.useCount ?? 0) > 0 ? `・用過 ${t.useCount} 次` : ''}）
            </button>
          ))}
        </div>
      )}

      {popRow && (
        <RowPop
          key={popRow.id}
          row={popRow}
          isRes={isRes}
          isTaken={(name) => nameTaken(popRow.id, name)}
          makeAuto={() => autoName(rows.filter((r) => r.id !== popRow.id), isRes)}
          onPatch={(p) => patch(popRow.id, p)}
          onGroup={addGroup}
          onDelete={() => {
            setPop(null)
            setAsking(popRow)
          }}
          onClose={() => setPop(null)}
        />
      )}

      {asking && (
        <ConfirmPop
          title={`刪掉${shownName(asking) ? `「${shownName(asking)}」` : '這一列'}嗎？`}
          text={isRes ? '每位玩家的這項數量不會再顯示。' : '這個項目的分數不會再算進總分。'}
          onOk={() => remove(asking.id)}
          onCancel={() => setAsking(null)}
        />
      )}
    </div>
  )
}
