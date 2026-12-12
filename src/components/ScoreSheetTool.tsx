import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  MAX_VALUE,
  checkVip,
  deleteTemplate,
  fmt,
  liveAmount,
  loadTemplates,
  resourceNames,
  rowPoints,
  historyView,
  saveWithGame,
  setResourceSnapshot,
  splitByGame,
  subscribeResourceSnapshot,
  toolOf,
  useTemplateOnce,
  type SheetRow,
  type SheetTemplate,
  type ToolKind,
} from '../lib/scoreSheet'
import RowsTable from './RowsTable'
import IconView from './IconView'
import { askConfirm } from '../lib/askConfirm'
import { HelpNote } from './HelpNote'
import { useInnerBack, type BackStack } from '../lib/useInnerBack'
import SaveStep, { newSaveChoice, type SaveChoice } from './ToolSaveStep'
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

// 資源計數器的列一律是「計數」、不計分；計分表的列一律是「只算分」；名稱空白的列不存
function cleanRows(rows: SheetRow[], tool: ToolKind): SheetRow[] {
  return rows
    .filter((r) => r.name.trim() !== '')
    .map((r): SheetRow => {
      if (tool === 'resource') {
        return {
          id: r.id,
          name: r.name.trim(),
          icon: r.icon || '⭐',
          kind: 'count',
          sign: 1,
          mult: 1,
          init: Number.isFinite(r.init) ? Math.max(0, Math.min(MAX_VALUE, Math.round(r.init))) : 0,
        }
      }
      const out: SheetRow = {
        id: r.id,
        name: r.name.trim(),
        icon: r.icon || '⭐',
        kind: 'score',
        sign: r.sign,
        mult: Number.isFinite(r.mult) ? Math.max(-1000, Math.min(1000, r.mult)) : 1,
        init: 0,
      }
      const from = (r.from ?? '').trim()
      if (from) {
        out.from = from
        out.per = Math.max(1, Math.min(MAX_VALUE, Math.round(r.per ?? 1)))
      }
      return out
    })
}

// 表單內容指紋：沒有更動任何東西就不問要不要儲存
function sheetKey(title: string, rows: SheetRow[], tool: ToolKind): string {
  return JSON.stringify([title.trim(), cleanRows(rows, tool)])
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
  defaultSave = false,
  backStack,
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
  // 歷史工具裡編輯自己存過的表單：「是否儲存」預設「是」（其他地方預設「否」）
  defaultSave?: boolean
  // 標題列 ×／手機返回鍵：儲存提問只退一層
  backStack?: BackStack
}) {
  const isRes = tool === 'resource'
  const [title, setTitle] = useState(initial.title)
  // 列的編輯和遊戲桌同一套表格（RowsTable）：點圖示、名稱、數字就直接改
  const [rows, setRows] = useState<SheetRow[]>(() => initial.rows)
  // 新表單一打開是空表格，只有一個「＋」，按了才多一列
  const [addSig, setAddSig] = useState(0)
  const [savedId, setSavedId] = useState<string | null>(initial.id)
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  // 按「下一步」後才問要不要儲存（只有 VIP）
  const [askSave, setAskSave] = useState(false)
  // 是否儲存／是否分享：預設都「否」（名稱沿用上面的名稱欄）
  const [choice, setChoice] = useState<SaveChoice>(() =>
    newSaveChoice({
      save: defaultSave,
      share: defaultSave && initial.isShared,
      customName: initial.customName ?? '',
      bggName: initial.bggName,
    }),
  )
  // 一開始的內容：沒改過任何東西就不問要不要儲存
  const startKey = useRef(sheetKey(initial.title, initial.rows, tool))
  useInnerBack(backStack, askSave, 2, () => {
    if (askSave) {
      setAskSave(false)
      return true
    }
    return false
  })

  function check(): string {
    if (rows.length === 0) return '至少要有一列。'
    if (!rows.some((r) => r.name.trim().length > 0)) return '每一列都要填名稱。'
    return ''
  }

  // 規則 150：有指定遊戲（小工具已選遊戲，或存檔畫面選了指定遊戲）時名稱可留空，改用「遊戲名＋工具」；沒指定遊戲的一般工具名稱必填
  const hasGame = Boolean(gameBgg ?? choice.bggName)
  const gameLabel = (gameName || choice.gameLabel || '').trim()

  function build(): SheetTemplate {
    return {
      id: savedId,
      title: title.trim() || (hasGame && gameLabel ? `${gameLabel} ${isRes ? '資源' : '計分'}` : '未命名表單'),
      customName: gameBgg || choice.bggName ? null : choice.customName.trim().slice(0, 40) || null,
      // 小工具已選遊戲時由 saveWithGame 綁定；沒選遊戲就用存檔畫面「指定遊戲」選的（只有選了儲存才算）
      bggName: gameBgg ? initial.bggName : choice.save ? choice.bggName : initial.bggName,
      isOfficial: initial.isOfficial,
      isShared: choice.share,
      mine: true,
      rows: cleanRows(rows, tool),
      tool,
    }
  }

  // 儲存並使用：存檔（綁遊戲、名額、分享的詢問都在 saveWithGame 裡）後直接交給工作區
  async function persistAndUse() {
    const problem = check() || (title.trim() || hasGame ? '' : '請先填表單名稱。')
    if (problem) {
      setMsg(problem)
      return
    }
    setBusy(true)
    setMsg('')
    const res = await saveWithGame({
      tpl: build(),
      gameBgg: gameBgg ?? choice.bggName ?? null,
      gameName: gameName || choice.gameLabel,
      all,
      askBind: !autoBind,
      askShare: false,
    })
    setBusy(false)
    // 左右比較時選了「保留以前的」：不存，照這份設定直接使用
    if (res.skipped) {
      handleUse()
      return
    }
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
    // 非 VIP 不能儲存；沒有更動任何東西（例如只是挑一份現成的直接用）就不問
    if (!isVip || sheetKey(title, rows, tool) === startKey.current) {
      handleUse()
      return
    }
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

  // 「是否儲存」按「是」才存；「否」直接使用
  function confirmNext() {
    if (choice.save) void persistAndUse()
    else handleUse()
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

  // 按「下一步」後的畫面：是否儲存、是否分享（各兩個選項，預設都是「否」）
  if (isVip && askSave) {
    return (
      <div className="ss-root">
        <div className="ss-bar">
          <span className="ss-bar-title">{savedId ? '編輯表單' : '新增表單'}</span>
          <span className="ss-bar-space" />
        </div>
        <div className="ss-scroll">
          <SaveStep
            what="表單"
            gameBgg={gameBgg}
            gameName={gameName}
            value={{ ...choice, title }}
            onChange={(c) => {
              setChoice(c)
              setTitle(c.title)
            }}
            namePlaceholder={
              hasGame
                ? '表單名稱（可留空，會用遊戲名）'
                : isRes
                  ? '表單名稱（例：星河交匯 資源）'
                  : '表單名稱（例：星河交匯 終局）'
            }
            msg={msg}
          />
        </div>
        <div className="ss-prevbar" style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <button type="button" className="gt-secondary" disabled={busy} onClick={() => setAskSave(false)}>
            ‹ 上一步
          </button>
          <button
            type="button"
            className="gt-primary"
            style={{ marginLeft: 'auto', minWidth: 120 }}
            disabled={busy}
            onClick={confirmNext}
          >
            {busy ? '儲存中…' : useLabel}
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="ss-root">
      <div className="ss-bar">
        <span className="ss-bar-title">{savedId ? '編輯表單' : '新增表單'}</span>
        <span className="ss-bar-space" />
      </div>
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
              : '計分表：每一列是一個算分項目，點圖示選加分或扣分，使用時每位玩家直接填總分。'
          }
        />

        <div className="gtb-root gtb-root">
          <RowsTable
            kind={tool}
            rows={rows}
            onChange={setRows}
            resNames={isRes ? [] : resourceNames()}
            noTemplates
            addSignal={addSig}
            onAddHandled={() => setAddSig(0)}
          />
        </div>

        {msg && <p className="gt-msg ss-msg">{msg}</p>}

        <div className="gt-actions ss-actions">
          {!isVip && <HelpNote text="儲存與分享需要 VIP；現在可以直接使用，但關掉後不會保留表單。" />}
        </div>
        {isVip && savedId && initial.mine && (
          <button type="button" className="ss-link ss-reset" disabled={busy} onClick={() => void handleDelete()}>
            刪除這份表單
          </button>
        )}
      </div>
      <div className="ss-prevbar" style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
        <button
          type="button"
          className="gt-secondary"
          disabled={busy}
          onClick={onBack}
        >
          ‹ 上一步
        </button>
        <button
          type="button"
          className="gt-primary"
          style={{ marginLeft: 'auto', minWidth: 120 }}
          onClick={isVip ? startNext : handleUse}
        >
          {useLabel}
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
// 還沒儲存的表單（沒有 id）：數字只暫存在記憶體，用工具 id 當鑰匙，關掉小工具再打開才接得回來
const memRuns = new Map<string, Run>()

function loadRun(tpl: SheetTemplate, np: number, runKey?: string): Run {
  const run = defaultRun(tpl, np)
  let p: Partial<Run> | null = null
  if (tpl.id) {
    try {
      const raw = localStorage.getItem(RUN_KEY + tpl.id)
      if (raw) p = JSON.parse(raw) as Partial<Run>
    } catch {
      return run
    }
  } else if (runKey) {
    p = memRuns.get(runKey) ?? null
  }
  if (!p || !Array.isArray(p.values)) return run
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
}

export function PlayView({
  tpl,
  names,
  active,
  player,
  onPlayer,
  onValues,
  remoteRef,
  runKey,
}: {
  tpl: SheetTemplate
  names: string[]
  onNames?: (names: string[]) => void
  // 每次數字變動時回報（工作區上方玩家小卡用來顯示資源數字）
  onValues?: (values: Array<Record<string, number>>) => void
  active: boolean
  // 資源計數器：由工作區左邊的玩家標籤決定現在看哪位（計分表與資源計數器都一樣，玩家膠囊已拿掉）
  player?: number
  onPlayer?: (p: number) => void
  // 小工具房間：工作區給一個 ref，這裡登記「寫入別人改的數字」的函式（資源計數器才用）
  remoteRef?: { current: ((seat: number, row: string, value: number) => void) | null }
  // 還沒儲存的表單用這把鑰匙把數字暫存在記憶體（工作區傳工具 id）
  runKey?: string
}) {
  const rows = tpl.rows
  // 資源計數器不計分：沒有總分分頁、沒有每列分數
  const isRes = toolOf(tpl) === 'resource'
  const np = names.length
  const byTabs = player !== undefined
  const [run, setRun] = useState<Run>(() => loadRun(tpl, np, runKey))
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
    if (!tpl.id) {
      if (runKey) memRuns.set(runKey, run)
      return
    }
    try {
      localStorage.setItem(RUN_KEY + tpl.id, JSON.stringify(run))
    } catch {
      // 存不了就算了
    }
  }, [run, tpl.id, runKey])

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

  useEffect(() => {
    onValues?.(run.values)
  }, [run, onValues])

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

  // 小工具房間：別人改的數字從這裡寫進來（不走 setVal，工作區會先記下它，所以不會被當成自己改的再送回去）
  if (remoteRef) {
    remoteRef.current = (p, id, n) => {
      const row = rows.find((r) => r.id === id)
      if (!row || row.kind === 'hold' || (isRes && row.kind !== 'count')) return
      const v = Math.max(0, Math.min(MAX_VALUE, Math.round(n)))
      setRun((prev) =>
        prev.values[p] ? { ...prev, values: prev.values.map((x, k) => (k === p ? { ...x, [id]: v } : x)) } : prev,
      )
    }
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
  backStack,
}: {
  tool?: ToolKind
  // 選好（或剛設定好）表單：交給工作區，由它加進工具並顯示工作畫面
  onPick: (tpl: SheetTemplate) => void
  pickLabel: string
  onExit?: () => void
  // 告訴工作區現在在哪一頁（標題下面的步驟名稱用）
  onStage?: (stage: '選表單' | '新增表單' | '編輯表單') => void
  // 知道是哪款遊戲時（新增聚會精靈）：先列這款遊戲的專屬工具，儲存時可存成專屬
  gameBgg?: string | null
  gameName?: string
  // 小工具工作區用：只列「這款官方專屬＋最常用 5 份」，沒選遊戲就列「我最常用 8 份」；儲存時直接綁選的遊戲
  compact?: boolean
  // 標題列 ×／手機返回鍵：編輯畫面先退一層（有清單回清單，還沒有任何表單回上一步）
  backStack?: BackStack
}) {
  const [mode, setMode] = useState<Mode>({ name: 'list' })
  const [list, setList] = useState<SheetTemplate[]>([])
  const [isVip, setIsVip] = useState(false)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const alive = useRef(true)

  // 還沒有任何表單、直接進新增畫面時，工作區也要顯示「設定遊戲」欄位，所以多一個「新增表單」階段
  const blankStage = mode.name === 'edit' && mode.draft.id === null && list.length === 0
  useEffect(() => {
    onStage?.(mode.name === 'edit' ? (blankStage ? '新增表單' : '編輯表單') : '選表單')
  }, [mode.name, blankStage, onStage])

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

  useInnerBack(backStack, mode.name === 'edit', 1, () => {
    if (mode.name !== 'edit') return false
    if (list.length === 0 && onExit) onExit()
    else setMode({ name: 'list' })
    return true
  })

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
        backStack={backStack}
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
