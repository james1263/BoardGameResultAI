import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import RoomTimer from './RoomTimer'
import TableHoldings from './TableHoldings'
import DiceEditor from './DiceEditor'
import DiceTray from './DiceTray'
import DiceRollFeed from './DiceRollFeed'
import IconPresetPicker from './IconPresetPicker'
import IconView from './IconView'
import CoverImage from './CoverImage'
import { supabase } from '../lib/supabase'
import { useSession } from '../lib/useSession'
import {
  MAX_ROWS,
  fmt,
  loadTemplates,
  newRowId,
  rowPoints,
  saveWithGame,
  splitByGame,
  useTemplateOnce,
  type PresetItem,
  type SheetRow,
  type SheetTemplate,
} from '../lib/scoreSheet'
import {
  ALL_TOOLS,
  MAX_DICE_GROUPS,
  MAX_PLAYERS,
  TOOL_INFO,
  cellValue,
  clampValue,
  diceSummaryText,
  draftFromPreset,
  emptyDice,
  hasConfig,
  linkedResource,
  loadStore,
  newDiceGroup,
  presetOf,
  resValue,
  currentTurnPlayer,
  roundOn,
  seatNo,
  seatOrderUserIds,
  rollDie,
  rollGroup,
  saveStore,
  summarize,
  toolActive,
  totalOf,
  uid,
  unsetTools,
  MAX_DICE,
  MAX_FACES,
  type DiceBox,
  type DiceGroup,
  type Draft,
  type GameTableData,
  type LocalStore,
  type TablePlayer,
  type TableTool,
} from '../lib/gameTable'
import { useRoomTables, type RoomTablesApi } from '../lib/gameTableSync'
import { useDiceRolls, type RollPart } from '../lib/diceRollSync'
import { INVITES_CHANGED } from '../lib/useGameInvites'
import { fetchRemoteDraft, fetchSetupLocks, useSetupDraftSync, useSetupLocks, type SetupLock } from '../lib/setupDraftSync'
import SetupHelp, { LockBanner } from './SetupHelp'
import { FullShell, GameFullNav } from './GameFullScreen'
import { FinalBoard, ROUND_SETUP_EVENT, RoundButtons, RoundHost, TimerEndButton } from './GameFinal'
import { SeatButton, SeatHost } from './GameSeats'
import InviteMembersSheet from './InviteMembersSheet'
import '../styles/game-table.css'
import '../styles/game-table-sync.css'
import '../styles/game-table-plus.css'
import '../styles/room-covers.css'

// 聚會房間的「遊戲桌」（4b-1 同步版）
// 桌子、玩家、數字存在資料庫，同一場聚會的人即時看到同一桌。
// 管理者：開桌、設定、改所有數字；玩家：只能改「綁定給自己的那一格」；沒綁定的只能看。
// 流程：開桌（遊戲、工具、玩家）→ 資源設定 → 計分表設定 → 開始（這時才寫進資料庫）→ 進行畫面
// 這支手機自己留的：離場名單、設定到一半的草稿、骰子。

type Member = { userId: string | null; name: string }
type RosterRow = { out_user_id: string; out_name: string; out_me: boolean }

// 說明文字預設收起，只留右邊一顆「!」，點了才展開
function NoteBang({ text }: { text: ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
      {open && (
        <p className="gtb-muted" style={{ margin: 0, flex: 1 }}>
          {text}
        </p>
      )}
      <button
        type="button"
        className="ui-help"
        style={{ marginLeft: 'auto' }}
        aria-label="說明"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        !
      </button>
    </div>
  )
}

function useArm() {
  const [armed, setArmed] = useState<string | null>(null)
  const timer = useRef<number | null>(null)
  useEffect(
    () => () => {
      if (timer.current !== null) window.clearTimeout(timer.current)
    },
    [],
  )
  function press(key: string, run: () => void) {
    if (armed === key) {
      setArmed(null)
      run()
      return
    }
    setArmed(key)
    if (timer.current !== null) window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setArmed(null), 3000)
  }
  return { armed, press }
}

/* ───────────── 資源列／計分項目編輯 ───────────── */

function RowsEditor({
  kind,
  rows,
  onChange,
  locked,
  resNames,
  gameBgg,
  gameName,
}: {
  kind: 'resource' | 'score'
  rows: SheetRow[]
  onChange: (rows: SheetRow[]) => void
  locked: Set<string>
  resNames: string[]
  // 知道是哪款遊戲（開桌設定）時：載入表單先列這款遊戲的專屬工具，並可把目前設定存成專屬工具
  gameBgg?: string | null
  gameName?: string
}) {
  const isRes = kind === 'resource'
  const [pickFor, setPickFor] = useState<string | null>(null)
  const [showPreset, setShowPreset] = useState(false)
  const [showTpl, setShowTpl] = useState(false)
  const [tpls, setTpls] = useState<SheetTemplate[] | null>(null)
  const [tplMsg, setTplMsg] = useState('')
  const [saveMsg, setSaveMsg] = useState('')
  // 開桌設定（知道遊戲）時，先在背景讀表單清單，這款遊戲有官方範本才顯示「載入官方範本」鈕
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
  const [saving, setSaving] = useState(false)

  function patch(id: string, p: Partial<SheetRow>) {
    onChange(rows.map((r) => (r.id === id ? { ...r, ...p } : r)))
  }

  function move(index: number, dir: -1 | 1) {
    const to = index + dir
    if (to < 0 || to >= rows.length) return
    const next = rows.slice()
    const tmp = next[index]
    next[index] = next[to]
    next[to] = tmp
    onChange(next)
  }

  function blankRow(name: string, icon: string): SheetRow {
    return {
      id: newRowId(),
      name,
      icon,
      kind: isRes ? 'count' : 'score',
      sign: 1,
      mult: 1,
      init: 0,
    }
  }

  function addPresets(items: PresetItem[]) {
    const next = [...rows]
    for (const it of items) {
      if (next.length >= MAX_ROWS) break
      if (next.some((r) => r.name.trim() === it.name)) continue
      next.push(blankRow(it.name, it.icon))
    }
    onChange(next)
  }

  async function openTemplates() {
    setShowTpl((v) => !v)
    if (tpls !== null) {
      if (tpls.length === 0) setTplMsg('還沒有可以載入的表單。')
      return
    }
    const res = await loadTemplates(isRes ? 'resource' : 'score')
    if (res === null) {
      setTplMsg('讀不到表單清單。')
      return
    }
    setTpls(res)
    if (res.length === 0) setTplMsg('還沒有可以載入的表單。')
  }

  async function saveAsGameTool() {
    if (!gameBgg) return
    if (rows.length === 0 || rows.some((r) => !r.name.trim())) {
      setSaveMsg('每一列都要填名稱才能儲存。')
      return
    }
    setSaving(true)
    setSaveMsg('')
    const all = (await loadTemplates()) ?? []
    const res = await saveWithGame({
      tpl: {
        id: null,
        title: `${gameName || gameBgg}${isRes ? ' 資源' : ' 計分'}`.slice(0, 40),
        bggName: gameBgg,
        isOfficial: false,
        isShared: false,
        mine: true,
        rows: rows.map((r) => ({ ...r, kind: isRes ? 'count' : 'score' })),
        tool: isRes ? 'resource' : 'score',
      },
      gameBgg,
      gameName: gameName ?? '',
      all,
      askBind: false,
      askShare: true,
    })
    setSaving(false)
    if (!res.tpl) {
      setSaveMsg(res.message)
      return
    }
    setSaveMsg('已存成這款遊戲的專屬工具。')
    setTpls(null)
    setTplMsg('')
    setShowTpl(false)
  }

  // 載入表單的順序：這款遊戲的專屬工具（官方、使用次數多、最新）在前
  const shownTpls: SheetTemplate[] | null = tpls
    ? gameBgg
      ? (() => {
        const s = splitByGame(tpls, gameBgg)
        return [...s.game, ...s.rest]
      })()
      : tpls
    : null

  // 這款遊戲的官方範本（排序後第一份）；沒有就不顯示按鈕
  const officialTpl: SheetTemplate | undefined =
    gameBgg && tpls ? splitByGame(tpls, gameBgg).game.find((t) => t.isOfficial) : undefined
  function useTemplate(t: SheetTemplate) {
    if (t.id) void useTemplateOnce(t.id)
    onChange(
      t.rows.map((r) => ({
        ...r,
        id: newRowId(),
        kind: isRes ? 'count' : 'score',
      })),
    )
    setShowTpl(false)
  }

  return (
    <div className="gtb-rows">
      <ul className="gtb-list">
        {rows.map((r, index) => {
          const isLocked = locked.has(r.id)
          return (
            <li key={r.id} className="gtb-rowcard">
              <div className="gtb-line">
                <button
                  type="button"
                  className="gtb-ico"
                  aria-label="選擇圖示"
                  disabled={isLocked}
                  onClick={() => setPickFor(pickFor === r.id ? null : r.id)}
                >
                  <IconView icon={r.icon} />
                </button>
                <input
                  className="gtb-in gtb-grow"
                  value={r.name}
                  maxLength={20}
                  disabled={isLocked}
                  placeholder={isRes ? '資源（例：木頭）' : '項目（例：建築）'}
                  onChange={(e) => patch(r.id, { name: e.target.value })}
                />
                {!isLocked && (
                  <>
                    <button type="button" className="gtb-sq" aria-label="上移" disabled={index === 0} onClick={() => move(index, -1)}>
                      ↑
                    </button>
                    <button type="button" className="gtb-sq" aria-label="下移" disabled={index === rows.length - 1} onClick={() => move(index, 1)}>
                      ↓
                    </button>
                    <button type="button" className="gtb-sq" aria-label="刪除這一列" onClick={() => onChange(rows.filter((x) => x.id !== r.id))}>
                      ✕
                    </button>
                  </>
                )}
              </div>
              {pickFor === r.id && (
                <IconPresetPicker
                  onPreset={
                    isRes
                      ? (it) => {
                        patch(r.id, { name: it.name, icon: it.icon })
                        setPickFor(null)
                      }
                      : undefined
                  }
                  isUsed={(name) => rows.some((x) => x.id !== r.id && x.name.trim() === name)}
                  onIcon={(ic) => {
                    patch(r.id, { icon: ic })
                    setPickFor(null)
                  }}
                />
              )}
              <div className="gtb-line gtb-wrap">
                {isRes ? (
                  <label className="gtb-lab">
                    起始數量
                    <input
                      className="gtb-in gtb-num"
                      type="number"
                      min={0}
                      disabled={isLocked}
                      value={r.init}
                      onChange={(e) => patch(r.id, { init: clampValue(Number(e.target.value)) })}
                    />
                  </label>
                ) : (
                  <>
                    <span className="gtb-seg">
                      <button type="button" className={r.sign === 1 ? 'on' : ''} disabled={isLocked} onClick={() => patch(r.id, { sign: 1 })}>
                        ＋
                      </button>
                      <button type="button" className={r.sign === -1 ? 'on' : ''} disabled={isLocked} onClick={() => patch(r.id, { sign: -1 })}>
                        －
                      </button>
                    </span>
                    <label className="gtb-lab">
                      每個
                      <input
                        className="gtb-in gtb-num"
                        type="number"
                        step="any"
                        disabled={isLocked}
                        value={r.mult}
                        onChange={(e) => patch(r.id, { mult: Number(e.target.value) || 0 })}
                      />
                      分
                    </label>
                  </>
                )}
              </div>
              {!isRes && resNames.length > 0 && (
                <div className="gtb-line gtb-wrap">
                  <label className="gtb-lab">
                    取自資源（選填）
                    <select
                      className="gtb-in"
                      disabled={isLocked}
                      value={r.from ?? ''}
                      onChange={(e) => patch(r.id, { from: e.target.value || undefined, per: r.per ?? 1 })}
                    >
                      <option value="">手動輸入</option>
                      {resNames.map((n) => (
                        <option key={n} value={n}>
                          {n}
                        </option>
                      ))}
                    </select>
                  </label>
                  {r.from && (
                    <label className="gtb-lab">
                      每
                      <input
                        className="gtb-in gtb-num"
                        type="number"
                        min={1}
                        disabled={isLocked}
                        value={r.per ?? 1}
                        onChange={(e) => patch(r.id, { per: Math.max(1, Math.round(Number(e.target.value) || 1)) })}
                      />
                      個
                    </label>
                  )}
                </div>
              )}
            </li>
          )
        })}
      </ul>

      <div className="gtb-btnrow">
        <button type="button" className="gtb-btn" disabled={rows.length >= MAX_ROWS} onClick={() => onChange([...rows, blankRow('', '⭐')])}>
          ＋ 新增一列（{rows.length}／{MAX_ROWS}）
        </button>
        {isRes && (
          <button type="button" className="gtb-btn" onClick={() => setShowPreset((v) => !v)}>
            {showPreset ? '收起常用資源' : '＋ 常用資源'}
          </button>
        )}
        {officialTpl && locked.size === 0 && (
          <button type="button" className="gtb-btn" onClick={() => useTemplate(officialTpl)}>
            載入這款遊戲的官方範本
          </button>
        )}
        {locked.size === 0 && (
          <button type="button" className="gtb-btn" onClick={() => void openTemplates()}>
            {showTpl ? '收起表單' : '載入表單'}
          </button>
        )}
      </div>

      {gameBgg && locked.size === 0 && rows.length > 0 && (
        <div className="gtb-btnrow">
          <button type="button" className="gtb-btn" disabled={saving} onClick={() => void saveAsGameTool()}>
            {saving ? '儲存中…' : '存成這款遊戲的專屬工具'}
          </button>
        </div>
      )}
      {saveMsg && <p className="gtb-muted">{saveMsg}</p>}

      {isRes && showPreset && (
        <IconPresetPicker
          showIcons={false}
          onPreset={(it) => addPresets([it])}
          onGroup={addPresets}
          isUsed={(name) => rows.some((r) => r.name.trim() === name)}
        />
      )}

      {showTpl && (
        <div className="gtb-presets">
          {tpls === null && !tplMsg && <p className="gtb-muted">讀取中…</p>}
          {tplMsg && <p className="gtb-muted">{tplMsg}</p>}
          {shownTpls?.map((t) => (
            <button key={t.id ?? t.title} type="button" className="gtb-tpl" onClick={() => useTemplate(t)}>
              {t.title}（{t.rows.length} 列
              {gameBgg && t.bggName === gameBgg ? '・這款遊戲' : ''}
              {(t.useCount ?? 0) > 0 ? `・用過 ${t.useCount} 次` : ''}）
            </button>
          ))}
          <NoteBang text="載入會取代目前列出的項目。" />
        </div>
      )}
    </div>
  )
}

/* ───────────── 開桌設定（第 1 步：遊戲、工具、玩家；第 2、3 步：資源、計分表） ───────────── */
// 設定只存在這支手機（草稿），按「開始這桌」才一次寫進資料庫，別人才看得到。

type Step = 'basic' | 'tools' | 'resource' | 'score' | 'dice' | 'confirm'

const STEP_LABEL: Record<Step, string> = {
  basic: '',
  tools: '選工具',
  resource: '資源種類',
  score: '計分項目',
  dice: '骰子',
  confirm: '確認',
}

function Setup({
  hasPreset,
  onSavePreset,
  onClearPreset,
  draft,
  update,
  members,
  leftNames,
  busy,
  message,
  onBack,
  onStart,
  locks,
  onUnlock,
}: {
  draft: Draft
  update: (fn: (d: Draft) => Draft) => void
  hasPreset: boolean
  onSavePreset: () => void
  onClearPreset: () => void
  members: Member[]
  leftNames: string[]
  busy: boolean
  message: string
  onBack: () => void
  onStart: () => void
  // 成員協助設定中的鎖：被別人鎖住的資源／計分唯讀，管理者可強制解除
  locks: SetupLock[]
  onUnlock: (tool: 'resource' | 'score' | 'dice') => void
}) {
  const [presetMsg, setPresetMsg] = useState('')
  const lockOf = (tool: 'resource' | 'score' | 'dice') => locks.find((l) => l.tool === tool && !l.mine)
  function savePreset() {
    onSavePreset()
    setPresetMsg('已存成預設，之後每桌都從這組設定開始。')
  }
  function clearPreset() {
    onClearPreset()
    setPresetMsg('已清除預設；這桌的資源、計分與骰子設定也一併清空。')
  }
  const steps: Step[] = useMemo(() => {
    const s: Step[] = ['basic', 'tools']
    // 來自預設工具、且已經有內容的項目，跳過設定步驟（按「修改」才會顯示）
    const skipRes = draft.preset === true && draft.resRows.length > 0
    const skipScore = draft.preset === true && draft.scoreRows.length > 0
    const skipDice = draft.preset === true && (draft.dice?.length ?? 0) > 0
    if (draft.tools.includes('resource') && !skipRes) s.push('resource')
    if (draft.tools.includes('score') && !skipScore) s.push('score')
    if (draft.tools.includes('dice') && !skipDice) s.push('dice')
    s.push('confirm')
    return s
  }, [draft.tools, draft.preset, draft.resRows.length, draft.scoreRows.length, draft.dice?.length])
  const [index, setIndex] = useState(0)
  const [guest, setGuest] = useState('')
  const [msg, setMsg] = useState('')
  const [diceEdit, setDiceEdit] = useState<DiceGroup | null>(null)
  const [showDiceHist, setShowDiceHist] = useState(false)
  const [diceTpls, setDiceTpls] = useState<SheetTemplate[] | null>(null)
  const [diceMsg, setDiceMsg] = useState('')
  const step = steps[Math.min(index, steps.length - 1)]
  const takenNames = new Set(draft.players.map((p) => p.name.trim()))
  const takenIds = new Set(draft.players.map((p) => p.userId).filter((x): x is string => !!x))
  const free = members.filter((m) => !takenNames.has(m.name) && !(m.userId && takenIds.has(m.userId)))

  function addPlayer(name: string, userId: string | null) {
    const n = name.trim().slice(0, 12)
    if (!n) return
    update((d) => {
      if (d.players.length >= MAX_PLAYERS) return d
      if (d.players.some((p) => p.name.trim() === n || (userId !== null && p.userId === userId))) return d
      return { ...d, players: [...d.players, { id: uid(), name: n, userId }] }
    })
  }

  function importAll() {
    update((d) => {
      const haveNames = new Set(d.players.map((p) => p.name.trim()))
      const haveIds = new Set(d.players.map((p) => p.userId).filter((x): x is string => !!x))
      const add = members
        .filter((m) => !haveNames.has(m.name) && !(m.userId && haveIds.has(m.userId)) && !leftNames.includes(m.name))
        .slice(0, Math.max(0, MAX_PLAYERS - d.players.length))
        .map((m) => ({ id: uid(), name: m.name.slice(0, 12), userId: m.userId }))
      return { ...d, players: [...d.players, ...add] }
    })
  }

  // 打開設定時還沒有玩家：自動帶入全部聚會成員（離場者排除），不用再按「一鍵帶入」；不要的按 ✕ 移除
  const autoDone = useRef(false)
  useEffect(() => {
    if (autoDone.current) return
    if (draft.players.length > 0) {
      autoDone.current = true
      return
    }
    // 要等拿到帳號 id（綁定用）再帶入，否則帶進去的人沒有綁定
    if (!members.some((m) => m.userId)) return
    autoDone.current = true
    importAll()
  }, [members, draft.players.length])

  function toggleTool(tool: TableTool) {
    update((d) => ({
      ...d,
      tools: d.tools.includes(tool) ? d.tools.filter((x) => x !== tool) : [...d.tools, tool],
    }))
  }

  // 「不使用工具」：清掉所有勾選，直接到確認畫面（沒有工具時步驟只剩 基本資料、選工具、確認）
  function noTools() {
    update((d) => ({ ...d, tools: [] }))
    setMsg('')
    setIndex(2)
  }

  async function openDiceHistory() {
    setShowDiceHist((v) => !v)
    if (diceTpls !== null) return
    const res = await loadTemplates('dice')
    if (res === null) {
      setDiceMsg('讀不到歷史骰子。')
      setDiceTpls([])
      return
    }
    if (res.length === 0) setDiceMsg('還沒有儲存過的骰子。')
    setDiceTpls(res)
  }

  // 套用歷史骰子：加在目前的骰子組後面（最多 MAX_DICE_GROUPS 組），之後還能編輯、刪除
  function useDiceTemplate(tpl: SheetTemplate) {
    if (tpl.id) void useTemplateOnce(tpl.id)
    const add: DiceGroup[] = (tpl.diceRows ?? [])
      .filter((r) => r.faces.length > 0)
      .map((r) => ({
        id: uid(),
        name: r.name,
        count: Math.max(1, Math.min(MAX_DICE, Math.round(r.count) || 1)),
        faces: r.faces.slice(0, MAX_FACES),
        results: [],
        ...(r.icon ? { icon: r.icon } : {}),
      }))
    update((d) => ({ ...d, dice: [...(d.dice ?? []), ...add].slice(0, MAX_DICE_GROUPS) }))
    setShowDiceHist(false)
  }

  const shownDiceTpls: SheetTemplate[] | null = diceTpls
    ? draft.bggName
      ? (() => {
        const s = splitByGame(diceTpls, draft.bggName)
        return [...s.game, ...s.rest]
      })()
      : diceTpls
    : null

  function problem(): string {
    if (step === 'basic') {
      if (!draft.title.trim()) return '請輸入這桌的名稱。'
      if (draft.players.length < 2) return '至少 2 位玩家。'
      if (draft.players.some((p) => !p.name.trim())) return '玩家名稱不能空白。'
      if (new Set(draft.players.map((p) => p.name.trim())).size !== draft.players.length) return '玩家名稱不能重複。'
      if (members.length > 0 && draft.players.length > members.length) {
        return `這桌人數不能超過聚會出席人數（${members.length} 人）。`
      }
    }
    if (step === 'resource') {
      if (draft.resRows.some((r) => !r.name.trim())) return '資源名稱不能空白。'
    }
    if (step === 'score') {
      if (draft.scoreRows.some((r) => !r.name.trim())) return '計分項目名稱不能空白。'
    }
    return ''
  }

  function next() {
    const p = problem()
    setMsg(p)
    if (p) return
    if (index < steps.length - 1) {
      setIndex(index + 1)
      return
    }
    onStart()
  }

  const last = index >= steps.length - 1

  return (
    <div className="gtb-body">
      {step !== 'basic' && (
        <p className="gtb-steps">
          {Math.min(index, steps.length - 1)}／{steps.length - 1}：{STEP_LABEL[step]}
        </p>
      )}

      {step === 'basic' && (
        <>
          {draft.bggName ? (
            <p className="gtb-sub">遊戲：{draft.title}</p>
          ) : (
            <>
              <p className="gtb-sub">這桌的名稱</p>
              <input
                className="gtb-in gtb-full"
                value={draft.title}
                maxLength={30}
                placeholder="這桌的名稱（例：旭日）"
                onChange={(e) => update((d) => ({ ...d, title: e.target.value, bggName: null }))}
              />
            </>
          )}

          <details className="gtb-fold">
            <summary className="gtb-sub" style={{ cursor: 'pointer' }}>
              玩家（{draft.players.length}／{MAX_PLAYERS}）：聚會成員預設全部在內，不參加的按 ✕ 移除
            </summary>
            <ul className="gtb-list">
              {draft.players.map((p) => (
                <li key={p.id} className="gtb-line">
                  <input
                    className="gtb-in gtb-grow"
                    value={p.name}
                    maxLength={12}
                    onChange={(e) => update((d) => ({ ...d, players: d.players.map((x) => (x.id === p.id ? { ...x, name: e.target.value } : x)) }))}
                  />
                  {p.userId && (
                    <span className="gtb-bound" title="已綁定帳號" aria-label="已綁定帳號">
                      🔗
                    </span>
                  )}
                  <button type="button" className="gtb-sq" aria-label="移除玩家" onClick={() => update((d) => ({ ...d, players: d.players.filter((x) => x.id !== p.id) }))}>
                    ✕
                  </button>
                </li>
              ))}
            </ul>
            {free.length > 0 && (
              <div className="gtb-chips">
                {free.map((m) => (
                  <button key={m.userId ?? m.name} type="button" onClick={() => addPlayer(m.name, m.userId)}>
                    ＋ {m.name}
                    {leftNames.includes(m.name) ? '（已離場）' : ''}
                  </button>
                ))}
              </div>
            )}
            <div className="gtb-line">
              <input className="gtb-in gtb-grow" value={guest} maxLength={12} placeholder="手動加入訪客或家族名（不綁帳號）" onChange={(e) => setGuest(e.target.value)} />
              <button
                type="button"
                className="gtb-btn"
                onClick={() => {
                  addPlayer(guest, null)
                  setGuest('')
                }}
              >
                加入
              </button>
            </div>
          </details>
        </>
      )}

      {step === 'tools' && (
        <>
          <p className="gtb-sub">要用的工具（中途也能再加）</p>
          <div className="gtb-tools">
            {ALL_TOOLS.map((tool) => (
              <label key={tool} className={draft.tools.includes(tool) ? 'on' : ''}>
                <input type="checkbox" checked={draft.tools.includes(tool)} onChange={() => toggleTool(tool)} />
                <span>
                  {TOOL_INFO[tool].icon} {TOOL_INFO[tool].label}
                  <small>{TOOL_INFO[tool].hint}</small>
                </span>
              </label>
            ))}
          </div>

          {draft.preset === true && hasConfig(draft) && (
            <div className="gtb-preset">
              <span>
                已套用新增聚會時的設定：
                {[
                  draft.resRows.length > 0 ? `資源 ${draft.resRows.length} 種` : '',
                  draft.scoreRows.length > 0 ? `計分 ${draft.scoreRows.length} 項` : '',
                  (draft.dice?.length ?? 0) > 0 ? `骰子 ${draft.dice?.length} 組` : '',
                ]
                  .filter(Boolean)
                  .join('、')}
              </span>
              <button type="button" className="gtb-link" onClick={() => update((d) => ({ ...d, preset: false }))}>
                修改
              </button>
            </div>
          )}

          {(hasConfig(draft) || hasPreset) && (
            <div className="gtb-preset">
              {hasConfig(draft) && (
                <button type="button" className="gtb-link" onClick={savePreset}>
                  把這次設定存成預設
                </button>
              )}
              {hasPreset && (
                <button type="button" className="gtb-link" onClick={clearPreset}>
                  清除預設
                </button>
              )}
              {presetMsg && <span>{presetMsg}</span>}
            </div>
          )}
          <div className="gtb-preset">
            <button type="button" className="gtb-link" onClick={noTools}>
              不使用工具
            </button>
          </div>
        </>
      )}

      {step === 'resource' && (
        <>
          <NoteBang text="設定這桌有哪些資源與起始數量。開始後只能新增，不能刪除。" />
          {lockOf('resource') && <LockBanner name={lockOf('resource')?.name ?? ''} onUnlock={() => onUnlock('resource')} />}
          <fieldset className="sh-fieldset" disabled={Boolean(lockOf('resource'))}>
            <RowsEditor
              kind="resource"
              rows={draft.resRows}
              onChange={(rows) => update((d) => ({ ...d, resRows: rows }))}
              locked={new Set()}
              resNames={[]}
              gameBgg={draft.bggName}
              gameName={draft.title}
            />
          </fieldset>
        </>
      )}

      {step === 'score' && (
        <>
          <NoteBang text="設定終局計分項目。有設定資源時，項目可以「取自資源」自動換算。" />
          {lockOf('score') && <LockBanner name={lockOf('score')?.name ?? ''} onUnlock={() => onUnlock('score')} />}
          <fieldset className="sh-fieldset" disabled={Boolean(lockOf('score'))}>
            <RowsEditor
              kind="score"
              rows={draft.scoreRows}
              onChange={(rows) => update((d) => ({ ...d, scoreRows: rows }))}
              locked={new Set()}
              resNames={draft.resRows.map((r) => r.name.trim()).filter(Boolean)}
              gameBgg={draft.bggName}
              gameName={draft.title}
            />
          </fieldset>
        </>
      )}

      {step === 'dice' && (
        <>
          <NoteBang text="設定這桌的骰子組，每組可以有不同的骰面；開始後也能再新增。" />
          {lockOf('dice') && <LockBanner name={lockOf('dice')?.name ?? ''} onUnlock={() => onUnlock('dice')} />}
          <fieldset className="sh-fieldset" disabled={Boolean(lockOf('dice'))}>
            {diceEdit ? (
              <DiceEditor
                initial={diceEdit}
                hideCount
                onSave={(g) => {
                  update((d) => {
                    const list = d.dice ?? []
                    const exists = list.some((x) => x.id === g.id)
                    return { ...d, dice: exists ? list.map((x) => (x.id === g.id ? g : x)) : [...list, g].slice(0, MAX_DICE_GROUPS) }
                  })
                  setDiceEdit(null)
                }}
                onCancel={() => setDiceEdit(null)}
              />
            ) : (
              <>
                <ul className="gtb-list">
                  {(draft.dice ?? []).length === 0 && <li className="gtb-muted">還沒設定</li>}
                  {(draft.dice ?? []).map((g) => (
                    <li key={g.id} className="gtb-line">
                      <span className="gtb-grow">
                        {g.name || '骰子'}：{diceSummaryText(g)}
                      </span>
                      <button type="button" className="gtb-link" onClick={() => setDiceEdit(g)}>
                        編輯
                      </button>
                      <button
                        type="button"
                        className="gtb-link"
                        onClick={() => update((d) => ({ ...d, dice: (d.dice ?? []).filter((x) => x.id !== g.id) }))}
                      >
                        刪除
                      </button>
                    </li>
                  ))}
                </ul>
                <div className="gtb-btnrow">
                  {(draft.dice ?? []).length < MAX_DICE_GROUPS && (
                    <button type="button" className="gtb-btn" onClick={() => setDiceEdit(newDiceGroup())}>
                      ＋ 新增一組
                    </button>
                  )}
                  <button type="button" className="gtb-btn" onClick={() => void openDiceHistory()}>
                    用歷史骰子
                  </button>
                </div>
                {showDiceHist && (
                  <div className="gtb-presets">
                    {diceTpls === null && !diceMsg && <p className="gtb-muted">讀取中…</p>}
                    {diceMsg && <p className="gtb-muted">{diceMsg}</p>}
                    {shownDiceTpls?.map((tpl) => (
                      <button key={tpl.id ?? tpl.title} type="button" className="gtb-tpl" onClick={() => useDiceTemplate(tpl)}>
                        {tpl.title}（{tpl.diceRows?.length ?? 0} 組
                        {draft.bggName && tpl.bggName === draft.bggName ? '・這款遊戲' : ''}
                        {tpl.mine ? '・我的' : ''}）
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
          </fieldset>
        </>
      )}

      {step === 'confirm' && (
        <>
          <p className="gtb-sub">遊戲：{draft.title}</p>
          <p className="gtb-muted">
            玩家（{draft.players.length}）：{draft.players.map((p) => p.name).join('、')}
          </p>
          <p className="gtb-sub">工具</p>
          {draft.tools.length === 0 && <p className="gtb-muted">不使用工具</p>}
          <ul className="gtb-list">
            {draft.tools.map((tool) => {
              const unset = unsetTools(draft).includes(tool)
              const detail =
                tool === 'resource'
                  ? `${draft.resRows.length} 種資源`
                  : tool === 'score'
                    ? `${draft.scoreRows.length} 個計分項目`
                    : tool === 'dice'
                      ? `${draft.dice?.length ?? 0} 組骰子`
                      : '開始後在遊戲桌設定'
              const at = steps.indexOf(tool === 'timer' || tool === 'round' ? 'confirm' : tool)
              return (
                <li key={tool} className="gtb-line">
                  <span className="gtb-grow">
                    {TOOL_INFO[tool].icon} {TOOL_INFO[tool].label}
                  </span>
                  {unset ? <span className="gtb-error">未設定</span> : <span className="gtb-muted">{detail}</span>}
                  {tool !== 'timer' && at >= 0 && (
                    <button type="button" className="gtb-link" onClick={() => setIndex(at)}>
                      {unset ? '去設定' : '修改'}
                    </button>
                  )}
                </li>
              )
            })}
          </ul>
          {unsetTools(draft).length > 0 && (
            <p className="gtb-muted">紅字的工具還沒設定，也可以直接開始，之後在桌上再補。</p>
          )}
        </>
      )}

      {msg && <p className="gtb-error">{msg}</p>}
      {message && <p className="gtb-error">{message}</p>}
      <div className="gtb-btnrow">
        <button type="button" className="gtb-btn" disabled={busy} onClick={index === 0 ? onBack : () => setIndex(index - 1)}>
          上一步
        </button>
        <button type="button" className="gtb-btn main" disabled={busy} onClick={next}>
          {busy ? '建立中…' : last ? '開始這桌' : '下一步'}
        </button>
      </div>
    </div>
  )
}

/* ───────────── 進行畫面 ───────────── */

type Tab = 'players' | 'dice' | 'score' | 'hold'

function Play({
  table,
  api,
  gatheringId,
  isAdmin,
  myId,
  box,
  onBox,
  members,
  onBack,
  intent,
  manageN,
}: {
  table: GameTableData
  api: RoomTablesApi
  gatheringId: string
  isAdmin: boolean
  myId: string | null
  box: DiceBox
  onBox: (fn: (b: DiceBox) => DiceBox) => void
  members: Member[]
  onLeft: (name: string, left: boolean) => void
  onBack: () => void
  // 標題旁「＋」新加入的工具：加入後接著做該工具的設定
  intent: { tool: TableTool; n: number } | null
  manageN: number
}) {
  const { armed, press } = useArm()
  const [tab, setTab] = useState<Tab>('players')
  const [openPlayer, setOpenPlayer] = useState<string | null>(null)
  const [editing, setEditing] = useState<'resource' | 'score' | null>(null)
  const [draftRows, setDraftRows] = useState<SheetRow[]>([])
  const [diceEdit, setDiceEdit] = useState<DiceGroup | null>(null)
  const [showTools, setShowTools] = useState(false)
  useEffect(() => {
    if (manageN === 0) return
    setShowTools(true)
    const t = window.setTimeout(() => document.getElementById('gtb-manage')?.scrollIntoView({ block: 'start' }), 60)
    return () => window.clearTimeout(t)
  }, [manageN])
  const [saving, setSaving] = useState(false)
  const [guest, setGuest] = useState('')
  const [manageMsg, setManageMsg] = useState('')
  const dr = useDiceRolls(table.id)

  const resOn = toolActive(table, 'resource')
  const scoreOn = toolActive(table, 'score')
  const diceOn = toolActive(table, 'dice')
  const timerOn = toolActive(table, 'timer')
  const holdOn = table.bggName === 'Rising Sun'
  const tabs: Tab[] = []
  // 沒勾資源計數器就不顯示玩家資源畫面；管理者仍需要玩家分頁（離場），沒有其他分頁時也要有一頁可看
  if (resOn || isAdmin) tabs.push('players')
  if (diceOn) tabs.push('dice')
  if (scoreOn) tabs.push('score')
  if (holdOn) tabs.push('hold')
  if (tabs.length === 0) tabs.push('players')
  const shownTab: Tab = tabs.includes(tab) ? tab : tabs[0]
  const TAB_LABEL: Record<Tab, string> = { players: '玩家', dice: '骰子', score: '計分', hold: '持有' }

  // 誰能改：桌子沒結束，而且是管理者，或這一格綁定的就是我
  function canEdit(p: TablePlayer): boolean {
    return !table.closed && (isAdmin || (myId !== null && p.userId === myId))
  }
  const hasMine = myId !== null && table.players.some((p) => p.userId === myId)

  function startEdit(kind: 'resource' | 'score') {
    setDraftRows(kind === 'resource' ? table.resRows : table.scoreRows)
    setEditing(kind)
  }

  async function finishEdit() {
    if (!editing || saving) return
    if (draftRows.some((r) => !r.name.trim())) return
    const rows = draftRows.map((r) => ({ ...r, name: r.name.trim() }))
    setSaving(true)
    const ok = await api.saveSetup(table, editing === 'resource' ? { resRows: rows } : { scoreRows: rows })
    setSaving(false)
    if (ok) setEditing(null)
  }

  function addTool(tool: TableTool) {
    if (!table.tools.includes(tool)) void api.saveSetup(table, { tools: [...table.tools, tool] })
    afterAdd(tool)
  }

  function afterAdd(tool: TableTool) {
    if (tool === 'resource') startEdit('resource')
    if (tool === 'score') startEdit('score')
    if (tool === 'dice') {
      setTab('dice')
      setDiceEdit(newDiceGroup())
    }
    if (tool === 'round') window.dispatchEvent(new CustomEvent(ROUND_SETUP_EVENT, { detail: { tableId: table.id } }))
  }

  useEffect(() => {
    if (intent) afterAdd(intent.tool)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [intent?.n])

  // 移除工具：只從這桌拿掉，已填的資源／計分資料先保留，再加入就還在
  function removeTool(tool: TableTool) {
    void api.saveSetup(table, {
      tools: table.tools.filter((x) => x !== tool),
      disabled: table.disabled.filter((x) => x !== tool),
    })
  }

  function toggleDisabled(tool: TableTool) {
    void api.saveSetup(table, {
      disabled: table.disabled.includes(tool) ? table.disabled.filter((x) => x !== tool) : [...table.disabled, tool],
    })
  }

  function saveDice(g: DiceGroup) {
    onBox((b) => {
      const exists = b.groups.some((x) => x.id === g.id)
      return { ...b, groups: exists ? b.groups.map((x) => (x.id === g.id ? g : x)) : [...b.groups, g] }
    })
    setDiceEdit(null)
  }

  function rollPicked() {
    const pick = box.pick ?? {}
    const rolled = new Map<string, string[]>()
    const parts: string[] = []
    const sync: RollPart[] = []
    box.groups.forEach((g, i) => {
      const n = pick[g.id] ?? 0
      if (n <= 0) return
      const results = rollGroup({ ...g, count: n })
      const name = g.name || `骰子 ${i + 1}`
      rolled.set(g.id, results)
      parts.push(`${name}：${summarize(results)}`)
      sync.push({ n: name, i: g.icon ?? '🎲', r: results })
    })
    if (parts.length === 0) return
    onBox((b) => ({
      ...b,
      groups: b.groups.map((g) => ({ ...g, results: rolled.get(g.id) ?? [] })),
      log: [parts.join('；'), ...b.log].slice(0, 5),
    }))
    // 桌子沒結束、而且是管理者或這桌綁定的玩家：把結果同步給大家；其他人只在自己手機顯示
    if (!table.closed && (isAdmin || hasMine)) void dr.roll(sync, '管理者')
  }

  function reroll(gid: string, index: number) {
    onBox((b) => {
      let line = ''
      const groups = b.groups.map((g, gi) => {
        if (g.id !== gid) return g
        const results = g.results.map((r, i) => (i === index ? rollDie(g.faces) : r))
        line = `${g.name || `骰子 ${gi + 1}`}：${summarize(results)}`
        return { ...g, results }
      })
      return { ...b, groups, log: line ? [line, ...b.log].slice(0, 5) : b.log }
    })
  }

  const ranking = useMemo(() => {
    const totals = table.players.map((p) => ({ id: p.id, total: totalOf(table, p.id) }))
    const sorted = totals.slice().sort((a, b) => b.total - a.total)
    const rank = new Map<string, number>()
    sorted.forEach((x, i) => {
      rank.set(x.id, i > 0 && sorted[i - 1].total === x.total ? (rank.get(sorted[i - 1].id) ?? i + 1) : i + 1)
    })
    return { totals, rank }
  }, [table])

  // 玩家管理（管理者）
  const boundIds = new Set(table.players.map((p) => p.userId).filter((x): x is string => !!x))
  const takenNames = new Set(table.players.map((p) => p.name.trim()))
  const freeMembers = members.filter((m) => !takenNames.has(m.name) && !(m.userId && boundIds.has(m.userId)))

  async function addMember(name: string, userId: string | null) {
    const n = name.trim().slice(0, 12)
    if (!n) return
    if (takenNames.has(n)) return setManageMsg('這桌已經有同名的玩家。')
    if (table.players.length >= MAX_PLAYERS) return setManageMsg(`最多 ${MAX_PLAYERS} 位玩家。`)
    setManageMsg('')
    await api.addPlayer(table.id, n, userId)
  }

  function rename(p: TablePlayer, value: string) {
    const n = value.trim().slice(0, 12)
    if (!n || n === p.name) return
    if (table.players.some((x) => x.id !== p.id && x.name.trim() === n)) {
      setManageMsg('這桌已經有同名的玩家。')
      return
    }
    setManageMsg('')
    void api.updatePlayer(p, { name: n })
  }

  if (editing) {
    const locked = new Set((editing === 'resource' ? table.resRows : table.scoreRows).map((r) => r.id))
    return (
      <div className="gtb-body">
        <p className="gtb-steps">{editing === 'resource' ? '新增資源種類' : '新增計分項目'}（原有的不能刪）</p>
        <RowsEditor
          kind={editing}
          rows={draftRows}
          onChange={setDraftRows}
          locked={locked}
          resNames={table.resRows.map((r) => r.name.trim()).filter(Boolean)}
        />
        {draftRows.some((r) => !r.name.trim()) && <p className="gtb-error">名稱不能空白。</p>}
        <NoteBang
          text={editing === 'resource' ? '新增的資源，每位玩家從起始數量開始。' : '新增的計分項目，所有人先是 0。'}
        />
        <div className="gtb-btnrow">
          <button type="button" className="gtb-btn" disabled={saving} onClick={() => setEditing(null)}>
            取消
          </button>
          <button type="button" className="gtb-btn main" disabled={saving} onClick={() => void finishEdit()}>
            {saving ? '儲存中…' : '完成'}
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="gtb-body">
      {timerOn && (
        <RoomTimer
          gatheringId={gatheringId}
          isAdmin={isAdmin}
          onTurnEnd={roundOn(table) ? () => void api.endTurn(table.id) : undefined}
          seatOrder={seatOrderUserIds(table)}
        />
      )}

      {table.players.length > 0 && (
        <div className="gtb-strip">
          {[...table.players]
            .sort((a, b) => Number(myId !== null && b.userId === myId) - Number(myId !== null && a.userId === myId))
            .map((p) => {
              const mine = myId !== null && p.userId === myId
              return (
                <button
                  key={p.id}
                  type="button"
                  className={`gtb-pcard${mine ? ' me' : ''}${p.left ? ' left' : ''}${roundOn(table) && currentTurnPlayer(table)?.id === p.id ? ' cur' : ''}`}
                  onClick={() => {
                    if (!resOn) return
                    setTab('players')
                    setOpenPlayer(p.id)
                  }}
                >
                  <span className="gtb-pcname">
                    <b>{p.name}</b>
                    {seatNo(table, p.id) !== null && <span className="gs-seat">{seatNo(table, p.id)}</span>}
                    {mine && <span className="gtb-me">你</span>}
                    {p.left && <small>已離場</small>}
                  </span>
                  {resOn && (
                    <span className="gtb-pres">
                      {table.resRows.slice(0, 3).map((r) => (
                        <span key={r.id}>
                          <IconView icon={r.icon} />
                          {resValue(table, p.id, r)}
                        </span>
                      ))}
                    </span>
                  )}
                </button>
              )
            })}
        </div>
      )}

      <div className="gtb-tabs">
        {tabs.map((k) => (
          <button key={k} type="button" className={shownTab === k ? 'on' : ''} onClick={() => setTab(k)}>
            {TAB_LABEL[k]}
          </button>
        ))}
      </div>

      {table.closed && <p className="gtb-muted">這桌已結束，只能看不能改。</p>}
      {!table.closed && !isAdmin && !hasMine && (
        <p className="gtb-muted">你還沒有被綁定到這桌的玩家格，目前只能看；需要編輯請找管理者幫你綁定。</p>
      )}

      {shownTab === 'players' && (
        <>
          <ul className="gtb-players">
            {table.players.map((p) => {
              const open = openPlayer === p.id
              const mine = myId !== null && p.userId === myId
              return (
                <li key={p.id} className={`${p.left ? 'left' : ''}${open ? ' open' : ''}`}>
                  <div className="gtb-phead">
                    <button type="button" className="gtb-pname" onClick={() => setOpenPlayer(open ? null : p.id)} aria-expanded={open}>
                      <b>{p.name}</b>
                      {mine && <span className="gtb-me">你</span>}
                      {p.left && <small>已離場</small>}
                    </button>
                  </div>
                  {resOn && !open && (
                    <p className="gtb-sumline">
                      {table.resRows.map((r) => (
                        <span key={r.id}>
                          <IconView icon={r.icon} />
                          {resValue(table, p.id, r)}
                        </span>
                      ))}
                    </p>
                  )}
                  {resOn && open && canEdit(p) && (
                    <ul className="gtb-resedit">
                      {table.resRows.map((r) => {
                        const v = resValue(table, p.id, r)
                        return (
                          <li key={r.id}>
                            <span className="gtb-rname">
                              <IconView icon={r.icon} /> {r.name}
                            </span>
                            <button type="button" className="gtb-sq" aria-label={`${r.name} 減 1`} onClick={() => api.setValue(p.id, 'res', r.id, v - 1)}>
                              －
                            </button>
                            <input className="gtb-in gtb-num" type="number" min={0} value={v} onChange={(e) => api.setValue(p.id, 'res', r.id, Number(e.target.value))} />
                            <button type="button" className="gtb-sq" aria-label={`${r.name} 加 1`} onClick={() => api.setValue(p.id, 'res', r.id, v + 1)}>
                              ＋
                            </button>
                          </li>
                        )
                      })}
                    </ul>
                  )}
                  {resOn && open && !canEdit(p) && (
                    <ul className="gtb-resedit">
                      {table.resRows.map((r) => (
                        <li key={r.id}>
                          <span className="gtb-rname">
                            <IconView icon={r.icon} /> {r.name}
                          </span>
                          <span className="gtb-rovalue">{resValue(table, p.id, r)}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              )
            })}
          </ul>
        </>
      )}

      {shownTab === 'dice' && (
        <>
          {diceEdit ? (
            <DiceEditor initial={diceEdit} hideCount onSave={saveDice} onCancel={() => setDiceEdit(null)} />
          ) : (
            <DiceTray
              groups={box.groups}
              pick={box.pick ?? {}}
              log={box.log}
              maxGroups={MAX_DICE_GROUPS}
              onPick={(next) => onBox((b) => ({ ...b, pick: next }))}
              onRoll={rollPicked}
              onReroll={reroll}
              onEdit={(g) => setDiceEdit(g)}
              onDelete={(id) =>
                onBox((b) => {
                  const pick = { ...(b.pick ?? {}) }
                  delete pick[id]
                  return { ...b, groups: b.groups.filter((x) => x.id !== id), pick }
                })
              }
              onAdd={() => setDiceEdit(newDiceGroup())}
            />
          )}
          {!diceEdit && (
            <DiceRollFeed rolls={dr.rolls} error={dr.error} canClear={isAdmin} onClear={() => void dr.clear()} />
          )}
        </>
      )}

      {shownTab === 'score' && (
        <>
          {table.scoreRows.length === 0 ? (
            <p className="gtb-muted">還沒有計分項目。</p>
          ) : (
            <div className="gtb-scroll">
              <table className="gtb-table">
                <thead>
                  <tr>
                    <th />
                    {table.players.map((p) => (
                      <th key={p.id} className={p.left ? 'left' : ''}>
                        {p.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {table.scoreRows.map((row) => {
                    const link = linkedResource(table, row)
                    return (
                      <tr key={row.id}>
                        <th>
                          <IconView icon={row.icon} /> {row.name}
                          <small>
                            {row.sign === -1 ? '－' : '＋'}
                            {fmt(row.mult)}
                            {link ? `・取自${link.name}` : ''}
                          </small>
                        </th>
                        {table.players.map((p) => (
                          <td key={p.id}>
                            {link || !canEdit(p) ? (
                              <span className="gtb-auto">{cellValue(table, row, p.id)}</span>
                            ) : (
                              <input
                                className="gtb-in gtb-cell"
                                type="number"
                                min={0}
                                value={table.scores[p.id]?.[row.id] ?? 0}
                                onChange={(e) => api.setValue(p.id, 'score', row.id, Number(e.target.value))}
                              />
                            )}
                          </td>
                        ))}
                      </tr>
                    )
                  })}
                  <tr className="gtb-total">
                    <th>總分</th>
                    {table.players.map((p) => (
                      <td key={p.id}>{fmt(ranking.totals.find((x) => x.id === p.id)?.total ?? 0)}</td>
                    ))}
                  </tr>
                  <tr className="gtb-rank">
                    <th>名次</th>
                    {table.players.map((p) => (
                      <td key={p.id}>{ranking.rank.get(p.id) ?? '-'}</td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          )}
          <NoteBang
            text={`每項分數＝數字 × 每個算幾分（${table.scoreRows.length > 0 ? `例：${table.scoreRows[0].name} ${rowPoints(table.scoreRows[0], 3) >= 0 ? '＋' : ''}${fmt(rowPoints(table.scoreRows[0], 3))}／3 個` : '尚無項目'}）。`}
          />
        </>
      )}

      {shownTab === 'hold' && (
        <TableHoldings
          table={table}
          isAdmin={isAdmin}
          canEdit={(pid) => {
            const p = table.players.find((x) => x.id === pid)
            return !!p && canEdit(p)
          }}
          onCount={(pid, itemId, count) => api.setValue(pid, 'hold', itemId, count)}
          onSets={(sets) => void api.saveSetup(table, { holdSets: sets })}
        />
      )}

      {isAdmin && (
        <div className="gtb-manage" id="gtb-manage">
          {showTools && (
            <div className="gtb-card">
              <button type="button" className="gtb-link" onClick={() => setShowTools(false)}>
                收起工具與設定
              </button>
              <p className="gtb-sub">工具（可停用或移除；移除後資料先保留，再加入就還在）</p>
              <ul className="gtb-toollist">
                {ALL_TOOLS.map((tool) => {
                  const has = table.tools.includes(tool)
                  const off = table.disabled.includes(tool)
                  return (
                    <li key={tool}>
                      <span>
                        {TOOL_INFO[tool].icon} {TOOL_INFO[tool].label}
                        {has && off ? '（已停用）' : ''}
                      </span>
                      {!has ? (
                        <button type="button" className="gtb-btn" onClick={() => addTool(tool)}>
                          加入
                        </button>
                      ) : (
                        <span className="gtb-toolbtns">
                          {off ? (
                            <button type="button" className="gtb-btn" onClick={() => toggleDisabled(tool)}>
                              重新啟用
                            </button>
                          ) : (
                            <button type="button" className="gtb-btn" onClick={() => press(`off-${tool}`, () => toggleDisabled(tool))}>
                              {armed === `off-${tool}` ? '再按一次停用' : '停用'}
                            </button>
                          )}
                          <button type="button" className="gtb-btn" onClick={() => press(`rm-${tool}`, () => removeTool(tool))}>
                            {armed === `rm-${tool}` ? '再按一次移除' : '移除'}
                          </button>
                        </span>
                      )}
                    </li>
                  )
                })}
              </ul>
              <div className="gtb-btnrow">
                {table.tools.includes('resource') && (
                  <button type="button" className="gtb-btn" onClick={() => startEdit('resource')}>
                    ＋ 新增資源種類
                  </button>
                )}
                {table.tools.includes('score') && (
                  <button type="button" className="gtb-btn" onClick={() => startEdit('score')}>
                    ＋ 新增計分項目
                  </button>
                )}
              </div>

              <p className="gtb-sub">玩家與帳號綁定（綁定的人可以自己改自己的數字；移除玩家會一併刪掉他的數字）</p>
              <ul className="gtb-list">
                {table.players.map((p) => (
                  <li key={`${p.id}-${p.name}`} className="gtb-line gtb-wrap">
                    <input
                      className="gtb-in gtb-grow"
                      defaultValue={p.name}
                      maxLength={12}
                      aria-label="玩家名稱"
                      onBlur={(e) => rename(p, e.target.value)}
                    />
                    <select
                      className="gtb-in gtb-bind"
                      aria-label="綁定帳號"
                      value={p.userId ?? ''}
                      onChange={(e) => void api.updatePlayer(p, { userId: e.target.value || null })}
                    >
                      <option value="">未綁定（訪客）</option>
                      {members
                        .filter((m) => m.userId && (m.userId === p.userId || !boundIds.has(m.userId)))
                        .map((m) => (
                          <option key={m.userId} value={m.userId ?? ''}>
                            {m.name}
                          </option>
                        ))}
                    </select>
                    <button
                      type="button"
                      className="gtb-link"
                      onClick={() => press(`rp-${p.id}`, () => void api.removePlayer(p.id))}
                    >
                      {armed === `rp-${p.id}` ? '再按一次移除' : '移除'}
                    </button>
                  </li>
                ))}
              </ul>
              {freeMembers.length > 0 && table.players.length < MAX_PLAYERS && (
                <div className="gtb-chips">
                  {freeMembers.map((m) => (
                    <button key={m.userId ?? m.name} type="button" onClick={() => void addMember(m.name, m.userId)}>
                      ＋ {m.name}
                    </button>
                  ))}
                </div>
              )}
              <div className="gtb-line">
                <input className="gtb-in gtb-grow" value={guest} maxLength={12} placeholder="加入訪客（不綁帳號）" onChange={(e) => setGuest(e.target.value)} />
                <button
                  type="button"
                  className="gtb-btn"
                  onClick={() => {
                    void addMember(guest, null)
                    setGuest('')
                  }}
                >
                  加入
                </button>
              </div>
              {manageMsg && <p className="gtb-error">{manageMsg}</p>}
            </div>
          )}
        </div>
      )}

      <div className="gtb-btnrow">
        <button type="button" className="gtb-btn" onClick={onBack}>
          ‹ 回房間
        </button>
        {isAdmin && (
          <button
            type="button"
            className="gtb-btn"
            onClick={() => press('close', () => void api.saveSetup(table, { closed: !table.closed }))}
          >
            {table.closed ? '重新開啟這桌' : armed === 'close' ? '再按一次，結束這桌' : '結束這桌'}
          </button>
        )}
      </div>
    </div>
  )
}

/* ───────────── 入口：房間視窗裡的「遊戲桌」區塊 ───────────── */

type View = { kind: 'list' } | { kind: 'setup' } | { kind: 'table'; id: string }

type CoverGame = { b: string; name: string; slug?: string }

// 今天的遊戲封面：點一下開桌或進入；已有桌的遊戲，長按（約 0.5 秒）再開一桌
function GameCover({
  game,
  badge,
  enabled,
  onOpen,
  onLong,
}: {
  game: CoverGame
  badge: string
  enabled: boolean
  onOpen: () => void
  onLong: (() => void) | null
}) {
  const timer = useRef<number | null>(null)
  const fired = useRef(false)
  function clear() {
    if (timer.current !== null) {
      window.clearTimeout(timer.current)
      timer.current = null
    }
  }
  useEffect(() => () => clear(), [])
  return (
    <li>
      <button
        type="button"
        className={`gtb-cover${enabled ? '' : ' is-off'}`}
        aria-label={game.name}
        onPointerDown={() => {
          fired.current = false
          clear()
          if (!onLong) return
          timer.current = window.setTimeout(() => {
            timer.current = null
            fired.current = true
            onLong()
          }, 500)
        }}
        onPointerUp={clear}
        onPointerLeave={clear}
        onPointerCancel={clear}
        onContextMenu={(e) => e.preventDefault()}
        onClick={() => {
          if (fired.current) {
            fired.current = false
            return
          }
          if (enabled) onOpen()
        }}
      >
        <span className="gtb-cover-img">
          <CoverImage
            version={0}
            className="gtb-cover-photo"
            slug={game.slug ?? ''}
            alt={game.name}
            fallback={<span aria-hidden="true">🎲</span>}
          />
          {badge && <span className="gtb-cover-badge">{badge}</span>}
        </span>
        <span className="gtb-cover-name">{game.name}</span>
      </button>
    </li>
  )
}

export default function GameTable({
  gatheringId,
  isAdmin,
  games,
  attendees,
  onActiveChange,
  onRate,
  onMineGames,
}: {
  gatheringId: string
  isAdmin: boolean
  games: CoverGame[]
  attendees: string[]
  onActiveChange: (active: boolean) => void
  // 一般出席者在封面二選一選「去評分」時呼叫（由房間視窗關掉自己、打開評分視窗）
  onRate?: (games: string[]) => void
  // 回報「我被加進桌的遊戲」（bggName），評分時用來自動勾選
  onMineGames?: (bggNames: string[]) => void
}) {
  const session = useSession()
  const myId = session?.user?.id ?? null
  const api = useRoomTables(gatheringId)
  const [local, setLocal] = useState<LocalStore>(() => loadStore(gatheringId))
  // 成員協助設定第 2 步：選了遊戲的草稿同步到資料庫（目前只有管理者讀寫）
  const { discard: discardRemoteDraft } = useSetupDraftSync(gatheringId, isAdmin, myId, local, setLocal)
  const [view, setView] = useState<View>({ kind: 'list' })
  const { locks: setupLocks, refresh: refreshLocks } = useSetupLocks(
    gatheringId,
    local.draft?.bggName ?? null,
    isAdmin && view.kind === 'setup',
  )
  // 成員：封面預覽裡的「協助設定」（這款有草稿、且我已按加入才出現）
  const [helpFor, setHelpFor] = useState<CoverGame | null>(null)
  const [canHelp, setCanHelp] = useState(false)
  const [roster, setRoster] = useState<Member[]>([])
  const [busy, setBusy] = useState(false)
  const [startMsg, setStartMsg] = useState('')
  const [plusOpen, setPlusOpen] = useState(false)
  const [intent, setIntent] = useState<{ tool: TableTool; n: number } | null>(null)
  // 全螢幕標題列「⋯」：每按一次 +1，Play 看到變動就展開「工具與設定」並捲過去
  const [manageN, setManageN] = useState(0)
  // 終局記分板：boardOpen＝手動開著；boardSeen＝每桌已經看過（關掉）的終局時間，同一次終局只自動跳出一次
  const [boardOpen, setBoardOpen] = useState(false)
  const [boardSeen, setBoardSeen] = useState<Record<string, number>>({})
  const [hint, setHint] = useState('')
  const [choose, setChoose] = useState<CoverGame | null>(null)
  // 管理者還沒完成遊戲設定前，成員點封面只看得到：聚會成員、各人玩過這款幾次、歷史最高分
  const [preview, setPreview] = useState<CoverGame | null>(null)
  const [previewStats, setPreviewStats] = useState<{ members: Array<{ n: string; plays: number }>; best: number | null } | null>(null)
  // 管理者點封面開這款前，先選這款要玩的成員（寫入邀請，被選到的人會看到「已被加入遊戲」）
  const [inviting, setInviting] = useState<CoverGame | null>(null)
  // 一般出席者：這場聚會裡我被邀請、還沒按「加入」的遊戲（bggName）
  const [myInvites, setMyInvites] = useState<Set<string>>(() => new Set())
  const [inviteBusy, setInviteBusy] = useState(false)
  const { armed, press } = useArm()

  useEffect(() => {
    setPreviewStats(null)
    if (!preview) return
    let alive = true
    void supabase.rpc('get_game_room_preview', { p_gathering: gatheringId, p_bgg: preview.b }).then((res) => {
      if (!alive || res.error || !res.data) return
      setPreviewStats(res.data as { members: Array<{ n: string; plays: number }>; best: number | null })
    })
    return () => {
      alive = false
    }
  }, [preview, gatheringId])

  useEffect(() => {
    setCanHelp(false)
    if (isAdmin || !preview) return
    let alive = true
    // 有草稿、而且還有已勾選但沒設定的資源／計分／骰子時才出現「協助設定」
    void fetchRemoteDraft(gatheringId, preview.b).then((r) => {
      if (!alive || !r) return
      if (unsetTools(r.draft).length > 0) setCanHelp(true)
    })
    return () => {
      alive = false
    }
  }, [isAdmin, preview, gatheringId])

  useEffect(() => {
    if (isAdmin || !myId) return
    let alive = true
    function load() {
      void supabase.rpc('get_my_game_invites').then((res) => {
        if (!alive || res.error) return
        const rows = (res.data ?? []) as Array<{ out_gathering_id: string; out_bgg_name: string; out_accepted_at: string | null }>
        setMyInvites(
          new Set(rows.filter((r) => r.out_gathering_id === gatheringId && r.out_accepted_at === null).map((r) => r.out_bgg_name)),
        )
      })
    }
    load()
    window.addEventListener(INVITES_CHANGED, load)
    return () => {
      alive = false
      window.removeEventListener(INVITES_CHANGED, load)
    }
  }, [isAdmin, myId, gatheringId])

  async function acceptInvite(bgg: string) {
    setInviteBusy(true)
    const { error } = await supabase.rpc('accept_game_invite', { p_gathering: gatheringId, p_bgg: bgg })
    setInviteBusy(false)
    if (error) {
      setHint('加入失敗，請再試一次。')
      return
    }
    setMyInvites((cur) => {
      const next = new Set(cur)
      next.delete(bgg)
      return next
    })
    window.dispatchEvent(new Event(INVITES_CHANGED))
    setPreview(null)
    setHint('已加入這款遊戲，等管理者設定完成就能使用。')
  }

  useEffect(() => {
    saveStore(gatheringId, local)
  }, [gatheringId, local])

  useEffect(() => {
    onActiveChange(view.kind !== 'list')
  }, [view.kind, onActiveChange])

  // 聚會成員（含帳號 id），給管理者帶入玩家、綁定帳號用
  useEffect(() => {
    if (!isAdmin) return
    let alive = true
    void supabase.rpc('get_room_players', { p_gathering: gatheringId }).then((res) => {
      if (!alive || res.error) return
      const rows = (res.data ?? []) as RosterRow[]
      setRoster(rows.map((r) => ({ userId: r.out_user_id, name: r.out_name })))
    })
    return () => {
      alive = false
    }
  }, [gatheringId, isAdmin])

  const members = useMemo<Member[]>(
    () => (roster.length > 0 ? roster : attendees.map((n) => ({ userId: null, name: n }))),
    [roster, attendees],
  )

  // 離場名單只存在管理者這支手機，套到每桌的玩家上
  const tables = useMemo(
    () =>
      api.tables.map((t) => ({
        ...t,
        players: t.players.map((p) => ({ ...p, left: local.left.includes(p.name) })),
      })),
    [api.tables, local.left],
  )
  const shown = tables.filter((t) => isAdmin || t.phase === 'play')
  const table = view.kind === 'table' ? (tables.find((t) => t.id === view.id) ?? null) : null

  const mineKey = myId
    ? games
        .filter((g) => shown.some((t) => t.bggName === g.b && t.players.some((p) => p.userId === myId)))
        .map((g) => g.b)
        .join('|')
    : ''
  const mineCb = useRef(onMineGames)
  mineCb.current = onMineGames
  useEffect(() => {
    mineCb.current?.(mineKey ? mineKey.split('|') : [])
  }, [mineKey])

  // 開著的那桌被刪掉（例如管理者刪了）就回到清單
  useEffect(() => {
    if (view.kind === 'table' && api.loaded && !table) setView({ kind: 'list' })
  }, [view, api.loaded, table])

  function setLeft(name: string, left: boolean) {
    setLocal((cur) => ({
      ...cur,
      left: left ? (cur.left.includes(name) ? cur.left : [...cur.left, name]) : cur.left.filter((x) => x !== name),
    }))
  }

  function updateDraft(fn: (d: Draft) => Draft) {
    setLocal((cur) => (cur.draft ? { ...cur, draft: fn(cur.draft) } : cur))
  }

  // 預設工具：第一次開桌時，把精靈（或這支手機上已設定的草稿）的內容留成預設，之後每桌都從它開始
  function openSetup() {
    setStartMsg('')
    setLocal((cur) => {
      const d = cur.draft
      const preset = cur.preset ?? (d && hasConfig(d) ? presetOf(d) : null)
      return { ...cur, preset, draft: d ?? draftFromPreset(preset, null) }
    })
    setView({ kind: 'setup' })
  }

  // 點某款遊戲的封面開新桌：只換遊戲與桌名，不動草稿裡的工具與設定
  function openSetupFor(g: CoverGame) {
    setStartMsg('')
    setLocal((cur) => {
      const d = cur.draft
      const preset = cur.preset ?? (d && hasConfig(d) ? presetOf(d) : null)
      if (d) {
        const mark = d.preset === undefined && hasConfig(d) ? { preset: true } : {}
        return { ...cur, preset, draft: { ...d, bggName: g.b, title: g.name, ...mark } }
      }
      return { ...cur, preset, draft: draftFromPreset(preset, g) }
    })
    setView({ kind: 'setup' })
  }

  async function startDraft() {
    if (!local.draft || busy) return
    let draft = local.draft
    setBusy(true)
    setStartMsg('')
    if (draft.bggName) {
      // 還有成員在設定：先等他按完成，或在設定畫面按「解除鎖定」
      const held = (await fetchSetupLocks(gatheringId, draft.bggName)).filter((l) => !l.mine)
      if (held.length > 0) {
        setBusy(false)
        setStartMsg(`${held.map((l) => l.name).join('、')} 還在設定，請等對方按「完成」，或在設定畫面按「解除鎖定」。`)
        return
      }
      // 用資料庫最新的資源／計分／骰子建桌（成員剛改完，這支手機的畫面可能還是舊的）
      const remote = await fetchRemoteDraft(gatheringId, draft.bggName)
      if (remote && remote.updatedBy !== myId) {
        draft = { ...draft, resRows: remote.draft.resRows, scoreRows: remote.draft.scoreRows, dice: remote.draft.dice }
      }
    }
    // 只帶「已按加入」的受邀成員；訪客、自己不受影響。沒有邀請紀錄時維持原樣
    if (draft.bggName) {
      const inv = await supabase
        .from('game_room_invites')
        .select('user_id, accepted_at')
        .eq('gathering_id', gatheringId)
        .eq('bgg_name', draft.bggName)
      if (!inv.error && inv.data && inv.data.length > 0) {
        const accepted = new Set(
          inv.data.filter((x) => x.accepted_at !== null).map((x) => x.user_id as string),
        )
        const kept = draft.players.filter((p) => !p.userId || p.userId === myId || accepted.has(p.userId))
        if (kept.length < 2) {
          setBusy(false)
          setStartMsg(`已按「加入」的人不足（含你目前 ${kept.length} 位）。請等對方按加入，或在設定的玩家區手動加入訪客。`)
          return
        }
        draft = { ...draft, players: kept }
      }
    }
    const r = await api.createFromDraft(draft)
    setBusy(false)
    const newId = r.id
    if (!newId) {
      setStartMsg(r.message || '建立失敗，請再試一次。')
      return
    }
    void discardRemoteDraft(draft.bggName)
    // 新增聚會精靈設好的骰子（草稿帶來的）搬到這桌的骰子盒，並預設擲出設定的顆數
    const groups = draft.dice ?? []
    setLocal((cur) => ({
      ...cur,
      draft: null,
      dice:
        groups.length > 0
          ? {
            ...cur.dice,
            [newId]: { groups, log: [], pick: Object.fromEntries(groups.map((g) => [g.id, g.count])) },
          }
          : cur.dice,
    }))
    setView({ kind: 'table', id: newId })
  }

  async function removeTable(id: string) {
    const ok = await api.deleteTable(id)
    if (!ok) return
    setLocal((cur) => {
      const dice = { ...cur.dice }
      delete dice[id]
      return { ...cur, dice }
    })
  }

  const errorLine = api.error ? (
    <p className="gtb-error">
      {api.error}{' '}
      <button type="button" className="gtb-link" onClick={api.clearError}>
        知道了
      </button>
    </p>
  ) : null

  if (view.kind === 'setup' && isAdmin && local.draft) {
    return (
      <div className="gtb-root gtb-root-x">
        <div className="gtb-head">
          <p className="gtb-title">{local.draft.title.trim() || '新的一桌'}</p>
          <span className="gtb-badge">設定中</span>
        </div>
        {errorLine}
        <Setup
          draft={local.draft}
          update={updateDraft}
          members={members}
          leftNames={local.left}
          busy={busy}
          message={startMsg}
          onBack={() => {
            // 第一步按「上一步」：回去重選這款的成員（草稿會保留）；沒有其他成員就回房間
            const d = local.draft
            setView({ kind: 'list' })
            if (d && d.bggName && members.some((m) => m.userId && m.userId !== myId)) {
              setInviting({ b: d.bggName, name: d.title })
            }
          }}
          onStart={() => void startDraft()}
          locks={setupLocks}
          onUnlock={(tool) => {
            const bgg = local.draft?.bggName
            if (!bgg) return
            void supabase
              .rpc('game_setup_unlock', { p_gathering: gatheringId, p_bgg: bgg, p_tool: tool })
              .then(() => refreshLocks())
          }}
          hasPreset={local.preset != null}
          onSavePreset={() =>
            setLocal((cur) => (cur.draft ? { ...cur, preset: presetOf(cur.draft) } : cur))
          }
          onClearPreset={() =>
            setLocal((cur) => ({
              ...cur,
              preset: null,
              draft: cur.draft
                ? { ...cur.draft, resRows: [], scoreRows: [], dice: [], preset: false }
                : cur.draft,
            }))
          }
        />
      </div>
    )
  }

  if (table) {
    const box = local.dice[table.id] ?? emptyDice()
    const addable = ALL_TOOLS.filter((tool) => !table.tools.includes(tool))
    const canPlus = isAdmin && table.phase === 'play' && !table.closed && addable.length > 0
    // 進行中的桌子（Let's start）用全螢幕；沒設定完成的桌子維持原本的小畫面
    const full = table.phase === 'play'
    const shell = (
      <div className={`gtb-root gtb-root-x${full ? ' gtb-full' : ''}`}>
        <div className="gtb-head">
          <p className="gtb-title">{table.title.trim() || '未命名的一桌'}</p>
          <span className="gtb-badge">{table.phase === 'setup' ? '未完成' : table.closed ? '已結束' : '進行中'}</span>
          {canPlus && (
            <span className="gtp-wrap">
              <button
                type="button"
                className="gtp-btn"
                aria-label="加入其他工具"
                aria-expanded={plusOpen}
                onClick={() => setPlusOpen((v) => !v)}
              >
                <svg width="1.2em" height="1.2em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <rect x="3" y="3" width="18" height="18" rx="4" />
                  <path d="M12 8v8M8 12h8" />
                </svg>
              </button>
              {plusOpen && (
                <>
                  <span className="gtp-back" onClick={() => setPlusOpen(false)} />
                  <span className="gtp-menu" role="menu">
                    {addable.map((tool) => (
                      <button
                        key={tool}
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setPlusOpen(false)
                          void api.saveSetup(table, { tools: [...table.tools, tool] })
                          setIntent({ tool, n: Date.now() })
                        }}
                      >
                        <span aria-hidden="true">{TOOL_INFO[tool].icon}</span> {TOOL_INFO[tool].label}
                      </button>
                    ))}
                  </span>
                </>
              )}
            </span>
          )}
          {full && isAdmin && (
            <button type="button" className="ui-iconbtn gtb-more" aria-label="工具與設定" onClick={() => setManageN((n) => n + 1)}>
              <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <circle cx="5" cy="12" r="1.8" />
                <circle cx="12" cy="12" r="1.8" />
                <circle cx="19" cy="12" r="1.8" />
              </svg>
            </button>
          )}
          {full && (
            <button type="button" className="ui-iconbtn ui-desktop-close gtb-exit" aria-label="離開全螢幕，回房間" onClick={() => setView({ kind: 'list' })}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          )}
        </div>
        <div className={full ? 'gtb-full-body' : undefined}>
        {errorLine}
        {table.phase === 'setup' ? (
          <div className="gtb-body">
            <p className="gtb-muted">這桌沒有設定完成（可能是中途斷線），請刪除後重新開一桌。</p>
            <div className="gtb-btnrow">
              <button type="button" className="gtb-btn" onClick={() => setView({ kind: 'list' })}>
                ‹ 回房間
              </button>
              {isAdmin && (
                <button
                  type="button"
                  className="gtb-btn"
                  onClick={() =>
                    press(`del-${table.id}`, () => {
                      setView({ kind: 'list' })
                      void removeTable(table.id)
                    })
                  }
                >
                  {armed === `del-${table.id}` ? '再按一次刪除' : '刪除這桌'}
                </button>
              )}
            </div>
          </div>
        ) : (
          <Play
            key={table.id}
            table={table}
            api={api}
            gatheringId={gatheringId}
            isAdmin={isAdmin}
            myId={myId}
            box={box}
            onBox={(fn) =>
              setLocal((cur) => ({ ...cur, dice: { ...cur.dice, [table.id]: fn(cur.dice[table.id] ?? emptyDice()) } }))
            }
            members={members}
            onLeft={setLeft}
            onBack={() => setView({ kind: 'list' })}
            intent={intent}
            manageN={manageN}
          />
        )}
        </div>
        {full && <RoundHost table={table} api={api} gatheringId={gatheringId} isAdmin={isAdmin} myId={myId} />}
        {full && <SeatHost table={table} api={api} gatheringId={gatheringId} isAdmin={isAdmin} myId={myId} />}
        {full && (
          <GameFullNav
            bggName={table.bggName}
            gameName={table.title.trim()}
            extra={
              <>
                <SeatButton table={table} isAdmin={isAdmin} myId={myId} />
                {toolActive(table, 'timer') && !table.closed && table.finalAt == null && (
                  <TimerEndButton
                    gatheringId={gatheringId}
                    isAdmin={isAdmin}
                    myId={myId}
                    onTurnEnd={roundOn(table) ? () => void api.endTurn(table.id) : undefined}
                  />
                )}
                <RoundButtons table={table} api={api} isAdmin={isAdmin} myId={myId} onOpenBoard={() => setBoardOpen(true)} />
              </>
            }
          />
        )}
        {full && (
          <FinalBoard
            table={table}
            myId={myId}
            isAdmin={isAdmin}
            open={boardOpen || (table.finalAt != null && boardSeen[table.id] !== table.finalAt)}
            onClose={() => {
              setBoardOpen(false)
              setBoardSeen((cur) => ({ ...cur, [table.id]: table.finalAt ?? 0 }))
            }}
            onAgain={(n) => void api.roundAgain(table.id, n)}
          />
        )}
      </div>
    )
    return full ? <FullShell onExit={() => setView({ kind: 'list' })}>{shell}</FullShell> : shell
  }

  const counts: Record<string, number> = {}
  for (const t of shown) if (t.bggName) counts[t.bggName] = (counts[t.bggName] ?? 0) + 1
  // 管理者看全部的桌（要能刪除）；一般出席者只看「沒有對應封面」或「同一款有多桌」的桌
  // 一般出席者只有「被加進這桌」（玩家格綁定自己的帳號）才看得到這桌的工具
  const isMine = (t: { players: Array<{ userId: string | null }> }) => !!myId && t.players.some((p) => p.userId === myId)
  const listed = isAdmin
    ? shown
    : shown.filter(
      (t) =>
        isMine(t) &&
        (!t.bggName || !games.some((g) => g.b === t.bggName) || (counts[t.bggName] ?? 0) > 1),
    )

  function tablesOf(g: CoverGame) {
    return shown.filter((t) => t.bggName === g.b)
  }
  function latest(list: typeof shown) {
    return list.reduce((a, b) => (b.createdAt > a.createdAt ? b : a))
  }
  function badgeOf(g: CoverGame): string {
    const list = tablesOf(g)
    const active = list.filter((t) => t.phase === 'play' && !t.closed)
    if (active.length > 0) return active.length > 1 ? `進行中 ×${active.length}` : '進行中'
    if (list.some((t) => t.phase === 'setup')) return '未完成'
    if (list.length > 0) return '已結束'
    if (!isAdmin && myInvites.has(g.b)) return '邀請你加入'
    return ''
  }
  // 管理者點封面：有其他成員就先選這款的成員，沒有就直接進設定
  function askInvite(g: CoverGame) {
    if (members.some((m) => m.userId && m.userId !== myId)) setInviting(g)
    else openSetupFor(g)
  }
  function pickTable(list: typeof shown) {
    const active = list.filter((t) => t.phase === 'play' && !t.closed)
    return latest(active.length > 0 ? active : list)
  }
  function openCover(g: CoverGame) {
    const list = tablesOf(g)
    if (isAdmin) {
      if (list.length > 0) setView({ kind: 'table', id: pickTable(list).id })
      else askInvite(g)
      return
    }
    // 一般出席者：被加進這款遊戲的桌 → 二選一（去評分／使用工具）；沒被加進 → 只提醒
    if (list.filter(isMine).length === 0) {
      // 還沒被加進這款的桌（管理者還在設定、或沒把你加進去）：只看聚會成員、玩過次數與歷史最高分
      setChoose(null)
      setHint('')
      setPreview(g)
      return
    }
    setHint('')
    setPreview(null)
    setChoose(g)
  }
  function openToolsOf(g: CoverGame) {
    const mineList = tablesOf(g).filter(isMine)
    setChoose(null)
    if (mineList.length > 0) setView({ kind: 'table', id: pickTable(mineList).id })
  }

  return (
    <div className="gtb-root gtb-root-x">
      <div className="gtb-head">
        <p className="gtb-title">今天的遊戲（{games.length}）</p>
      </div>
      {errorLine}
      {games.length === 0 ? (
        <p className="gtb-muted">這場還沒有指定遊戲。</p>
      ) : (
        <ul className="gtb-covers">
          {games.map((g) => {
            const has = tablesOf(g).length > 0
            return (
              <GameCover
                key={g.b}
                game={g}
                badge={badgeOf(g)}
                enabled
                onOpen={() => openCover(g)}
                onLong={isAdmin && has ? () => askInvite(g) : null}
              />
            )
          })}
        </ul>
      )}
      {isAdmin && games.length > 0 && (
        <NoteBang text="點封面開桌或進入；已有桌的遊戲，長按封面可再開一桌。" />
      )}
      {!isAdmin && hint && <p className="gtb-muted">{hint}</p>}
      {!isAdmin && preview && (
        <div className="gtb-choice" role="dialog" aria-label={preview.name}>
          <p className="gtb-sub">{preview.name}</p>
          <p className="gtb-muted">管理者還在設定這款遊戲，設定完成後會通知你加入。</p>
          <p className="gtb-sub">今天的成員（{members.length}）</p>
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 4, textAlign: 'left' }}>
            {members.map((m) => {
              const plays = previewStats?.members.find((x) => x.n === m.name)?.plays
              return (
                <li key={m.userId ?? m.name}>
                  {m.name}
                  {plays !== undefined && <span className="gtb-muted">・玩過 {plays} 次</span>}
                </li>
              )
            })}
          </ul>
          {previewStats && (
            <p className="gtb-muted">{previewStats.best !== null ? `歷史最高分 ${previewStats.best} 分` : '還沒有這款的計分紀錄'}</p>
          )}
          <div className="gtb-btnrow">
            {myInvites.has(preview.b) && (
              <button type="button" className="gtb-btn main" disabled={inviteBusy} onClick={() => void acceptInvite(preview.b)}>
                加入這款遊戲
              </button>
            )}
            {canHelp && (
              <button type="button" className="gtb-btn" onClick={() => setHelpFor(preview)}>
                協助設定
              </button>
            )}
            <button type="button" className="gtb-link" onClick={() => setPreview(null)}>
              關閉
            </button>
          </div>
        </div>
      )}
      {!isAdmin && helpFor && (
        <SetupHelp
          gatheringId={gatheringId}
          game={{ b: helpFor.b, name: helpFor.name }}
          onClose={() => setHelpFor(null)}
          renderRows={(kind, rows, onChange, resNames) => (
            <RowsEditor
              kind={kind}
              rows={rows}
              onChange={onChange}
              locked={new Set()}
              resNames={resNames}
              gameBgg={helpFor.b}
              gameName={helpFor.name}
            />
          )}
        />
      )}
      {!isAdmin && choose && (
        <div className="gtb-choice" role="dialog" aria-label={choose.name}>
          <p className="gtb-sub">{choose.name}</p>
          <div className="gtb-btnrow">
            <button
              type="button"
              className="gtb-btn"
              onClick={() => {
                const g = choose
                setChoose(null)
                onRate?.([g.b])
              }}
            >
              去評分
            </button>
            <button type="button" className="gtb-btn main" onClick={() => openToolsOf(choose)}>
              使用工具
            </button>
            <button type="button" className="gtb-link" onClick={() => setChoose(null)}>
              取消
            </button>
          </div>
        </div>
      )}

      {isAdmin && inviting && (
        <InviteMembersSheet
          gatheringId={gatheringId}
          game={{ b: inviting.b, name: inviting.name }}
          members={members.flatMap((m) => (m.userId && m.userId !== myId ? [{ userId: m.userId, name: m.name }] : []))}
          onClose={() => setInviting(null)}
          onDone={() => {
            const g = inviting
            setInviting(null)
            openSetupFor(g)
          }}
        />
      )}

      {/* 舊的「桌子」清單不再顯示（改成點封面進遊戲房間）；程式先保留，之後新流程完成再清掉 */}
      {(false as boolean) && (
        <>
      {(isAdmin || listed.length > 0 || (isAdmin && local.draft)) && (
        <div className="gtb-head gtb-head-sub">
          <p className="gtb-sub">桌子</p>
          {isAdmin && (
            <button type="button" className="gtb-link gtb-right" onClick={openSetup}>
              ＋ 開其他遊戲的桌
            </button>
          )}
        </div>
      )}
      {isAdmin && !api.loaded ? (
        <p className="gtb-muted">讀取中…</p>
      ) : listed.length === 0 && !(isAdmin && local.draft) ? null : (
        <ul className="gtb-tablelist">
          {isAdmin && local.draft && (
            <li>
              <button type="button" className="gtb-tbtn" onClick={() => setView({ kind: 'setup' })}>
                <b>{local.draft.title.trim() || '未命名的一桌'}</b>
                <span>設定到一半（只在這支手機）・繼續</span>
              </button>
              <button
                type="button"
                className="gtb-link"
                onClick={() => press('draft', () => setLocal((cur) => ({ ...cur, draft: null })))}
              >
                {armed === 'draft' ? '再按一次放棄' : '放棄'}
              </button>
            </li>
          )}
          {listed.map((t) => (
            <li key={t.id}>
              <button type="button" className="gtb-tbtn" onClick={() => setView({ kind: 'table', id: t.id })}>
                <b>{t.title.trim() || '未命名的一桌'}</b>
                <span>
                  {t.players.length} 人・{t.phase === 'setup' ? '未完成' : t.closed ? '已結束' : '進行中'}
                </span>
              </button>
              {isAdmin && (
                <button type="button" className="gtb-link" onClick={() => press(`del-${t.id}`, () => void removeTable(t.id))}>
                  {armed === `del-${t.id}` ? '再按一次刪除' : '刪除'}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
        </>
      )}
    </div>
  )
}
