import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  MAX_ROWS,
  MAX_VALUE,
  checkVip,
  deleteTemplate,
  fmt,
  getResourceSnapshot,
  liveAmount,
  loadTemplates,
  newRowId,
  resourceNames,
  rowPoints,
  historyView,
  saveWithGame,
  setResourceSnapshot,
  splitByGame,
  subscribeResourceSnapshot,
  toolOf,
  useTemplateOnce,
  type PresetItem,
  type SheetRow,
  type SheetTemplate,
  type ToolKind,
} from '../lib/scoreSheet'
import IconPresetPicker from './IconPresetPicker'
import IconView from './IconView'
import { askConfirm } from '../lib/askConfirm'
import { HelpNote } from './HelpNote'
import '../styles/score-sheet.css'

// 兩個小工具共用這支元件：
//   tool="resource"＝資源計數器：每人每項資源用 ＋／− 記數量，不計分。
//   tool="score"   ＝計分表：每一列是算分項目（符號、每個算幾分），輸入數字後算總分與排名。
// 單機使用：數字只存這支手機的瀏覽器（已儲存的範本才會記），不寫資料庫；範本本身才存資料庫。
// 在小工具工作區裡：設定（範本清單與編輯）按「下一步」交給工作區；玩家名單由工作區共用；
// 計分表「取自資源」的列即時讀資源計數器的數字（資源被移除就顯示「資源已不存在」，改手動輸入）。

type Mode =
  | { name: 'list' }
  | { name: 'edit'; draft: SheetTemplate }

const RUN_KEY = 'boardgame-sheet-run|'

/* ───────────── 編輯範本 ───────────── */

type EditRow = {
  id: string
  name: string
  icon: string
  sign: 1 | -1
  multStr: string
  initStr: string
  linked: boolean
  fromStr: string
  perStr: string
}

function newEditRow(): EditRow {
  return {
    id: newRowId(),
    name: '',
    icon: '⭐',
    sign: 1,
    multStr: '1',
    initStr: '0',
    linked: false,
    fromStr: '',
    perStr: '1',
  }
}

function toEdit(rows: SheetRow[]): EditRow[] {
  if (rows.length === 0) return [newEditRow()]
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    icon: r.icon,
    sign: r.sign,
    multStr: fmt(r.mult),
    initStr: String(r.init),
    linked: Boolean(r.from),
    fromStr: r.from ?? '',
    perStr: String(r.per ?? 1),
  }))
}

// 資源計數器的列一律是「計數」、不計分；計分表的列一律是「只算分」
function fromEdit(rows: EditRow[], tool: ToolKind): SheetRow[] {
  return rows.map((r): SheetRow => {
    const m = parseFloat(r.multStr)
    const i = parseInt(r.initStr, 10)
    if (tool === 'resource') {
      return {
        id: r.id,
        name: r.name.trim(),
        icon: r.icon || '⭐',
        kind: 'count',
        sign: 1,
        mult: 1,
        init: Number.isFinite(i) ? Math.max(0, Math.min(MAX_VALUE, i)) : 0,
      }
    }
    const out: SheetRow = {
      id: r.id,
      name: r.name.trim(),
      icon: r.icon || '⭐',
      kind: 'score',
      sign: r.sign,
      mult: Number.isFinite(m) ? Math.max(-1000, Math.min(1000, m)) : 1,
      init: 0,
    }
    const from = r.linked ? r.fromStr.trim() : ''
    if (from) {
      const per = parseInt(r.perStr, 10)
      out.from = from
      out.per = Number.isFinite(per) ? Math.max(1, Math.min(MAX_VALUE, per)) : 1
    }
    return out
  })
}

export function SheetEditor({
  initial,
  tool,
  isVip,
  onBack,
  onUse,
  useLabel,
  onChanged,
  gameBgg,
  gameName,
  all,
  autoBind = false,
}: {
  initial: SheetTemplate
  tool: ToolKind
  isVip: boolean
  onBack: () => void
  onUse: (tpl: SheetTemplate) => void
  useLabel: string
  onChanged: () => void
  gameBgg?: string | null
  gameName: string
  all: SheetTemplate[]
  // 小工具已經選了遊戲：存檔直接綁這款，不再問「存成專屬或只存給自己」
  autoBind?: boolean
}) {
  const isRes = tool === 'resource'
  // 資源計數器還沒用過（沒有資料可帶入）就不顯示「取自資源計數器」；已經勾過的列照常顯示
  const hasSnap = getResourceSnapshot() !== null
  const [title, setTitle] = useState(initial.title)
  const [rows, setRows] = useState<EditRow[]>(() => toEdit(initial.rows))
  const [savedId, setSavedId] = useState<string | null>(initial.id)
  const [pickerFor, setPickerFor] = useState<string | null>(null)
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  // 按「下一步」後才問要不要儲存（只有 VIP）
  const [askSave, setAskSave] = useState(false)
  const [customName, setCustomName] = useState(initial.customName ?? '')
  // 分享給其他 VIP：儲存面板裡一直看得到的開關（預設關）
  const [shareIt, setShareIt] = useState(initial.isShared)

  function update(id: string, patch: Partial<EditRow>) {
    setRows((cur) => cur.map((r) => (r.id === id ? { ...r, ...patch } : r)))
  }

  // 整組加入：把這一組常用資源一次加成新列（沒填名稱的空白列會被取代、已有的名稱跳過）
  function addGroup(items: PresetItem[]) {
    setRows((cur) => {
      const kept = cur.filter((r) => r.name.trim() !== '')
      const have = new Set(kept.map((r) => r.name))
      const adds = items
        .filter((it) => !have.has(it.name))
        .map((it) => ({ ...newEditRow(), name: it.name, icon: it.icon }))
      const next = [...kept, ...adds].slice(0, MAX_ROWS)
      return next.length === 0 ? [newEditRow()] : next
    })
    setPickerFor(null)
  }

  function move(index: number, delta: number) {
    setRows((cur) => {
      const to = index + delta
      if (to < 0 || to >= cur.length) return cur
      const next = [...cur]
      const a = next[index]
      const b = next[to]
      if (!a || !b) return cur
      next[index] = b
      next[to] = a
      return next
    })
  }

  function check(): string {
    if (rows.length === 0) return '至少要有一列。'
    if (!rows.every((r) => r.name.trim().length > 0)) return '每一列都要填名稱。'
    if (tool === 'score' && rows.some((r) => r.linked && r.fromStr.trim() === '')) {
      return '勾了「取自資源」的列，要填資源名稱。'
    }
    return ''
  }

  function build(): SheetTemplate {
    return {
      id: savedId,
      title: title.trim() || '未命名表單',
      customName: gameBgg ? null : customName.trim().slice(0, 40) || null,
      bggName: initial.bggName,
      isOfficial: initial.isOfficial,
      isShared: shareIt,
      mine: true,
      rows: fromEdit(rows, tool),
      tool,
    }
  }

  // 儲存並使用：存檔（綁遊戲、名額、分享的詢問都在 saveWithGame 裡）後直接交給工作區
  async function persistAndUse() {
    const problem = check() || (title.trim() ? '' : '請先填表單名稱。')
    if (problem) {
      setMsg(problem)
      return
    }
    setBusy(true)
    setMsg('')
    const res = await saveWithGame({
      tpl: build(),
      gameBgg,
      gameName,
      all,
      askBind: !autoBind,
      askShare: false,
    })
    setBusy(false)
    if (!res.tpl) {
      if (res.message) setMsg(res.message)
      return
    }
    setSavedId(res.tpl.id)
    onChanged()
    onUse(res.tpl)
  }

  function startNext() {
    const problem = check()
    if (problem) {
      setMsg(problem)
      return
    }
    setMsg('')
    setAskSave(true)
  }

  function handleUse() {
    const problem = check()
    if (problem) {
      setMsg(problem)
      return
    }
    onUse(build())
  }

  async function handleDelete() {
    if (!savedId) return
    const ok = await askConfirm('確定刪除這份表單？刪除後無法復原。', {
      confirmText: '刪除',
      cancelText: '取消',
      danger: true,
    })
    if (!ok) return
    setBusy(true)
    await deleteTemplate(savedId)
    setBusy(false)
    onChanged()
    onBack()
  }

  return (
    <div className="ss-root">
      <div className="ss-bar">
        <span className="ss-bar-title">{savedId ? '編輯表單' : '新增表單'}</span>
        <span className="ss-bar-space" />
      </div>
      <datalist id="ss-res-names">
        {resourceNames().map((n) => (
          <option key={n} value={n} />
        ))}
      </datalist>
      <div className="ss-scroll">
        <label className="gt-field ss-title-field">
          名稱
          <input
            className="gt-input ss-grow"
            value={title}
            maxLength={40}
            placeholder={isRes ? '例：星河交匯 資源' : '例：星河交匯 終局'}
            onChange={(event) => setTitle(event.target.value)}
          />
        </label>

        <HelpNote
          text={
            isRes
              ? '資源計數器：遊戲中用 ＋／− 記每個人的資源數量，不計分。「起始」是開局時的數量。'
              : '計分表：每一列是一個算分項目，設好符號與「每個算幾分」，使用時只要輸入數字。'
          }
        />

        <ul className="ss-edit-list">
          {rows.map((row, index) => (
            <li key={row.id} className="ss-edit-row">
              <div className="ss-edit-line">
                <button
                  type="button"
                  className="ss-icon-btn"
                  aria-label="選擇圖示"
                  onClick={() => setPickerFor(pickerFor === row.id ? null : row.id)}
                >
                  <IconView icon={row.icon} />
                </button>
                <input
                  className="gt-input ss-grow"
                  value={row.name}
                  maxLength={20}
                  placeholder={isRes ? '名稱（例：金幣）' : '項目（例：建築）'}
                  onChange={(event) => update(row.id, { name: event.target.value })}
                />
                <button type="button" className="ss-mini" aria-label="上移" onClick={() => move(index, -1)}>
                  ↑
                </button>
                <button type="button" className="ss-mini" aria-label="下移" onClick={() => move(index, 1)}>
                  ↓
                </button>
                <button
                  type="button"
                  className="ss-mini ss-danger"
                  aria-label="刪除這列"
                  onClick={() => setRows((cur) => cur.filter((r) => r.id !== row.id))}
                >
                  ✕
                </button>
              </div>

              {pickerFor === row.id && (
                <IconPresetPicker
                  onPreset={
                    isRes
                      ? (it) => {
                          update(row.id, { name: it.name, icon: it.icon })
                          setPickerFor(null)
                        }
                      : undefined
                  }
                  onGroup={isRes ? addGroup : undefined}
                  isUsed={(name) => rows.some((r) => r.id !== row.id && r.name === name)}
                  onIcon={(icon) => {
                    update(row.id, { icon })
                    setPickerFor(null)
                  }}
                />
              )}

              {isRes ? (
                <div className="ss-edit-line ss-wrap">
                  <label className="gt-field">
                    起始
                    <input
                      className="gt-input ss-num"
                      inputMode="numeric"
                      value={row.initStr}
                      onChange={(event) => update(row.id, { initStr: event.target.value })}
                    />
                  </label>
                </div>
              ) : (
                <>
                <div className="ss-edit-line ss-wrap">
                  <div className="ss-seg" role="group" aria-label="加分或扣分">
                    <button
                      type="button"
                      className={row.sign === 1 ? 'on' : ''}
                      onClick={() => update(row.id, { sign: 1 })}
                    >
                      ＋
                    </button>
                    <button
                      type="button"
                      className={row.sign === -1 ? 'on neg' : ''}
                      onClick={() => update(row.id, { sign: -1 })}
                    >
                      −
                    </button>
                  </div>
                  <label className="gt-field">
                    {row.linked ? '算' : '每個'}
                    <input
                      className="gt-input ss-num"
                      inputMode="decimal"
                      value={row.multStr}
                      onChange={(event) => update(row.id, { multStr: event.target.value })}
                    />
                    分
                  </label>
                </div>
                {(hasSnap || row.linked) && (
                  <div className="ss-edit-line ss-wrap">
                    <label className="gt-check">
                      <input
                        type="checkbox"
                        checked={row.linked}
                        onChange={(event) => update(row.id, { linked: event.target.checked })}
                      />
                      取自資源計數器（選填，資源數字改了這裡會即時跟著變）
                    </label>
                  </div>
                )}
                {row.linked && (
                  <div className="ss-edit-line ss-wrap">
                    <label className="gt-field">
                      資源名稱
                      <input
                        className="gt-input ss-from"
                        value={row.fromStr}
                        maxLength={20}
                        placeholder="例：木頭"
                        list="ss-res-names"
                        onChange={(event) => update(row.id, { fromStr: event.target.value })}
                      />
                    </label>
                    <label className="gt-field">
                      每
                      <input
                        className="gt-input ss-num"
                        inputMode="numeric"
                        value={row.perStr}
                        onChange={(event) => update(row.id, { perStr: event.target.value })}
                      />
                      個
                    </label>
                  </div>
                )}
                </>
              )}
            </li>
          ))}
        </ul>

        <button
          type="button"
          className="gt-secondary ss-add"
          disabled={rows.length >= MAX_ROWS}
          onClick={() => setRows((cur) => [...cur, newEditRow()])}
        >
          ＋ 新增一列（{rows.length}／{MAX_ROWS}）
        </button>

        {msg && <p className="gt-msg ss-msg">{msg}</p>}

        <div className="gt-actions ss-actions">
          {isVip && askSave ? (
            <div className="ss-savebox">
              <p className="ss-section">要儲存這份表單嗎？</p>
              <p className="gt-hint">
                {gameBgg
                  ? `儲存後會成為「${gameName || gameBgg}」的專屬工具，下次可以快速套用。`
                  : '輸入遊戲名稱，下次在小工具右上角的時鐘可以快速套用（自訂名稱最多 5 份）。'}
              </p>
              {!gameBgg && (
                <input
                  className="gt-input"
                  value={customName}
                  maxLength={40}
                  placeholder="遊戲名稱（選填）"
                  aria-label="遊戲名稱"
                  onChange={(event) => setCustomName(event.target.value)}
                />
              )}
              <label className="ss-share">
                <input type="checkbox" checked={shareIt} onChange={(event) => setShareIt(event.target.checked)} />
                分享給其他 VIP（不顯示你的名字）
              </label>
              <button type="button" className="gt-primary" disabled={busy} onClick={() => void persistAndUse()}>
                {busy ? '儲存中…' : `儲存並${useLabel}`}
              </button>
              <button type="button" className="gt-secondary" disabled={busy} onClick={handleUse}>
                不儲存，{useLabel}
              </button>
            </div>
          ) : isVip ? (
            <button type="button" className="gt-primary" onClick={startNext}>
              {useLabel}
            </button>
          ) : (
            <>
              <button type="button" className="gt-primary" onClick={handleUse}>
                {useLabel}
              </button>
              <HelpNote text="儲存與分享需要 VIP；現在可以直接使用，但關掉後不會保留表單。" />
            </>
          )}
        </div>
        {isVip && savedId && initial.mine && (
          <button type="button" className="ss-link ss-reset" disabled={busy} onClick={() => void handleDelete()}>
            刪除這份表單
          </button>
        )}
      </div>
      <div className="ss-prevbar">
        <button
          type="button"
          className="gt-secondary"
          disabled={busy}
          onClick={() => (askSave ? setAskSave(false) : onBack())}
        >
          ‹ 上一步
        </button>
      </div>
    </div>
  )
}

/* ───────────── 使用：輸入與總分 ───────────── */

type Run = { values: Array<Record<string, number>> }

function makeValues(tpl: SheetTemplate): Record<string, number> {
  const v: Record<string, number> = {}
  for (const r of tpl.rows) if (r.kind === 'count') v[r.id] = r.init
  return v
}

function defaultRun(tpl: SheetTemplate, np: number): Run {
  return { values: Array.from({ length: np }, () => makeValues(tpl)) }
}

// 只讀回每位玩家的數字；玩家名單由工作區共用，不存在這裡
function loadRun(tpl: SheetTemplate, np: number): Run {
  const run = defaultRun(tpl, np)
  if (!tpl.id) return run
  try {
    const raw = localStorage.getItem(RUN_KEY + tpl.id)
    if (!raw) return run
    const p = JSON.parse(raw) as Partial<Run>
    if (!Array.isArray(p.values)) return run
    for (let i = 0; i < np; i += 1) {
      const saved = p.values[i] as Record<string, unknown> | undefined
      const target = run.values[i]
      if (saved && typeof saved === 'object' && target) {
        for (const r of tpl.rows) {
          const x = saved[r.id]
          if (typeof x === 'number' && Number.isFinite(x)) target[r.id] = x
        }
      }
    }
    return run
  } catch {
    return run
  }
}

export function PlayView({
  tpl,
  names,
  active,
  player,
  onPlayer,
}: {
  tpl: SheetTemplate
  names: string[]
  onNames?: (names: string[]) => void
  active: boolean
  // 資源計數器：由工作區左邊的玩家標籤決定現在看哪位（有傳 player 就不顯示上方玩家膠囊）
  player?: number
  onPlayer?: (p: number) => void
}) {
  const rows = tpl.rows
  // 資源計數器不計分：沒有總分分頁、沒有每列分數
  const isRes = toolOf(tpl) === 'resource'
  const np = names.length
  const byTabs = isRes && player !== undefined
  const [run, setRun] = useState<Run>(() => loadRun(tpl, np))
  const [tab, setTab] = useState<'input' | 'total'>('input')
  const [sel, setSel] = useState({ p: 0, i: 0 })
  const [open, setOpen] = useState<number | null>(null)
  const [confirmReset, setConfirmReset] = useState(false)
  const fresh = useRef(true)
  const resetTimer = useRef<number | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const refocus = useRef(false)
  const [typing, setTyping] = useState(false)
  const [, setTick] = useState(0)
  const [kbBottom, setKbBottom] = useState(0)

  // 資源計數器的數字一變，連動的計分列就重新算
  useEffect(() => subscribeResourceSnapshot(() => setTick((n) => n + 1)), [])

  useEffect(() => {
    if (!tpl.id) return
    try {
      localStorage.setItem(RUN_KEY + tpl.id, JSON.stringify(run))
    } catch {
      // 存不了就算了
    }
  }, [run, tpl.id])

  // 玩家人數（工作區共用）變了：這個表的數字跟著補齊或截掉
  useEffect(() => {
    setRun((prev) => {
      if (prev.values.length === np) return prev
      const values = prev.values.slice(0, np)
      while (values.length < np) values.push(makeValues(tpl))
      return { values }
    })
    setSel((cur) => (cur.p > np - 1 ? { p: np - 1, i: 0 } : cur))
  }, [np, tpl])

  // 左邊玩家標籤換人：跟著切到那位玩家的第一列
  useEffect(() => {
    if (!byTabs || player === undefined) return
    setSel((cur) => (cur.p === player || player > np - 1 ? cur : { p: player, i: 0 }))
    fresh.current = true
  }, [byTabs, player, np])

  // 資源計數器：把目前數量放進記憶體，計分表「取自資源」的列即時讀
  useEffect(() => {
    if (!isRes) return
    setResourceSnapshot(tpl.title, rows, names, run.values)
  }, [isRes, tpl.title, rows, names, run])

  useEffect(
    () => () => {
      if (resetTimer.current !== null) window.clearTimeout(resetTimer.current)
    },
    [],
  )

  useEffect(() => {
    const wantFocus = refocus.current
    refocus.current = false
    if (!active || tab !== 'input') return
    const el = rootRef.current?.querySelector('[data-ss-active="1"]')
    el?.scrollIntoView({ block: 'nearest' })
    // 在輸入框按 Enter（手機鍵盤的「下一個」）：移到下一格並直接開始輸入
    if (wantFocus) el?.querySelector<HTMLInputElement>('input.ss-val')?.focus()
  }, [sel, tab, active])

  // 連動的列：資源還在 → 用資源換算的數字（不能手動改）；資源不在 → 手動輸入
  function isLive(row: SheetRow, p: number): boolean {
    return !isRes && liveAmount(row, p).state === 'ok'
  }

  function valueOf(p: number, id: string): number | undefined {
    const row = rows.find((r) => r.id === id)
    if (row && !isRes) {
      const live = liveAmount(row, p)
      if (live.state === 'ok') return live.value
    }
    return run.values[p]?.[id]
  }

  function totalOf(p: number): number {
    let sum = 0
    for (const r of rows) sum += rowPoints(r, valueOf(p, r.id) ?? 0)
    return sum
  }

  function setVal(p: number, id: string, n: number) {
    setRun((prev) => ({
      ...prev,
      values: prev.values.map((v, k) => (k === p ? { ...v, [id]: n } : v)),
    }))
  }

  function goto(p: number, i: number) {
    setSel({ p, i })
    fresh.current = true
    if (byTabs && onPlayer && p !== sel.p) onPlayer(p)
  }

  function press(d: number) {
    const row = rows[sel.i]
    if (!row || isLive(row, sel.p)) return
    const base = fresh.current ? 0 : (valueOf(sel.p, row.id) ?? 0)
    fresh.current = false
    setVal(sel.p, row.id, Math.min(MAX_VALUE, base * 10 + d))
  }

  function backspace() {
    const row = rows[sel.i]
    if (!row || isLive(row, sel.p)) return
    const base = fresh.current ? 0 : (valueOf(sel.p, row.id) ?? 0)
    fresh.current = false
    setVal(sel.p, row.id, Math.floor(base / 10))
  }

  function next() {
    if (sel.i < rows.length - 1) goto(sel.p, sel.i + 1)
    else if (sel.p < np - 1) goto(sel.p + 1, 0)
    else if (!isRes) setTab('total')
  }

  function prev() {
    if (sel.i > 0) goto(sel.p, sel.i - 1)
    else if (sel.p > 0) goto(sel.p - 1, rows.length - 1)
  }

  function bump(i: number, d: number) {
    const row = rows[i]
    if (!row) return
    const v = valueOf(sel.p, row.id) ?? 0
    setVal(sel.p, row.id, Math.max(0, Math.min(MAX_VALUE, v + d)))
    goto(sel.p, i)
  }

  // 鍵盤上方工具列：找上一個／下一個可輸入的格子（跳過連動列）
  function findHop(dir: 1 | -1): { p: number; i: number } | null {
    let p = sel.p
    let i = sel.i
    for (;;) {
      i += dir
      if (i >= rows.length) {
        p += 1
        i = 0
      } else if (i < 0) {
        p -= 1
        i = rows.length - 1
      }
      if (p < 0 || p >= np) return null
      const row = rows[i]
      if (row && !isLive(row, p)) return { p, i }
    }
  }

  function hop(dir: 1 | -1) {
    const to = findHop(dir)
    if (!to) return
    refocus.current = true
    goto(to.p, to.i)
  }

  // 鍵盤打開時，把工具列貼在鍵盤正上方
  useEffect(() => {
    if (!typing || !active) return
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
  }, [typing, active])

  function handleReset() {
    if (!confirmReset) {
      setConfirmReset(true)
      if (resetTimer.current !== null) window.clearTimeout(resetTimer.current)
      resetTimer.current = window.setTimeout(() => setConfirmReset(false), 3000)
      return
    }
    setConfirmReset(false)
    setRun((prev) => ({ ...prev, values: prev.values.map(() => makeValues(tpl)) }))
    setTab('input')
    goto(0, 0)
  }

  // 電腦版：直接打數字、Backspace、Enter（下一格）、上下鍵
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const t = event.target as HTMLElement | null
      if (t && ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName)) return
      if (!active || tab !== 'input') return
      if (event.key.length === 1 && event.key >= '0' && event.key <= '9') {
        press(Number(event.key))
        event.preventDefault()
      } else if (event.key === 'Backspace') {
        backspace()
        event.preventDefault()
      } else if (event.key === 'Enter' || event.key === 'ArrowDown') {
        next()
        event.preventDefault()
      } else if (event.key === 'ArrowUp') {
        prev()
        event.preventDefault()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  function liveText(row: SheetRow, p: number): string {
    if (!row.from) return ''
    const per = (row.per ?? 1) > 1 ? `，每 ${row.per} 個` : ''
    return liveAmount(row, p).state === 'ok'
      ? `・即時取自「${row.from}」${per}`
      : `・資源「${row.from}」已不存在，請手動輸入`
  }

  const noFocus = (event: { preventDefault: () => void }) => event.preventDefault()

  // 總分排行（同分同名次）
  const ranked = names
    .map((name, p) => ({ p, name, total: totalOf(p) }))
    .sort((a, b) => b.total - a.total)
  const rankNo = ranked.map((item, k) => {
    let r = k + 1
    while (r > 1 && ranked[r - 2] && ranked[r - 2]?.total === item.total) r -= 1
    return r
  })


  return (
    <div className="ss-root" ref={rootRef}>
      <div className="ss-bar">
        <span className="ss-bar-title">{byTabs ? `${tpl.title}・${names[sel.p] ?? ''}` : tpl.title}</span>
        {!isRes && (
          <div className="ss-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'input'}
              className={tab === 'input' ? 'on' : ''}
              onClick={() => setTab('input')}
            >
              輸入
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'total'}
              className={tab === 'total' ? 'on' : ''}
              onClick={() => setTab('total')}
            >
              總分
            </button>
          </div>
        )}
      </div>

      {tab === 'input' || isRes ? (
        <>
          {!byTabs && (
            <div className="ss-chips">
              {names.map((name, p) => (
                <button
                  key={p}
                  type="button"
                  className={`ss-chip${p === sel.p ? ' on' : ''}`}
                  onClick={() => goto(p, 0)}
                >
                  <span>{name}</span>
                  {!isRes && <b>{fmt(totalOf(p))}</b>}
                </button>
              ))}
            </div>
          )}

          <div
            className={`ss-scroll ss-play-scroll${typing ? ' ss-typing' : ''}`}
            onFocus={(event) => setTyping(event.target instanceof HTMLInputElement)}
            onBlur={() => setTyping(false)}
          >
            <ul className="ss-rows">
              {rows.map((row, i) => {
                const v = valueOf(sel.p, row.id)
                const active = i === sel.i
                return (
                  <li
                    key={row.id}
                    className={`ss-row${active ? ' on' : ''}`}
                    data-ss-active={active ? '1' : undefined}
                    onClick={() => goto(sel.p, i)}
                  >
                    <span className="ss-ico" aria-hidden="true">
                      <IconView icon={row.icon} />
                    </span>
                    <span className="ss-name">
                      {row.name}
                      {!isRes && (
                        <small className={row.sign === -1 ? 'neg' : ''}>
                          {row.sign === -1 ? '−' : '＋'}
                          {fmt(row.mult)} 分
                          {liveText(row, sel.p)}
                        </small>
                      )}
                    </span>
                    {row.kind === 'count' && (
                      <button
                        type="button"
                        className="ss-step"
                        aria-label={`${row.name}減 1`}
                        onMouseDown={noFocus}
                        onClick={(event) => {
                          event.stopPropagation()
                          bump(i, -1)
                        }}
                      >
                        −
                      </button>
                    )}
                    {isLive(row, sel.p) ? (
                      <span className="ss-val ss-live">{v === undefined ? '–' : v}</span>
                    ) : (
                      <input
                        className="ss-val"
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        enterKeyHint="next"
                        placeholder="–"
                        aria-label={`${row.name}數量`}
                        value={v === undefined ? '' : String(v)}
                        onFocus={(event) => {
                          goto(sel.p, i)
                          event.currentTarget.select()
                        }}
                        onChange={(event) => {
                          const digits = event.target.value.replace(/\D/g, '')
                          setVal(sel.p, row.id, digits === '' ? 0 : Math.min(MAX_VALUE, parseInt(digits, 10)))
                        }}
                        onKeyDown={(event) => {
                          if (event.key !== 'Enter') return
                          event.preventDefault()
                          const last = sel.i === rows.length - 1 && sel.p === np - 1
                          if (last && isRes) {
                            event.currentTarget.blur()
                            return
                          }
                          refocus.current = true
                          next()
                        }}
                      />
                    )}
                    {row.kind === 'count' && (
                      <button
                        type="button"
                        className="ss-step"
                        aria-label={`${row.name}加 1`}
                        onMouseDown={noFocus}
                        onClick={(event) => {
                          event.stopPropagation()
                          bump(i, 1)
                        }}
                      >
                        ＋
                      </button>
                    )}
                    {!isRes && <span className="ss-sub">{fmt(rowPoints(row, v ?? 0))}</span>}
                  </li>
                )
              })}
            </ul>
            <button type="button" className="ss-link ss-reset" onClick={handleReset}>
              {confirmReset ? '再按一次確定清空所有數字' : '清空所有數字'}
            </button>
          </div>
          {typing &&
            active &&
            createPortal(
              <div className="ss-kbbar" style={{ bottom: kbBottom }} role="toolbar" aria-label="輸入工具列">
                <button type="button" disabled={!findHop(-1)} onMouseDown={noFocus} onClick={() => hop(-1)}>
                  上一格
                </button>
                <button type="button" disabled={!findHop(1)} onMouseDown={noFocus} onClick={() => hop(1)}>
                  下一格
                </button>
                <button
                  type="button"
                  className="ss-kb-done"
                  onMouseDown={noFocus}
                  onClick={() => (document.activeElement as HTMLElement | null)?.blur()}
                >
                  完成
                </button>
              </div>,
              document.body,
            )}
        </>
      ) : (
        <div className="ss-scroll">
          <ul className="ss-rank">
            {ranked.map((item, k) => (
              <li key={item.p}>
                <button
                  type="button"
                  className="ss-rank-head"
                  onClick={() => setOpen(open === item.p ? null : item.p)}
                >
                  <span className="gt-rank-no">{rankNo[k]}</span>
                  <span className="ss-rank-name">{item.name}</span>
                  <b className="ss-rank-total">{fmt(item.total)}</b>
                </button>
                {open === item.p && (
                  <ul className="ss-detail">
                    {rows.map((row) => {
                      const v = valueOf(item.p, row.id) ?? 0
                      return (
                        <li key={row.id}>
                          <span>
                            <IconView icon={row.icon} /> {row.name}
                          </span>
                          <span>
                            {v} × {row.sign === -1 ? '−' : ''}
                            {fmt(row.mult)}
                          </span>
                          <b>{fmt(rowPoints(row, v))}</b>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </li>
            ))}
          </ul>
          <HelpNote text="點玩家可看分數是從哪幾列來的。" />
          <button type="button" className="gt-secondary ss-back-input" onClick={() => setTab('input')}>
            回去修改
          </button>
        </div>
      )}
    </div>
  )
}

/* ───────────── 主畫面：範本清單 ───────────── */

export default function ScoreSheetTool({
  tool = 'score',
  onPick,
  pickLabel,
  onExit,
  onStage,
  gameBgg,
  gameName,
  compact = false,
}: {
  tool?: ToolKind
  // 選好（或剛設定好）表單：交給工作區，由它加進工具並顯示工作畫面
  onPick: (tpl: SheetTemplate) => void
  pickLabel: string
  onExit?: () => void
  // 告訴工作區現在在哪一頁（標題下面的步驟名稱用）
  onStage?: (stage: '選表單' | '編輯表單') => void
  // 知道是哪款遊戲時（新增聚會精靈）：先列這款遊戲的專屬工具，儲存時可存成專屬
  gameBgg?: string | null
  gameName?: string
  // 小工具工作區用：只列「這款官方專屬＋最常用 5 份」，沒選遊戲就列「我最常用 8 份」；儲存時直接綁選的遊戲
  compact?: boolean
}) {
  const [mode, setMode] = useState<Mode>({ name: 'list' })
  const [list, setList] = useState<SheetTemplate[]>([])
  const [isVip, setIsVip] = useState(false)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const alive = useRef(true)

  useEffect(() => {
    onStage?.(mode.name === 'edit' ? '編輯表單' : '選表單')
  }, [mode.name, onStage])

  const refresh = useCallback(async () => {
    const vip = await checkVip()
    if (!alive.current) return
    setIsVip(vip)
    if (!vip) {
      setList([])
      setStatus('ready')
      return
    }
    const res = await loadTemplates(tool)
    if (!alive.current) return
    if (res === null) {
      setStatus('error')
    } else {
      setList(res)
      setStatus('ready')
    }
  }, [tool])

  useEffect(() => {
    alive.current = true
    void refresh()
    return () => {
      alive.current = false
    }
  }, [refresh])

  function blank(): SheetTemplate {
    return {
      id: null,
      title: '',
      bggName: null,
      isOfficial: false,
      isShared: false,
      mine: true,
      rows: [],
      tool,
    }
  }

  // 還沒有任何表單：不顯示空清單，直接進新增表單畫面（只自動跳一次）
  const autoOpened = useRef(false)
  useEffect(() => {
    if (autoOpened.current || status !== 'ready' || list.length > 0) return
    autoOpened.current = true
    setMode({ name: 'edit', draft: blank() })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, list.length])

  function copyOf(t: SheetTemplate): SheetTemplate {
    return {
      ...t,
      id: null,
      title: `${t.title}（複製）`.slice(0, 40),
      isOfficial: false,
      isShared: false,
      mine: true,
    }
  }

  // 選用一份：使用次數 +1（排序用），再交給工作區
  function handlePick(tpl: SheetTemplate) {
    if (tpl.id) void useTemplateOnce(tpl.id)
    onPick(tpl)
  }

  if (mode.name === 'edit') {
    return (
      <SheetEditor
        key={mode.draft.id ?? 'new'}
        initial={mode.draft}
        tool={tool}
        isVip={isVip}
        onBack={() => (list.length === 0 && onExit ? onExit() : setMode({ name: 'list' }))}
        onUse={handlePick}
        useLabel={pickLabel}
        onChanged={() => void refresh()}
        gameBgg={gameBgg}
        gameName={gameName ?? ''}
        all={list}
        autoBind={compact && Boolean(gameBgg)}
      />
    )
  }

  if (status === 'loading') {
    return (
      <div className="ss-root">
        <div className="ss-scroll">
          <p className="gt-hint">讀取中…</p>
        </div>
      </div>
    )
  }

  const { game: gameList, rest } = splitByGame(list, gameBgg)
  const view = compact ? historyView(list, gameBgg) : null
  const mine = rest.filter((t) => t.mine)
  const official = rest.filter((t) => !t.mine && t.isOfficial)
  const sharedByOthers = rest.filter((t) => !t.mine && !t.isOfficial)

  function renderItem(t: SheetTemplate) {
    return (
      <li key={t.id ?? t.title} className="ss-item">
        <div className="ss-item-main">
          <b>{t.title}</b>
          <span className="gt-hint">
            {t.rows.length} 列
            {t.isTemp ? '・臨時' : ''}
            {t.customName ? `・${t.customName}` : ''}
            {t.isOfficial ? '・官方' : ''}
            {compact && !gameBgg && t.bggName ? `・${t.bggName}` : ''}
            {(t.useCount ?? 0) > 0 ? `・用過 ${t.useCount} 次` : ''}
            {t.mine && t.isShared ? '・已分享' : ''}
          </span>
        </div>
        <div className="ss-item-btns">
          <button type="button" className="gt-primary ss-sm" onClick={() => handlePick(t)}>
            {pickLabel}
          </button>
          {t.mine ? (
            <button type="button" className="gt-secondary ss-sm" onClick={() => setMode({ name: 'edit', draft: t })}>
              編輯
            </button>
          ) : (
            <button type="button" className="gt-secondary ss-sm" onClick={() => setMode({ name: 'edit', draft: copyOf(t) })}>
              複製
            </button>
          )}
        </div>
      </li>
    )
  }

  return (
    <div className="ss-root">
      <div className="ss-scroll">
        <button
          type="button"
          className="gt-primary ss-new"
          onClick={() => setMode({ name: 'edit', draft: blank() })}
        >
          ＋ 新增表單
        </button>

        {status === 'error' && (
          <p className="gt-msg">
            讀不到範本清單。
            <button type="button" className="ss-link" onClick={() => void refresh()}>
              重試
            </button>
          </p>
        )}
        {status === 'ready' && !isVip && (
          <HelpNote text="儲存與分享範本需要 VIP。你現在可以新增表單直接使用，關掉後不會保留表單。" />
        )}

        {view && view.official.length > 0 && (
          <>
            <p className="ss-section">{gameName ? `「${gameName}」官方專屬` : '官方專屬'}</p>
            <ul className="ss-list">{view.official.map(renderItem)}</ul>
          </>
        )}
        {view && view.top.length > 0 && (
          <>
            <p className="ss-section">{gameBgg ? `「${gameName}」最常用` : '我最常用的表單'}</p>
            <ul className="ss-list">{view.top.map(renderItem)}</ul>
          </>
        )}
        {view && status === 'ready' && isVip && list.length > 0 && view.official.length + view.top.length === 0 && (
          <HelpNote
            text={
              gameBgg
                ? '這款遊戲還沒有歷史設定。按上面的「新增表單」建立，存起來之後就會出現在這裡。'
                : '你還沒有自己存過的表單。按上面的「新增表單」建立，存起來之後會出現在這裡。'
            }
          />
        )}
        {!view && gameList.length > 0 && (
          <>
            <p className="ss-section">{gameName ? `「${gameName}」專屬` : '這款遊戲專屬'}</p>
            <ul className="ss-list">{gameList.map(renderItem)}</ul>
          </>
        )}
        {!view && mine.length > 0 && (
          <>
            <p className="ss-section">我的表單</p>
            <ul className="ss-list">{mine.map(renderItem)}</ul>
          </>
        )}
        {!view && official.length > 0 && (
          <>
            <p className="ss-section">官方表單</p>
            <ul className="ss-list">{official.map(renderItem)}</ul>
          </>
        )}
        {!view && sharedByOthers.length > 0 && (
          <>
            <p className="ss-section">VIP 分享的表單</p>
            <ul className="ss-list">{sharedByOthers.map(renderItem)}</ul>
          </>
        )}
        {status === 'ready' && isVip && list.length === 0 && (
          <HelpNote text="還沒有表單。按上面的「新增表單」建立第一份。" />
        )}
      </div>
      {onExit && (
        <div className="ss-prevbar">
          <button type="button" className="gt-secondary" onClick={onExit}>
            ‹ 上一步
          </button>
        </div>
      )}
    </div>
  )
}
