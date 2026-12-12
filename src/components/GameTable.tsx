import { useEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import RoomTimer from './RoomTimer'
import ScoreGrid from './ScoreGrid'
import ScoreViz from './ScoreViz'
import { HoldChips, HoldingsEditor, HoldingsTools, holdSummary } from './TableHoldings'
import DiceEditor, { DiceQuickBar, customDiceName, faceCountText } from './DiceEditor'
import DiceTray from './DiceTray'
import { DiceRollsScope, DiceTicker, useRollsCtx } from './DiceRollPanel'
import RowsTable, { ConfirmPop } from './RowsTable'
import EndTableDialog, { type EndTool } from './EndTableDialog'
import IconView from './IconView'
import CoverImage from './CoverImage'
import { supabase } from '../lib/supabase'
import { useSession } from '../lib/useSession'
import { askConfirm } from '../lib/askConfirm'
import {
  loadTemplates,
  newRowId,
  saveWithGame,
  splitByGame,
  useTemplateOnce,
  type SheetRow,
  type SheetTemplate,
} from '../lib/scoreSheet'
import {
  ALL_TOOLS,
  MAX_DICE_GROUPS,
  MAX_PLAYERS,
  TOOL_INFO,
  diceSummaryText,
  draftFromPreset,
  emptyDice,
  hasConfig,
  loadStore,
  newDiceGroup,
  presetOf,
  resValue,
  currentTurnPlayer,
  roundOn,
  seatNeeded,
  seatNo,
  seatOrderUserIds,
  rollDie,
  rollGroup,
  saveStore,
  summarize,
  toolActive,
  uid,
  unsetTools,
  MAX_DICE,
  MAX_FACES,
  type DiceBox,
  type DiceFace,
  type DiceGroup,
  type Draft,
  type GameTableData,
  type LocalStore,
  type TablePlayer,
  type TableTool,
  tableViewOrder,
  tableStartProgress,
} from '../lib/gameTable'
import { useRoomTables, type RoomTablesApi } from '../lib/gameTableSync'
import { type RollPart } from '../lib/diceRollSync'
import { fetchRemoteDraft, fetchSetupLocks, useSetupDraftSync, useSetupLocks, type SetupLock } from '../lib/setupDraftSync'
import SetupHelp, { LockBanner } from './SetupHelp'
import { FullShell, GameFullNav } from './GameFullScreen'
import { FinalBoard, ROUND_SETUP_EVENT, RoundButtons, RoundHost, TimerEndButton } from './GameFinal'
import { SEAT_EVENT, SeatButton, SeatHost } from './GameSeats'
import GameStartFlow from './GameStartFlow'
import InviteMembersSheet from './InviteMembersSheet'
import { availableRoles, playerLabel, rolesOf } from '../data/component/tableRoles'
import { holdSpecOf } from '../data/component/holdables'
import { actionsOf } from '../data/component/gameActions'
import ActionsView from './ActionsView'
import { officialKinds, officialRows, roleAvailable, roleStartValues, type OfficialKind, type StartStepKind } from '../data/component/officialTools'
import '../styles/game-table.css'
import '../styles/table-role.css'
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

// 結束這桌視窗可勾選存成歷史設定的工具：只列這桌有開、有內容的資源／計分／骰子；沒綁遊戲就不能存
function endTools(t: GameTableData, dice: DiceGroup[]): EndTool[] {
  if (!t.bggName) return []
  const out: EndTool[] = []
  if (toolActive(t, 'resource') && t.resRows.length > 0) out.push({ tool: 'resource', icon: TOOL_INFO.resource.icon, label: TOOL_INFO.resource.label })
  if (toolActive(t, 'score') && t.scoreRows.length > 0) out.push({ tool: 'score', icon: TOOL_INFO.score.icon, label: TOOL_INFO.score.label })
  if (toolActive(t, 'dice') && dice.length > 0) out.push({ tool: 'dice', icon: TOOL_INFO.dice.icon, label: TOOL_INFO.dice.label })
  return out
}

// 歷史設定的標題自動帶內容摘要（例：月球殖民・資源 4 種），清單上同款好幾份才分得出差別
function summaryTitle(base: string, tool: HistTool, res: number, score: number, dice: number): string {
  const tail = tool === 'resource' ? `・資源 ${res} 種` : tool === 'score' ? `・計分 ${score} 項` : `・骰子 ${dice} 組`
  return base.slice(0, Math.max(1, 40 - tail.length)) + tail
}

// 這款遊戲任何一份歷史設定（自己的、別人分享的、官方）和這桌內容一樣就不用再存
function sameAsSaved(
  list: SheetTemplate[],
  bgg: string,
  tool: HistTool,
  resRows: SheetRow[],
  scoreRows: SheetRow[],
  dice: DiceGroup[],
): boolean {
  const now = tool === 'dice' ? diceSig(dice) : rowsSig(tool === 'resource' ? resRows : scoreRows)
  return list
    .filter((x) => x.bggName === bgg)
    .some(
      (x) =>
        (tool === 'dice'
          ? diceSig((x.diceRows ?? []).map((r) => ({ name: r.name, count: r.count, faces: r.faces })))
          : rowsSig(x.rows)) === now,
    )
}

// 歷史設定：把這款遊戲的某個工具存成歷史範本（同人同款同工具再存＝取代舊的，資料庫處理）
async function saveGameTool(o: {
  bgg: string
  title: string
  tool: HistTool
  resRows: SheetRow[]
  scoreRows: SheetRow[]
  dice: DiceGroup[]
  share: boolean
}): Promise<string> {
  const all = (await loadTemplates(o.tool)) ?? []
  const tpl: SheetTemplate = {
    id: null,
    title: summaryTitle(o.title.trim() || o.bgg, o.tool, o.resRows.length, o.scoreRows.length, o.dice.length),
    bggName: null,
    isOfficial: false,
    isShared: o.share,
    mine: true,
    rows: o.tool === 'resource' ? o.resRows : o.tool === 'score' ? o.scoreRows : [],
    tool: o.tool,
    ...(o.tool === 'dice'
      ? {
          diceRows: o.dice.map((g) => ({
            name: g.name.slice(0, 12),
            icon: g.icon || '🎲',
            count: g.count,
            faces: g.faces,
          })),
        }
      : {}),
  }
  const res = await saveWithGame({ tpl, gameBgg: o.bgg, gameName: o.title, all, askBind: false, askShare: false })
  // 左右比較時選了「保留以前的」不算失敗
  return res.tpl || res.skipped ? '' : res.message || '儲存失敗，請稍後再試。'
}

// 比對用的簽名：忽略資料列 id 與骰子結果，只看內容
function rowsSig(rows: SheetRow[]): string {
  return JSON.stringify(
    rows.map((r) => [r.name.trim(), r.icon, r.sign, r.mult, r.init, r.from?.trim() ?? '', r.per ?? 0]),
  )
}
function diceSig(groups: Array<{ name: string; count: number; faces: DiceFace[] }>): string {
  return JSON.stringify(groups.map((g) => [g.name.trim(), g.count, g.faces.map((f) => [f.label, f.qty])]))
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

// 資源改名時，「取自資源」的計分項目跟著改名，連動才不會斷
function followRename(before: SheetRow[], after: SheetRow[], score: SheetRow[]): SheetRow[] {
  const renamed = new Map<string, string>()
  for (const r of after) {
    const old = before.find((x) => x.id === r.id)?.name.trim()
    if (old && r.name.trim() && old !== r.name.trim()) renamed.set(old, r.name.trim())
  }
  if (renamed.size === 0 || !score.some((r) => r.from && renamed.has(r.from.trim()))) return score
  return score.map((r) => (r.from && renamed.has(r.from.trim()) ? { ...r, from: renamed.get(r.from.trim()) } : r))
}

/* ───────────── 開桌設定（第 1 步：遊戲、工具、玩家；第 2、3 步：資源、計分表） ───────────── */
// 設定只存在這支手機（草稿），按「開始這桌」才一次寫進資料庫，別人才看得到。

type Step = 'official' | 'tools' | 'resource' | 'score' | 'dice' | 'confirm'

// 能存進歷史設定的工具（計時器、回合計數器沒有設定內容）
type HistTool = 'resource' | 'score' | 'dice'

const STEP_LABEL: Record<Step, string> = {
  official: '官方工具',
  tools: '玩家與工具',
  resource: '資源種類',
  score: '計分項目',
  dice: '骰子',
  confirm: '確認',
}

function Setup({
  draft,
  update,
  members,
  leftNames,
  busy,
  message,
  onBack,
  onStart,
  onLater,
  locks,
  onUnlock,
}: {
  draft: Draft
  update: (fn: (d: Draft) => Draft) => void
  members: Member[]
  leftNames: string[]
  busy: boolean
  message: string
  onBack: () => void
  onStart: () => void
  // 確認頁的「稍後開桌」：草稿留著，回到遊戲封面
  onLater: () => void
  // 成員協助設定中的鎖：被別人鎖住的資源／計分唯讀，管理者可強制解除
  locks: SetupLock[]
  onUnlock: (tool: 'resource' | 'score' | 'dice') => void
}) {
  const lockOf = (tool: 'resource' | 'score' | 'dice') => locks.find((l) => l.tool === tool && !l.mine)
  // 這款有登記的官方工具（現在只接資源與計分；骰子等有骰子檔再開）
  const offKinds = useMemo(
    () => officialKinds(draft.bggName).filter((k): k is 'resource' | 'score' => k === 'resource' || k === 'score'),
    [draft.bggName],
  )
  const steps: Step[] = useMemo(() => {
    // 這款有官方工具才多一頁「官方工具」，放在最前面
    const s: Step[] = offKinds.length > 0 ? ['official', 'tools'] : ['tools']
    // 來自預設工具、且已經有內容的項目，跳過設定步驟（按「修改」才會顯示）
    const skipRes = draft.official?.includes('resource') === true || (draft.preset === true && draft.resRows.length > 0)
    const skipScore = draft.official?.includes('score') === true || (draft.preset === true && draft.scoreRows.length > 0)
    const skipDice = draft.preset === true && (draft.dice?.length ?? 0) > 0
    if (draft.tools.includes('resource') && !skipRes) s.push('resource')
    if (draft.tools.includes('score') && !skipScore) s.push('score')
    if (draft.tools.includes('dice') && !skipDice) s.push('dice')
    s.push('confirm')
    return s
  }, [offKinds, draft.official, draft.tools, draft.preset, draft.resRows.length, draft.scoreRows.length, draft.dice?.length])
  const [index, setIndex] = useState(0)
  const [msg, setMsg] = useState('')
  const [diceEdit, setDiceEdit] = useState<DiceGroup | null>(null)
  const [showDiceHist, setShowDiceHist] = useState(false)
  const [diceTpls, setDiceTpls] = useState<SheetTemplate[] | null>(null)
  const [diceMsg, setDiceMsg] = useState('')
  // 確認頁按「稍後開桌」「立刻開桌」前，問要不要把這次的工具設定存進這款遊戲的歷史設定
  const [savePop, setSavePop] = useState<{ pick: HistTool[]; options: HistTool[]; go: () => void } | null>(null)
  const [saveBusy, setSaveBusy] = useState(false)
  const [saveMsg, setSaveMsg] = useState('')
  const step = steps[Math.min(index, steps.length - 1)]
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

  // 套用官方工具：把官方的列複製進草稿，並確保這個工具被勾選（官方的列不會改到資料檔）
  function applyOfficial(d: Draft, kind: 'resource' | 'score'): Draft {
    const rows = officialRows(d.bggName, kind)
    const official: OfficialKind[] = [...(d.official ?? []).filter((x) => x !== kind), kind]
    const tools = d.tools.includes(kind) ? d.tools : [...d.tools, kind]
    return kind === 'resource' ? { ...d, official, tools, resRows: rows } : { ...d, official, tools, scoreRows: rows }
  }
  // 取消套用：清掉那一種的列、也取消勾選（要自己設定的話，到下一頁重新勾）
  function removeOfficial(d: Draft, kind: 'resource' | 'score'): Draft {
    const official: OfficialKind[] = (d.official ?? []).filter((x) => x !== kind)
    const tools = d.tools.filter((x) => x !== kind)
    return kind === 'resource' ? { ...d, official, tools, resRows: [] } : { ...d, official, tools, scoreRows: [] }
  }
  function toggleOfficial(kind: 'resource' | 'score') {
    update((d) => (d.official?.includes(kind) ? removeOfficial(d, kind) : applyOfficial(d, kind)))
  }
  // 第一次打開這款的設定：官方工具預設全部套用；已經有內容的那一種（例如新增聚會時設好的）不動，要的話自己勾
  const officialInit = useRef<string | null>(null)
  useEffect(() => {
    if (offKinds.length === 0 || officialInit.current === draft.bggName) return
    officialInit.current = draft.bggName
    if (draft.official !== undefined) return
    update((d) => {
      let x: Draft = { ...d, official: [] }
      for (const k of offKinds) {
        const empty = k === 'resource' ? x.resRows.length === 0 : x.scoreRows.length === 0
        if (empty) x = applyOfficial(x, k)
      }
      return x
    })
  }, [offKinds, draft.bggName])

  function toggleTool(tool: TableTool) {
    // 官方套用的工具不能在這裡取消，要回上一步的「官方工具」頁
    if (draft.official?.includes(tool as OfficialKind)) return
    update((d) => ({
      ...d,
      tools: d.tools.includes(tool) ? d.tools.filter((x) => x !== tool) : [...d.tools, tool],
    }))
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
    if (step === 'tools') {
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

  // 有對應遊戲、而且勾了工具又有內容（資源列、計分列、骰子）才問；預設勾「這局有加入」的工具
  function savableTools(): HistTool[] {
    if (!draft.bggName) return []
    const out: HistTool[] = []
    if (draft.tools.includes('resource') && draft.resRows.length > 0 && !draft.official?.includes('resource')) out.push('resource')
    if (draft.tools.includes('score') && draft.scoreRows.length > 0 && !draft.official?.includes('score')) out.push('score')
    if (draft.tools.includes('dice') && (draft.dice?.length ?? 0) > 0) out.push('dice')
    return out
  }

  // 這款已經有一模一樣的歷史設定（自己的或別人分享的）就不問；讀不到歷史設定時照問
  async function askSave(go: () => void) {
    const bgg = draft.bggName
    const options: HistTool[] = []
    for (const tool of savableTools()) {
      const list = bgg ? await loadTemplates(tool) : null
      if (bgg && list !== null && sameAsSaved(list, bgg, tool, draft.resRows, draft.scoreRows, draft.dice ?? [])) continue
      options.push(tool)
    }
    if (options.length === 0) {
      go()
      return
    }
    setSaveMsg('')
    setSavePop({ pick: options, options, go })
  }

  async function saveHistory(pick: HistTool[]): Promise<string> {
    const bgg = draft.bggName
    if (!bgg) return ''
    for (const tool of pick) {
      const err = await saveGameTool({
        bgg,
        title: draft.title,
        tool,
        resRows: draft.resRows,
        scoreRows: draft.scoreRows,
        dice: draft.dice ?? [],
        share: true,
      })
      if (err) return err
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
    void askSave(onStart)
  }

  const last = index >= steps.length - 1

  return (
    <div className="gtb-body">
      {step !== 'tools' && step !== 'confirm' && <p className="gtb-steps">{STEP_LABEL[step]}</p>}

      {step === 'official' && (
        <>
          <p className="gtb-sub">{draft.title} 有官方工具</p>
          <p className="gtb-muted">照規則書整理好的，勾選的會直接套用，之後在遊戲桌裡也能再改。</p>
          <div className="gtb-tools">
            {offKinds.map((kind) => {
              const on = draft.official?.includes(kind) === true
              return (
                <label key={kind} className={on ? 'on' : ''}>
                  <input type="checkbox" checked={on} onChange={() => toggleOfficial(kind)} />
                  <span>
                    {TOOL_INFO[kind].icon} {TOOL_INFO[kind].label}
                    <small>{officialRows(draft.bggName, kind).length} 項，照規則書整理</small>
                  </span>
                </label>
              )
            })}
          </div>
        </>
      )}

      {step === 'tools' && (
        <>
          {draft.bggName ? (
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
              <p className="gtb-sub" style={{ flex: 1, margin: 0 }}>遊戲：{draft.title}</p>
            </div>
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

        </>
      )}

      {step === 'tools' && (
        <>
          <p className="gtb-sub">要用的工具（中途也能再加）</p>
          <div className="gtb-tools">
            {ALL_TOOLS.map((tool) => (
              <label key={tool} className={draft.tools.includes(tool) ? 'on' : ''}>
                <input
                  type="checkbox"
                  checked={draft.tools.includes(tool)}
                  disabled={draft.official?.includes(tool as OfficialKind) === true}
                  onChange={() => toggleTool(tool)}
                />
                <span>
                  {TOOL_INFO[tool].icon} {TOOL_INFO[tool].label}
                  {draft.official?.includes(tool as OfficialKind) === true && (
                    <em style={{ marginLeft: 6, padding: '0 6px', border: '1px solid currentColor', borderRadius: 8, fontSize: 12, fontStyle: 'normal' }}>
                      套用官方
                    </em>
                  )}
                  <small>{TOOL_INFO[tool].hint}</small>
                </span>
              </label>
            ))}
          </div>
          {(draft.official?.length ?? 0) > 0 && (
            <p className="gtb-muted">標「套用官方」的工具要取消，請按「上一步」回官方工具頁。</p>
          )}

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

        </>
      )}

      {step === 'resource' && (
        <>
          <NoteBang text="設定這桌有哪些資源與起始數量；點圖示、名稱或數字可以直接改。" />
          {lockOf('resource') && <LockBanner name={lockOf('resource')?.name ?? ''} onUnlock={() => onUnlock('resource')} />}
          <fieldset className="sh-fieldset" disabled={Boolean(lockOf('resource'))}>
            <RowsTable
              kind="resource"
              rows={draft.resRows}
              onChange={(rows) => update((d) => ({ ...d, resRows: rows, scoreRows: followRename(d.resRows, rows, d.scoreRows) }))}
              resNames={[]}
              gameBgg={draft.bggName}
              gameName={draft.title}
              cols={draft.players.length}
            />
          </fieldset>
        </>
      )}

      {step === 'score' && (
        <>
          <NoteBang text="設定終局計分項目。有設定資源時，項目可以「取自資源」自動換算。" />
          {lockOf('score') && <LockBanner name={lockOf('score')?.name ?? ''} onUnlock={() => onUnlock('score')} />}
          <fieldset className="sh-fieldset" disabled={Boolean(lockOf('score'))}>
            <RowsTable
              kind="score"
              rows={draft.scoreRows}
              onChange={(rows) => update((d) => ({ ...d, scoreRows: rows }))}
              resNames={draft.resRows.map((r) => r.name.trim()).filter(Boolean)}
              gameBgg={draft.bggName}
              gameName={draft.title}
              cols={draft.players.length}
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
                autoName={(draft.dice ?? []).some((x) => x.id === diceEdit.id) ? undefined : customDiceName(draft.dice ?? [])}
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
                  <DiceQuickBar
                    groups={draft.dice ?? []}
                    max={MAX_DICE_GROUPS}
                    onAdd={(g) => update((d) => ({ ...d, dice: [...(d.dice ?? []), g].slice(0, MAX_DICE_GROUPS) }))}
                    onCustom={() => setDiceEdit(newDiceGroup())}
                  />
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
                  {unset ? (
                    <span className="gtb-error">未設定</span>
                  ) : (
                    <span className="gtb-muted">
                      {detail}
                      {draft.official?.includes(tool as OfficialKind) === true ? '・套用官方' : ''}
                    </span>
                  )}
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
      {savePop &&
        createPortal(
          <div className="rtc-backdrop" onClick={() => !saveBusy && setSavePop(null)}>
            <div className="rtc-box" role="alertdialog" aria-label="存進歷史設定" onClick={(e) => e.stopPropagation()}>
              <p className="rtc-title">存進「{draft.title}」的歷史設定？</p>
              <div className="rtc-text">
                <div className="rtc-checks">
                  <p>勾選的工具會存進這款遊戲的歷史設定，並分享給其他 VIP（只分享表單，不含任何人填的數字）；你自己存過的同款同工具，再存會取代舊的。</p>
                  {savePop.options.map((tool) => (
                    <label key={tool}>
                      <input
                        type="checkbox"
                        checked={savePop.pick.includes(tool)}
                        disabled={saveBusy}
                        onChange={() =>
                          setSavePop({
                            ...savePop,
                            pick: savePop.pick.includes(tool)
                              ? savePop.pick.filter((x) => x !== tool)
                              : savePop.options.filter((x) => savePop.pick.includes(x) || x === tool),
                          })
                        }
                      />
                      {TOOL_INFO[tool].icon} {TOOL_INFO[tool].label}
                    </label>
                  ))}
                  {saveMsg && <p style={{ color: '#c0392b' }}>{saveMsg}</p>}
                </div>
              </div>
              <div className="rtc-btns">
                <button type="button" className="rtc-btn" disabled={saveBusy} onClick={() => setSavePop(null)}>
                  取消
                </button>
                <button
                  type="button"
                  className="rtc-btn"
                  disabled={saveBusy}
                  onClick={() => {
                    const go = savePop.go
                    setSavePop(null)
                    go()
                  }}
                >
                  不存
                </button>
                <button
                  type="button"
                  className="rtc-btn rtc-ok"
                  disabled={saveBusy || savePop.pick.length === 0}
                  onClick={() => {
                    const { pick, go } = savePop
                    setSaveBusy(true)
                    void saveHistory(pick).then((err) => {
                      setSaveBusy(false)
                      if (err) {
                        setSaveMsg(err)
                        return
                      }
                      setSavePop(null)
                      go()
                    })
                  }}
                >
                  {saveBusy ? '儲存中…' : '存起來'}
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
      <div className="gtb-btnrow">
        <button type="button" className="gtb-btn" disabled={busy} onClick={index === 0 ? onBack : () => setIndex(index - 1)}>
          上一步
        </button>
        {last && (
          <button type="button" className="gtb-btn" disabled={busy} onClick={() => void askSave(onLater)}>
            稍後開桌
          </button>
        )}
        <button type="button" className="gtb-btn main" disabled={busy} onClick={next}>
          {busy ? '建立中…' : last ? '立刻開桌' : '下一步'}
        </button>
      </div>
    </div>
  )
}

/* ───────────── 進行畫面 ───────────── */

// 玩家名：平常只顯示名字（後面括號是帳號原本的暱稱），旁邊一顆鉛筆；按鉛筆才出現輸入框
// 成員改自己、管理者改任何人；改成功後回到只顯示名字
// 玩家名旁邊的鉛筆鈕與就地改名：點鉛筆，名字那一格就變成輸入框＋確定／取消，不會多出第二排名字
function PencilBtn({ onClick }: { onClick: (e: ReactMouseEvent) => void }) {
  return (
    <button type="button" className="ui-iconbtn" style={{ width: 28, height: 28 }} aria-label="修改玩家名" onClick={onClick}>
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4 20h4L19 9l-4-4L4 16v4z" />
        <path d="M13.5 6.5l4 4" />
      </svg>
    </button>
  )
}

function InlineNameEdit({ name, onSave, onCancel }: { name: string; onSave: (value: string) => Promise<boolean>; onCancel: () => void }) {
  const [val, setVal] = useState(name)
  const save = () => {
    void onSave(val).then((ok) => {
      if (ok) onCancel()
    })
  }
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }} onClick={(e) => e.stopPropagation()}>
      <input
        className="gtb-in"
        style={{ width: 96, minWidth: 0 }}
        value={val}
        maxLength={12}
        autoFocus
        aria-label="玩家名"
        onChange={(e) => setVal(e.target.value)}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return
          if (e.key === 'Enter') {
            e.preventDefault()
            save()
          } else if (e.key === 'Escape') onCancel()
        }}
      />
      <button type="button" className="ui-iconbtn" style={{ width: 28, height: 28 }} aria-label="確定" onClick={save}>
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M5 12.5l4.5 4.5L19 7.5" />
        </svg>
      </button>
      <button type="button" className="ui-iconbtn" style={{ width: 28, height: 28 }} aria-label="取消" onClick={onCancel}>
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      </button>
    </span>
  )
}

type Tab = 'players' | 'res' | 'cards' | 'dice' | 'score'

function Play({
  table,
  api,
  gatheringId,
  isAdmin,
  myId,
  box,
  onBox,
  members,
  intent,
  manageOpen,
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
  // 標題旁「＋」新加入的工具：加入後接著做該工具的設定
  intent: { tool: TableTool; n: number } | null
  // 標題列「…」開著＝顯示工具與設定（取代遊戲畫面），再按一次回到遊戲畫面
  manageOpen: boolean
}) {
  const { armed, press } = useArm()
  const [tab, setTab] = useState<Tab>('players')
  const [openPlayer, setOpenPlayer] = useState<string | null>(
    () => (myId === null ? null : table.players.find((x) => x.userId === myId)?.id ?? null),
  )
  // 工具標題列的「＋」：通知那張表格多開一列
  const [addRow, setAddRow] = useState<{ kind: 'resource' | 'score'; n: number } | null>(null)
  const [askOff, setAskOff] = useState<TableTool | null>(null)
  const [diceEdit, setDiceEdit] = useState<DiceGroup | null>(null)
  const [guest, setGuest] = useState('')
  const [manageMsg, setManageMsg] = useState('')
  // 規則 150 存檔點 (5)：房間「…」編輯畫面的「工具」分頁，把這桌目前的資源／計分／骰子設成這款的專屬工具
  const [dedMsg, setDedMsg] = useState('')
  const [dedBusy, setDedBusy] = useState<string | null>(null)
  async function makeDedicated(tool: HistTool): Promise<void> {
    if (!table.bggName || dedBusy) return
    setDedBusy(tool)
    setDedMsg('')
    const err = await saveGameTool({
      bgg: table.bggName,
      title: table.title,
      tool,
      resRows: table.resRows,
      scoreRows: table.scoreRows,
      dice: box.groups,
      share: true,
    })
    setDedBusy(null)
    setDedMsg(err || `已把目前的「${TOOL_INFO[tool].label}」存成這款遊戲的專屬工具。`)
  }
  // 沒有玩家分頁時，點上方小卡展開名字與鉛筆（成員自己的、管理者任何人的）
  const [renameId, setRenameId] = useState<string | null>(null)
  const [renameMsg, setRenameMsg] = useState('')
  // 「…」設定畫面目前選的分頁：某個工具，或 'players'（玩家與帳號綁定）
  const [mTab, setMTab] = useState('')
  const dr = useRollsCtx()

  // 規則 208 開桌步驟：流程沒走完（擴充 → 順位 → 起始能力）前不顯示基礎資源；略過的步驟只記在這支手機
  const [skippedSteps, setSkippedSteps] = useState<ReadonlySet<StartStepKind>>(() => new Set())
  const startProg = tableStartProgress(table, skippedSteps)
  const flowOn = !startProg.resourcesReady
  const resOn = toolActive(table, 'resource') && !flowOn
  const scoreOn = toolActive(table, 'score')
  const diceOn = toolActive(table, 'dice')
  const timerOn = toolActive(table, 'timer')
  // 持有卡牌：只有 data/component/holdables.ts 登記過的遊戲才有；併在「玩家」分頁（小卡摘要、展開後的「我的卡片」）
  const holdSpec = holdSpecOf(table.bggName)
  // 角色／家族：只有登記過的遊戲才有；進桌第一步請自己選，管理者可以在玩家分頁幫任何人選
  const roleSet = rolesOf(table.bggName)
  const mySeat = myId === null ? null : table.players.find((x) => x.userId === myId && !x.left) ?? null
  const [roleSkip, setRoleSkip] = useState(false)
  // 骰子說明的「!」放在「骰子」分頁按鈕裡，點了在骰子畫面上方展開說明
  const [diceHelp, setDiceHelp] = useState(false)
  // 資源分頁：管理者按「編輯他的資源」解鎖的那位玩家
  const [unlockRes, setUnlockRes] = useState<string | null>(null)
  // 選角色（種族）：存好之後，如果這款登記了各角色的起始資源，就把那位玩家還沒改過的資源列換成該角色的起始值
  const chooseRole = async (pid: string, key: string | null): Promise<void> => {
    const prev = table.players.find((x) => x.id === pid)?.roleKey ?? null
    const ok = await api.setRole(pid, key)
    if (!ok || !key || !table.official.includes('resource')) return
    const next = roleStartValues(table.bggName, key)
    if (!next) return
    const old = prev ? roleStartValues(table.bggName, prev) : null
    for (const row of table.resRows) {
      const to = next[row.id]
      if (to === undefined) continue
      const cur = resValue(table, pid, row)
      if (cur !== to && (cur === row.init || cur === old?.[row.id])) api.setValue(pid, 'res', row.id, to)
    }
  }
  const takenRoles = new Set(table.players.map((x) => x.roleKey).filter((x): x is string => !!x))
  const tabs: Tab[] = []
  // 〔使用者決定 2026-12-10〕「玩家」分頁一律有（統整資訊：改名、順位、角色）；資源、卡表各自一個分頁，用來調整
  tabs.push('players')
  if (resOn) tabs.push('res')
  if (holdSpec) tabs.push('cards')
  if (diceOn) tabs.push('dice')
  if (scoreOn) tabs.push('score')
  const shownTab: Tab = tabs.includes(tab) ? tab : tabs[0]
  const TAB_LABEL: Record<Tab, string> = { players: '玩家', res: '資源', cards: '卡片', dice: '骰子', score: '計分' }

  // 誰能改：桌子沒結束，而且是管理者，或這一格綁定的就是我
  function canEdit(p: TablePlayer): boolean {
    return !table.closed && (isAdmin || (myId !== null && p.userId === myId))
  }
  const hasMine = myId !== null && table.players.some((p) => p.userId === myId)

  function afterAdd(tool: TableTool) {
    if (tool === 'resource' || tool === 'score') setAddRow({ kind: tool, n: Date.now() })
    if (tool === 'dice') {
      // 骰子設定在「…」設定畫面的骰子分頁做，不在玩的畫面
      setMTab('dice')
      setDiceEdit(newDiceGroup())
    }
    if (tool === 'round') window.dispatchEvent(new CustomEvent(ROUND_SETUP_EVENT, { detail: { tableId: table.id } }))
  }

  useEffect(() => {
    if (intent) afterAdd(intent.tool)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [intent?.n])

  function saveRows(kind: 'resource' | 'score', rows: SheetRow[]) {
    if (kind === 'score') {
      void api.saveSetup(table, { scoreRows: rows })
      return
    }
    void api.saveSetup(table, { resRows: rows, scoreRows: followRename(table.resRows, rows, table.scoreRows) })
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

  function rollPicked(defer: (fn: () => void) => void) {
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
    // 〔規則 182〕延後寫入：金光播完、掀盅那一刻才送出，同桌的人只差網路延遲
    if (!table.closed && (isAdmin || hasMine)) {
      const who = mySeat ? playerLabel(table.bggName, mySeat) : '管理者'
      defer(() => void dr.roll(sync, who))
    }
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


  // 玩家管理（管理者）
  // 「你」固定排第一，接著是你的下一順位、再下一順位（玩家小卡、玩家列表、計分表欄位）
  const ordered = tableViewOrder(table, myId)

  const myPlayerId = myId === null ? null : table.players.find((x) => x.userId === myId)?.id ?? null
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

  // 改自己這一格的名字（成員用；管理者改別人的仍走上面的 rename）
  async function renameSelf(p: TablePlayer, value: string): Promise<boolean> {
    const n = value.trim().slice(0, 12)
    if (!n || n === p.name) return true
    if (table.players.some((x) => x.id !== p.id && x.name.trim() === n)) {
      setRenameMsg('這桌已經有同名的玩家。')
      return false
    }
    setRenameMsg('')
    return api.renameSelf(p.id, n)
  }

  // 存玩家名：自己的走 renameSelf，管理者改別人的走 updatePlayer；回傳 true 才收起輸入框
  async function saveName(p: TablePlayer, value: string): Promise<boolean> {
    if (myId !== null && p.userId === myId) return renameSelf(p, value)
    if (!isAdmin) return false
    const n = value.trim().slice(0, 12)
    if (!n || n === p.name) return true
    if (table.players.some((x) => x.id !== p.id && x.name.trim() === n)) {
      setRenameMsg('這桌已經有同名的玩家。')
      return false
    }
    setRenameMsg('')
    await api.updatePlayer(p, { name: n })
    return true
  }

  // 玩家原本的暱稱（帳號顯示名）；房內名字跟它一樣、或訪客沒有帳號時不顯示
  function nickOf(p: TablePlayer): string | null {
    if (!p.userId) return null
    const nm = members.find((m) => m.userId === p.userId)?.name
    return nm && nm !== p.name ? nm : null
  }

  // 「…」設定畫面的分頁：每個已加入的工具一頁，最後一頁是玩家與帳號綁定
    // 規則 147 ⑥：編輯分頁順序和房間一致（玩家、資源、骰子、計分），其他工具接在後面；「工具」維持第一個（規則 204）
  const ROOM_ORDER: string[] = ['resource', 'dice', 'score']
  const toolTabs = ALL_TOOLS.filter((tool) => table.tools.includes(tool))
  const orderedTools = [...ROOM_ORDER.filter((t) => toolTabs.includes(t as TableTool)), ...toolTabs.filter((t) => !ROOM_ORDER.includes(t))]
  const mTabs: string[] = ['tools', 'players', ...orderedTools]
  const shownM = mTabs.includes(mTab) ? mTab : mTabs[0]

  const settings = isAdmin && manageOpen

  return (
    <div className="gtb-body">
      {!settings && (
        <>
      {timerOn && (
        <RoomTimer
          gatheringId={gatheringId}
          isAdmin={isAdmin}
          onTurnEnd={roundOn(table) ? () => void api.endTurn(table.id) : undefined}
          seatOrder={seatOrderUserIds(table)}
        />
      )}

      {flowOn && (
        <GameStartFlow
          table={table}
          api={api}
          isAdmin={isAdmin}
          myId={myId}
          progress={startProg}
          onSkip={(k) => setSkippedSteps((c) => new Set(c).add(k))}
        />
      )}

      {roleSet &&
        (flowOn
          ? startProg.current?.kind === 'role'
          : roleAvailable(table.bggName, table.expansions ?? [], table.players.some((x) => !!x.roleKey))) &&
        !table.closed &&
        mySeat &&
        !mySeat.roleKey &&
        !roleSkip && (
        <div className="gtb-rolepick" role="dialog" aria-label={`選擇${roleSet.title}`} onClick={() => setRoleSkip(true)}>
          <div className="gtb-rolepick-card" onClick={(e) => e.stopPropagation()}>
            <h4>選擇你的{roleSet.title}</h4>
            <p>已被選走的會變灰；選好之後，你的名字會顯示成「{roleSet.title}（暱稱）」。</p>
            <ul className="gtb-rolepick-list">
              {availableRoles(table.bggName, table.expansions).map((r) => (
                <li key={r.key}>
                  <button type="button" disabled={takenRoles.has(r.key)} onClick={() => void chooseRole(mySeat.id, r.key)}>
                    <b>{r.name}</b>
                    <small>{r.hint}</small>
                  </button>
                </li>
              ))}
            </ul>
            <button type="button" className="gtb-btn" onClick={() => setRoleSkip(true)}>
              先不選
            </button>
          </div>
        </div>
      )}

      {table.players.length > 0 && (
        <div className="gtb-strip">
          {ordered.map((p) => {
              const mine = myId !== null && p.userId === myId
              // 〔使用者決定 2026-12-08〕上方小卡的鉛筆只給一般使用者改自己；管理員的小卡不顯示，要改名請到「玩家」分頁
              const canRename = mine && !isAdmin && !table.closed
              const editing = canRename && renameId === `s:${p.id}`
              const openCard = () => {
                setTab('players')
                setOpenPlayer(p.id)
              }
              return (
                <div
                  key={p.id}
                  role="button"
                  tabIndex={0}
                  style={{ cursor: 'pointer' }}
                  className={`gtb-pcard${mine ? ' me' : ''}${p.left ? ' left' : ''}${roundOn(table) && currentTurnPlayer(table)?.id === p.id ? ' cur' : ''}`}
                  onClick={openCard}
                  onKeyDown={(e) => {
                    if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
                      e.preventDefault()
                      openCard()
                    }
                  }}
                >
                  <span className="gtb-pcname" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>
                    {editing ? (
                      <InlineNameEdit name={p.name} onSave={(v) => saveName(p, v)} onCancel={() => setRenameId(null)} />
                    ) : (
                      <>
                        <b>{playerLabel(table.bggName, p)}</b>
                        {nickOf(p) && <small className="gtb-nick">（{nickOf(p)}）</small>}
                        {seatNo(table, p.id) !== null && <span className="gs-seat">{seatNo(table, p.id)}</span>}
                        {mine && <span className="gtb-me">你</span>}
                        {p.left && <small>已離場</small>}
                        {canRename && (
                          <PencilBtn
                            onClick={(e) => {
                              e.stopPropagation()
                              setRenameMsg('')
                              setRenameId(`s:${p.id}`)
                            }}
                          />
                        )}
                      </>
                    )}
                  </span>
                  {holdSpec && <HoldChips spec={holdSpec} held={table.holdings[p.id]} />}
                  {resOn && (
                    <span className="gtb-pres" style={{ justifyContent: 'center', textAlign: 'center' }}>
                      {table.resRows.slice(0, 3).map((r) => (
                        <span key={r.id}>
                          <IconView icon={r.icon} />
                          {resValue(table, p.id, r)}
                        </span>
                      ))}
                    </span>
                  )}
                </div>
              )
            })}
        </div>
      )}

      {renameMsg && <p className="gtb-muted">{renameMsg}</p>}

      <div className="gtb-tabs">
        {tabs.map((k, ti) => (
          <button key={k} type="button" className={shownTab === k ? 'on' : ''} style={{ gridColumn: `span ${tabSpan(tabs.length, ti)}` }} onClick={() => setTab(k)}>
            {TAB_LABEL[k]}
            {k === 'dice' && (
              <span
                role="button"
                tabIndex={0}
                className="ui-help"
                style={{ marginLeft: 6, cursor: 'pointer' }}
                aria-label="骰子說明"
                aria-expanded={diceHelp}
                onClick={(e) => {
                  e.stopPropagation()
                  setTab('dice')
                  setDiceHelp((v) => !v)
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    e.stopPropagation()
                    setTab('dice')
                    setDiceHelp((v) => !v)
                  }
                }}
              >
                !
              </span>
            )}
          </button>
        ))}
      </div>

      {table.closed && <p className="gtb-muted">這桌已結束，只能看不能改。</p>}
      {!table.closed && !isAdmin && !hasMine && (
        <p className="gtb-muted">你還沒有被綁定到這桌的玩家格，目前只能看；需要編輯請找管理者幫你綁定。</p>
      )}

      {shownTab === 'players' && (
        <>
          {(roundOn(table) || timerOn) && !table.closed && (
            <div className="gtb-line">
              <SeatButton table={table} isAdmin={isAdmin} myId={myId} />
            </div>
          )}
          <ul className="gtb-players">
            {ordered.map((p) => {
              const open = openPlayer === p.id
              const mine = myId !== null && p.userId === myId
              return (
                <li key={p.id} className={`${p.left ? 'left' : ''}${open ? ' open' : ''}${mine ? ' mine' : ''}`}>
                  <div className="gtb-phead">
                    {(mine || isAdmin) && !table.closed && renameId === `t:${p.id}` ? (
                      <InlineNameEdit name={p.name} onSave={(v) => saveName(p, v)} onCancel={() => setRenameId(null)} />
                    ) : (
                      <>
                        <button type="button" className="gtb-pname" onClick={() => setOpenPlayer(open ? null : p.id)} aria-expanded={open}>
                          <b>{playerLabel(table.bggName, p)}</b>
                          {nickOf(p) && <small className="gtb-nick">（{nickOf(p)}）</small>}
                          {seatNo(table, p.id) !== null && <span className="gs-seat">{seatNo(table, p.id)}</span>}
                          {mine && <span className="gtb-me">你</span>}
                          {p.left && <small>已離場</small>}
                        </button>
                        {(mine || isAdmin) && !table.closed && (
                          <PencilBtn
                            onClick={() => {
                              setRenameMsg('')
                              setRenameId(`t:${p.id}`)
                            }}
                          />
                        )}
                      </>
                    )}
                  </div>
                  {roleSet && !table.closed && (mine || isAdmin) && (
                    <div className="gtb-role-line">
                      <select
                        className="gtb-in"
                        aria-label={roleSet.title}
                        value={p.roleKey ?? ''}
                        onChange={(e) => void chooseRole(p.id, e.target.value || null)}
                      >
                        <option value="">未選{roleSet.title}</option>
                        {availableRoles(table.bggName, table.expansions).map((r) => (
                          <option key={r.key} value={r.key} disabled={takenRoles.has(r.key) && p.roleKey !== r.key}>
                            {r.name}
                          </option>
                        ))}
                      </select>
                      {p.roleKey && <p className="gtb-muted">{roleSet.roles.find((r) => r.key === p.roleKey)?.hint}</p>}
                    </div>
                  )}
                  {resOn && (
                    <p className="gtb-sumline">
                      {table.resRows.map((r) => (
                        <span key={r.id}>
                          <IconView icon={r.icon} />
                          {resValue(table, p.id, r)}
                        </span>
                      ))}
                    </p>
                  )}
                  {holdSpec && holdSummary(holdSpec, table.holdings[p.id]) && (
                    <p className="gtb-sumline">
                      <HoldChips spec={holdSpec} held={table.holdings[p.id]} />
                    </p>
                  )}
                </li>
              )
            })}
          </ul>
        </>
      )}

      {shownTab === 'res' && (
        <ul className="gtb-players">
          {ordered.map((p) => {
            const mine = myId !== null && p.userId === myId
            // 管理者改別人的資源要先按「編輯他的資源」（規則 177 的連點確認改成明確按鈕）
            const editable = canEdit(p) && (mine || !isAdmin || unlockRes === p.id)
            return (
              <li key={p.id} className={`${p.left ? 'left' : ''}${mine ? ' mine' : ''}`}>
                <div className="gtb-phead">
                  <b>{playerLabel(table.bggName, p)}</b>
                  {mine && <span className="gtb-me">你</span>}
                  {p.left && <small>已離場</small>}
                  {canEdit(p) && isAdmin && !mine && (
                    <button type="button" className="gtb-link" onClick={() => setUnlockRes(unlockRes === p.id ? null : p.id)}>
                      {unlockRes === p.id ? '完成' : '編輯他的資源'}
                    </button>
                  )}
                </div>
                <ul className="gtb-resedit">
                  {table.resRows.map((r) => {
                    const v = resValue(table, p.id, r)
                    return (
                      <li key={r.id}>
                        <span className="gtb-rname">
                          <IconView icon={r.icon} /> {r.name}
                        </span>
                        {editable ? (
                          <>
                            <button type="button" className="gtb-sq" aria-label={`${r.name} 減 1`} onClick={() => api.setValue(p.id, 'res', r.id, v - 1)}>
                              －
                            </button>
                            <input className="gtb-in gtb-num" type="number" min={0} value={v} onChange={(e) => api.setValue(p.id, 'res', r.id, Number(e.target.value))} />
                            <button type="button" className="gtb-sq" aria-label={`${r.name} 加 1`} onClick={() => api.setValue(p.id, 'res', r.id, v + 1)}>
                              ＋
                            </button>
                          </>
                        ) : (
                          <span className="gtb-rovalue">{v}</span>
                        )}
                      </li>
                    )
                  })}
                </ul>
              </li>
            )
          })}
        </ul>
      )}

      {shownTab === 'cards' && holdSpec && (
        <>
          <ul className="gtb-players">
            {ordered.map((p) => {
              const mine = myId !== null && p.userId === myId
              return (
                <li key={p.id} className={`${p.left ? 'left' : ''}${mine ? ' mine' : ''}`}>
                  <div className="gtb-phead">
                    <b>{playerLabel(table.bggName, p)}</b>
                    {mine && <span className="gtb-me">你</span>}
                    {p.left && <small>已離場</small>}
                  </div>
                  <HoldingsEditor
                    spec={holdSpec}
                    table={table}
                    playerId={p.id}
                    title={mine ? '我的卡片' : '持有的卡片'}
                    editable={canEdit(p)}
                    onCount={(pid, itemId, count) => api.setValue(pid, 'hold', itemId, count)}
                  />
                </li>
              )
            })}
          </ul>
          <HoldingsTools
            spec={holdSpec}
            table={table}
            isAdmin={isAdmin}
            nameOf={(p) => playerLabel(table.bggName, p)}
            onSets={(sets) => void api.saveSetup(table, { holdSets: sets })}
          />
        </>
      )}

      {shownTab === 'dice' && (
        <>
          <DiceTray
            help={diceHelp}
            groups={box.groups}
            pick={box.pick ?? {}}
            maxGroups={MAX_DICE_GROUPS}
            onPick={(next) => onBox((b) => ({ ...b, pick: next }))}
            onRoll={rollPicked}
            onReroll={reroll}
          />
        </>
      )}

      {shownTab === 'score' && (
        <>
          {table.scoreRows.length === 0 ? (
            <p className="gtb-muted">還沒有計分項目。</p>
          ) : (
            <ScoreGrid
              table={table}
              order={ordered}
              meId={myPlayerId}
              canEdit={canEdit}
              nameOf={(p) => p.name}
              onSet={(pid, rowId, value) => api.setValue(pid, 'score', rowId, value)}
              revealAll={table.closed || table.finalAt != null}
            />
          )}
          {table.scoreRows.length > 0 && (
<ScoreViz table={table} order={ordered} selP={myPlayerId} isAdmin={isAdmin} nameOf={(p) => playerLabel(table.bggName, p)} revealAll={table.closed || table.finalAt != null} />
          )}
          <NoteBang text="點自己那一欄的格子輸入分數，Enter 跳下一項。同一個項目所有人都填完才會一起顯示，之前別人的格子是「?」；只剩一人沒填時，他的格子會出現 ⏳。管理者可以幫忙填。" />
        </>
      )}

        </>
      )}

      {settings && (
        <div className="gtb-manage" id="gtb-manage">
          <div className="gtb-card">
              <div className="gtb-tabs" role="tablist" aria-label="設定分頁" style={{ display: 'flex', gap: 6, overflowX: 'auto' }}>
                {mTabs.map((k) => (
                  <button
                    key={k}
                    type="button"
                    role="tab"
                    aria-selected={shownM === k}
                    className={shownM === k ? 'on' : ''}
                    style={{ flex: '0 0 auto' }}
                    onClick={() => setMTab(k)}
                  >
                    {k === 'players' ? '玩家' : k === 'tools' ? '工具' : `${TOOL_INFO[k as TableTool].icon} ${TOOL_INFO[k as TableTool].label}`}
                  </button>
                ))}
              </div>
              {table.tools.length === 0 && <p className="gtb-muted">還沒有工具，用標題旁的「＋」加入。</p>}
                            <ul className="gtb-toollist gtb-toolsets" style={{ display: 'grid', gap: 12 }}>
                {ALL_TOOLS.filter((tool) => table.tools.includes(tool) && tool === shownM).map((tool) => {
                  const off = table.disabled.includes(tool)
                  const kind: 'resource' | 'score' | null = tool === 'resource' ? 'resource' : tool === 'score' ? 'score' : null
                  const rows = kind === 'resource' ? table.resRows : kind === 'score' ? table.scoreRows : null
                  return (
                    <li key={tool} className={off ? 'is-off' : ''} style={{ display: 'block' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <b style={{ flex: 1, minWidth: 0 }}>
                          {TOOL_INFO[tool].icon} {TOOL_INFO[tool].label}
                          {off ? '（已停用）' : ''}
                        </b>
                        {kind && !off && (
                          <button
                            type="button"
                            className="ui-iconbtn"
                            aria-label={kind === 'resource' ? '新增資源' : '新增計分項目'}
                            onClick={() => setAddRow({ kind, n: Date.now() })}
                          >
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                              <path d="M12 5v14M5 12h14" />
                            </svg>
                          </button>
                        )}
                        {isAdmin && !off && (tool === 'round' || tool === 'timer') && (
                          <button
                            type="button"
                            className="gtb-btn"
                            onClick={() =>
                              window.dispatchEvent(
                                new CustomEvent(tool === 'round' ? ROUND_SETUP_EVENT : SEAT_EVENT, { detail: { tableId: table.id } }),
                              )
                            }
                          >
                            調整順位
                          </button>
                        )}
                        {off && <span className="gtb-muted">到「工具」分頁重新啟用</span>}
                      </div>
                      {kind && rows && !off && (
                        <RowsTable
                          kind={kind}
                          rows={rows}
                          onChange={(next) => saveRows(kind, next)}
                          resNames={kind === 'score' ? table.resRows.map((r) => r.name.trim()).filter(Boolean) : []}
                          live
                          cols={table.players.length}
                          addSignal={addRow?.kind === kind ? addRow.n : 0}
                          onAddHandled={() => setAddRow(null)}
                        />
                      )}
                      {tool === 'dice' && !off && (
                        diceEdit ? (
                          <DiceEditor
                            initial={diceEdit}
                            hideCount
                            autoName={box.groups.some((x) => x.id === diceEdit.id) ? undefined : customDiceName(box.groups)}
                            onSave={saveDice}
                            onCancel={() => setDiceEdit(null)}
                          />
                        ) : (
                          <div>
                            <ul className="gtb-list">
                              {box.groups.length === 0 && <li className="gtb-muted">還沒有骰子，按下面的「＋ 新增骰子」。</li>}
                              {box.groups.map((g) => (
                                <li key={g.id} className="gtb-line">
                                  <span className="gtb-grow">{g.name.trim() || '骰子'}・{faceCountText(g)}</span>
                                  <button type="button" className="gtb-btn" onClick={() => setDiceEdit(g)}>
                                    編輯
                                  </button>
                                  <button
                                    type="button"
                                    className="gtb-link"
                                    onClick={() =>
                                      onBox((b) => {
                                        const pick = { ...(b.pick ?? {}) }
                                        delete pick[g.id]
                                        return { ...b, groups: b.groups.filter((x) => x.id !== g.id), pick }
                                      })
                                    }
                                  >
                                    刪除
                                  </button>
                                </li>
                              ))}
                            </ul>
                            <DiceQuickBar
                              groups={box.groups}
                              max={MAX_DICE_GROUPS}
                              onAdd={(g) => onBox((b) => ({ ...b, groups: [...b.groups, g].slice(0, MAX_DICE_GROUPS) }))}
                              onCustom={() => setDiceEdit(newDiceGroup())}
                            />
                          </div>
                        )
                      )}
                    </li>
                  )
                })}
              </ul>

              {shownM === 'tools' && (
                <>
                  <p className="gtb-sub">這桌已加入的工具。停用後不會出現在房間裡，可以再啟用；官方工具只能在這裡啟用。要加其他工具，用標題旁的「＋」。</p>
                  <ul className="gtb-list">
                    {table.tools.map((tool) => {
                      const off = table.disabled.includes(tool)
                      const isOfficial = table.official.includes(tool as OfficialKind)
                      return (
                        <li key={tool} className="gtb-line gtb-wrap">
                          <b className="gtb-grow">
                            {TOOL_INFO[tool].icon} {TOOL_INFO[tool].label}
                            {isOfficial ? '（官方）' : ''}
                            {off ? '（已停用）' : ''}
                          </b>
                          <button type="button" className="gtb-btn" onClick={() => (off ? toggleDisabled(tool) : setAskOff(tool))}>
                            {off ? '啟用' : '停用'}
                          </button>
                          {isAdmin &&
                            !off &&
                            !isOfficial &&
                            !!table.bggName &&
                            (tool === 'resource' || tool === 'score' || tool === 'dice') &&
                            (tool === 'resource' ? table.resRows.length > 0 : tool === 'score' ? table.scoreRows.length > 0 : box.groups.length > 0) && (
                              <button type="button" className="gtb-btn" disabled={dedBusy !== null} onClick={() => void makeDedicated(tool)}>
                                {dedBusy === tool ? '儲存中…' : '設成專屬'}
                              </button>
                            )}
                        </li>
                      )
                    })}
                  </ul>
                  {dedMsg && <p className="gtb-sub">{dedMsg}</p>}
                </>
              )}
              {shownM === 'players' && (
              <>
              <p className="gtb-sub">玩家與帳號綁定（綁定的人可以自己改自己的數字；移除玩家會一併刪掉他的數字）</p>
              {isAdmin && (toolActive(table, 'round') || toolActive(table, 'timer')) && (
                <button
                  type="button"
                  className="gtb-btn"
                  onClick={() => window.dispatchEvent(new CustomEvent(SEAT_EVENT, { detail: { tableId: table.id } }))}
                >
                  調整順位
                </button>
              )}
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
              </>
              )}
              {manageMsg && <p className="gtb-error">{manageMsg}</p>}
          </div>
        </div>
      )}
      {askOff && (
        <ConfirmPop
          title={`停用「${TOOL_INFO[askOff].label}」嗎？`}
          text="停用後不會出現在房間裡，之後可以在這裡重新啟用。"
          onOk={() => {
            toggleDisabled(askOff)
            setAskOff(null)
          }}
          onCancel={() => setAskOff(null)}
        />
      )}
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

// 小卡下方的分頁按鈕：每排最多 4 個、各排數量盡量平均（5 個＝2／3、6 個＝3／3、7 個＝3／4），用 12 欄格線算每顆佔幾欄
// 〔規則 213 ⑧a〕標題列太擠：「結束這桌」改成旗子圖示；手機長按、電腦滑鼠停留才顯示「結束這桌」（不用原生 title）
function EndTableIconBtn({ onClick }: { onClick: () => void }) {
  const [tip, setTip] = useState(false)
  const timer = useRef<number | null>(null)
  const held = useRef(false)
  const clear = () => {
    if (timer.current !== null) window.clearTimeout(timer.current)
    timer.current = null
  }
  useEffect(() => clear, [])
  return (
    <span className="gtb-endwrap">
      <button
        type="button"
        className="ui-iconbtn gtb-endbtn"
        aria-label="結束這桌"
        onPointerDown={(event) => {
          if (event.pointerType === 'mouse') return
          held.current = false
          clear()
          timer.current = window.setTimeout(() => {
            held.current = true
            setTip(true)
          }, 450)
        }}
        onPointerEnter={(event) => {
          if (event.pointerType === 'mouse') setTip(true)
        }}
        onPointerUp={(event) => {
          clear()
          if (event.pointerType !== 'mouse') window.setTimeout(() => setTip(false), 900)
        }}
        onPointerLeave={() => {
          clear()
          setTip(false)
        }}
        onPointerCancel={() => {
          clear()
          setTip(false)
        }}
        onContextMenu={(event) => event.preventDefault()}
        onClick={() => {
          // 長按看提示後放開，不要順便結束這桌
          if (held.current) {
            held.current = false
            return
          }
          setTip(false)
          onClick()
        }}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M5 21V4" />
          <path d="M5 4h11l-2 4 2 4H5" />
        </svg>
      </button>
      {tip && (
        <span className="gtb-endtip" role="tooltip">
          結束這桌
        </span>
      )}
    </span>
  )
}

function tabSpan(total: number, index: number): number {
  const rows = Math.ceil(total / 4)
  const base = Math.floor(total / rows)
  const extra = total % rows
  let start = 0
  for (let r = 0; r < rows; r++) {
    const size = base + (r >= rows - extra ? 1 : 0)
    if (index < start + size) return 12 / size
    start += size
  }
  return 12
}

export default function GameTable({
  gatheringId,
  isAdmin,
  games,
  attendees,
  onActiveChange,
  onMineGames,
}: {
  gatheringId: string
  isAdmin: boolean
  games: CoverGame[]
  attendees: string[]
  onActiveChange: (active: boolean) => void
  // 回報評分視窗預設要勾選的遊戲（bggName）：今天的遊戲全部勾，只有「這款已開桌、但管理者沒把我加進去」的不勾
  onMineGames?: (bggNames: string[]) => void
}) {
  const session = useSession()
  const myId = session?.user?.id ?? null
  const api = useRoomTables(gatheringId)
  const [local, setLocal] = useState<LocalStore>(() => loadStore(gatheringId))
  // 成員協助設定第 2 步：選了遊戲的草稿同步到資料庫（目前只有管理者讀寫）
  const { discard: discardRemoteDraft, saveError: draftSaveError } = useSetupDraftSync(gatheringId, isAdmin, myId, local, setLocal)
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
  // 〔使用者決定 2026-12-10〕進行中的桌子可縮回一般大小（結束這桌、「…」仍在），不記住，每次開桌都從全螢幕開始
  const [shrunk, setShrunk] = useState(false)
  const [intent, setIntent] = useState<{ tool: TableTool; n: number } | null>(null)
  // 全螢幕標題列「⋯」：開＝顯示工具與設定，再按一次回到遊戲畫面
  const [manageOpen, setManageOpen] = useState(false)
  // 重新開啟這桌：先勾選這次要用的工具（null＝視窗沒開）
  const [reopenPick, setReopenPick] = useState<TableTool[] | null>(null)
  // 再來一局：這款每種工具可選的歷史設定，與目前選到哪一份（空字串＝不套用）
  const [reopenTpls, setReopenTpls] = useState<Partial<Record<HistTool, SheetTemplate[]>>>({})
  const [reopenChoice, setReopenChoice] = useState<Partial<Record<HistTool, string>>>({})

  async function openReopen(t: GameTableData) {
    const found: Partial<Record<HistTool, SheetTemplate[]>> = {}
    const choice: Partial<Record<HistTool, string>> = {}
    if (t.bggName) {
      for (const tool of ['resource', 'score', 'dice'] as HistTool[]) {
        const list = await loadTemplates(tool)
        const game = list ? splitByGame(list, t.bggName).game : []
        if (game.length > 0) {
          found[tool] = game
          choice[tool] = game[0].id ?? ''
        }
      }
    }
    setReopenTpls(found)
    setReopenChoice(choice)
    setReopenPick(t.tools.filter((x) => !t.disabled.includes(x)))
  }
  // 結束這桌前的確認視窗
  const [askClose, setAskClose] = useState(false)
  // 終局記分板：boardOpen＝手動開著；boardSeen＝每桌已經看過（關掉）的終局時間，同一次終局只自動跳出一次
  const [boardOpen, setBoardOpen] = useState(false)
  const [boardSeen, setBoardSeen] = useState<Record<string, number>>({})
  const [hint, setHint] = useState('')
  // 管理者還沒完成遊戲設定前，成員點封面只看得到：聚會成員、各人玩過這款幾次、歷史最高分
  const [preview, setPreview] = useState<CoverGame | null>(null)
  const [previewStats, setPreviewStats] = useState<{ members: Array<{ n: string; plays: number }>; best: number | null } | null>(null)
  // 管理者點封面開這款前，先選這款要玩的成員（寫入邀請，被選到的人會看到「已被加入遊戲」）
  const [inviting, setInviting] = useState<CoverGame | null>(null)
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
  // 成員看著「管理者還在設定」的預覽時，一旦管理者開桌並把自己加進這款的桌，就自動關掉預覽、進房（不必重新整理）
  useEffect(() => {
    if (isAdmin || !preview || !myId) return
    const mine = shown.filter(
      (t) => t.bggName === preview.b && t.players.some((p) => p.userId === myId),
    )
    if (mine.length === 0) return
    const active = mine.filter((t) => t.phase === 'play' && !t.closed)
    const pool = active.length > 0 ? active : mine
    const pick = pool.reduce((a, b) => (b.createdAt > a.createdAt ? b : a))
    setPreview(null)
    setHint('')
    setView({ kind: 'table', id: pick.id })
  }, [isAdmin, preview, myId, shown])
  const table = view.kind === 'table' ? (tables.find((t) => t.id === view.id) ?? null) : null

  // 這桌已經打完（終局記分板看過、分數已存）但還沒結束：管理者打開房間時自動問要不要結束這桌
  const finalAsked = useRef<Set<string>>(new Set())
  useEffect(() => {
    if (!isAdmin || !table || table.phase !== 'play' || table.closed || table.finalAt == null) return
    if (boardSeen[table.id] !== table.finalAt || boardOpen) return
    if (finalAsked.current.has(table.id)) return
    finalAsked.current.add(table.id)
    setAskClose(true)
  }, [isAdmin, table, boardSeen, boardOpen])

  const mineKey = myId
    ? games
        .filter((g) => {
          const ts = shown.filter((t) => t.bggName === g.b)
          return ts.length === 0 || ts.some((t) => t.players.some((p) => p.userId === myId))
        })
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

  // 點某款遊戲的封面設定／開桌：每款遊戲各自一份草稿，不會把別款的工具與資源帶過來
  // 優先順序：這支手機上同一款的草稿 → 資料庫這款的草稿（開桌前提早設的）→ 空白
  async function openSetupFor(g: CoverGame) {
    setStartMsg('')
    const same = local.draft && local.draft.bggName === g.b ? local.draft : null
    const remote = same ? null : await fetchRemoteDraft(gatheringId, g.b)
    setLocal((cur) => {
      const d = cur.draft
      // 正在設定的別款草稿先收起來，回到那款時接著設
      const stash: Record<string, Draft> = { ...(cur.drafts ?? {}) }
      if (d && d.bggName && d.bggName !== g.b) stash[d.bggName] = d
      const back = stash[g.b]
      delete stash[g.b]
      const next =
        d && d.bggName === g.b
          ? d
          : remote
            ? { ...remote.draft, bggName: g.b, title: remote.draft.title.trim() ? remote.draft.title : g.name }
            : back ?? draftFromPreset(null, g)
      return { ...cur, draft: next, drafts: stash }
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
      drafts: Object.fromEntries(Object.entries(cur.drafts ?? {}).filter(([name]) => name !== draft.bggName)),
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
        {draftSaveError && (
          <p className="gtb-error">設定沒有存到雲端，只留在這支手機（{draftSaveError}）</p>
        )}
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
          onLater={() => setView({ kind: 'list' })}
          locks={setupLocks}
          onUnlock={(tool) => {
            const bgg = local.draft?.bggName
            if (!bgg) return
            void supabase
              .rpc('game_setup_unlock', { p_gathering: gatheringId, p_bgg: bgg, p_tool: tool })
              .then(() => refreshLocks())
          }}
        />
      </div>
    )
  }

  if (table) {
    const box = local.dice[table.id] ?? emptyDice()
    // 〔使用者決定 2026-12-10〕「＋」只能加還沒加入的工具；已加入的官方工具要先在「…」的「工具」分頁停用，之後「＋」才能改加一般版（官方工具要重新啟用只能在「工具」分頁）
    const addable = ALL_TOOLS.filter((tool) => !table.tools.includes(tool) || (table.disabled.includes(tool) && table.official.includes(tool as OfficialKind)))
    const canPlus = isAdmin && table.phase === 'play' && !table.closed && addable.length > 0
    // 進行中的桌子（Let's start）用全螢幕；沒設定完成的桌子維持原本的小畫面
    const isPlay = table.phase === 'play'
    const full = isPlay && !shrunk
    const shell = (
      <DiceRollsScope tableId={table.id} isAdmin={isAdmin}>
      <div className={`gtb-root gtb-root-x${full ? ' gtb-full' : ''}`}>
        <div className="gtb-head">
          <p className="gtb-title">{table.title.trim() || '未命名的一桌'}</p>
          <span className="gtb-badge">{table.phase === 'setup' ? '未完成' : table.closed ? '已結束' : '進行中'}</span>
          {isPlay && isAdmin && table.closed && (
            <>
              <button
                type="button"
                className="gtb-link"
                onClick={() => {
                  void (async () => {
                    if (!(await api.clearFinal(table.id))) return
                    void api.saveSetup(table, { closed: false })
                  })()
                }}
              >
                取消結束
              </button>
              <button type="button" className="gtb-link" onClick={() => void openReopen(table)}>
                再來一局
              </button>
            </>
          )}
          <span className="gtb-headtools">
          {isPlay && isAdmin && !table.closed && <EndTableIconBtn onClick={() => setAskClose(true)} />}
          {canPlus && (
            <span className="gtp-wrap">
              <button
                type="button"
                className="ui-iconbtn"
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
                          if (table.tools.includes(tool)) {
                            // 停用的官方工具改加一般版：拿掉官方標記與停用，內容清空重新設定
                            void api.saveSetup(table, {
                              official: table.official.filter((x) => x !== tool),
                              disabled: table.disabled.filter((x) => x !== tool),
                              ...(tool === 'resource' ? { resRows: [] } : tool === 'score' ? { scoreRows: [] } : {}),
                            })
                          } else {
                            void api.saveSetup(table, { tools: [...table.tools, tool] })
                          }
                          setIntent({ tool, n: Date.now() })
                          if (tool === 'resource' || tool === 'score' || tool === 'dice') setManageOpen(true)
                        }}
                      >
                        <span aria-hidden="true">{TOOL_INFO[tool].icon}</span> {TOOL_INFO[tool].label}
                        {table.tools.includes(tool) ? '（一般版）' : ''}
                      </button>
                    ))}
                  </span>
                </>
              )}
            </span>
          )}
          {isPlay && (
            <button type="button" className="ui-iconbtn" aria-label={full ? '縮小成一般大小' : '全螢幕'} aria-pressed={full} onClick={() => setShrunk((v) => !v)}>
              <svg width="1.2em" height="1.2em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                {full ? <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" /> : <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />}
              </svg>
            </button>
          )}
          {isPlay && isAdmin && (
            <button type="button" className="ui-iconbtn gtb-more" aria-label="工具與設定" aria-pressed={manageOpen} onClick={() => setManageOpen((v) => !v)}>
              <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <circle cx="5" cy="12" r="1.8" />
                <circle cx="12" cy="12" r="1.8" />
                <circle cx="19" cy="12" r="1.8" />
              </svg>
            </button>
          )}
          {full && (
            <button type="button" className="ui-iconbtn ui-desktop-close gtb-exit" aria-label="離開全螢幕，回房間" onClick={() => {
              setManageOpen(false)
              setView({ kind: 'list' })
            }}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          )}
          </span>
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
            intent={intent}
            manageOpen={manageOpen}
          />
        )}
        </div>
        {askClose && (
          <EndTableDialog
            hasScore={toolActive(table, 'score') && table.scoreRows.length > 0}
            tools={endTools(table, box.groups)}
            onBack={() => setAskClose(false)}
            onOk={async ({ tools, saveScore }) => {
              if (toolActive(table, 'score') && table.scoreRows.length > 0) {
                const ok = saveScore ? await api.saveFinal(table) : await api.clearFinal(table.id)
                if (!ok) return '分數沒有處理成功，請再試一次。'
              }
              for (const tool of tools) {
                const err = await saveGameTool({
                  bgg: table.bggName ?? '',
                  title: table.title,
                  tool,
                  resRows: table.resRows,
                  scoreRows: table.scoreRows,
                  dice: box.groups,
                  share: true,
                })
                if (err) return err
              }
              void api.saveSetup(table, { closed: true })
              setAskClose(false)
              return ''
            }}
          />
        )}
        {reopenPick && (
          <ConfirmPop
            title="再來一局"
            text={
              <div className="rtc-checks">
                <p>勾選這次要用的工具；取消勾選的工具會停用，原本的紀錄保留。有歷史設定的工具可以選一份套用。</p>
                {ALL_TOOLS.map((tool) => {
                  const hist = tool === 'resource' || tool === 'score' || tool === 'dice' ? reopenTpls[tool] : undefined
                  return (
                    <div key={tool}>
                      <label>
                        <input
                          type="checkbox"
                          checked={reopenPick.includes(tool)}
                          onChange={() =>
                            setReopenPick(reopenPick.includes(tool) ? reopenPick.filter((x) => x !== tool) : [...reopenPick, tool])
                          }
                        />
                        {TOOL_INFO[tool].icon} {TOOL_INFO[tool].label}
                      </label>
                      {hist && (tool === 'resource' || tool === 'score' || tool === 'dice') && reopenPick.includes(tool) && (
                        <select
                          className="gtb-in gtb-full"
                          aria-label={`${TOOL_INFO[tool].label}的歷史設定`}
                          value={reopenChoice[tool] ?? ''}
                          onChange={(e) => setReopenChoice({ ...reopenChoice, [tool]: e.target.value })}
                        >
                          <option value="">不套用，沿用目前的</option>
                          {hist.map((x) => (
                            <option key={x.id ?? x.title} value={x.id ?? ''}>
                              {x.title}
                              {x.isOfficial ? '・官方' : x.mine ? '・我的' : ''}
                              {(x.useCount ?? 0) > 0 ? `・用過 ${x.useCount} 次` : ''}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  )
                })}
              </div>
            }
            onOk={async () => {
              const tools = ALL_TOOLS.filter((x) => table.tools.includes(x) || reopenPick.includes(x))
              const chosen = (tool: HistTool) =>
                reopenPick.includes(tool) ? (reopenTpls[tool] ?? []).find((x) => x.id === reopenChoice[tool]) : undefined
              const rt = chosen('resource')
              const st = chosen('score')
              const dt = chosen('dice')
              // 歷史骰子設定會換掉目前這桌的骰子：先確認
              if (dt && (local.dice[table.id]?.groups.length ?? 0) > 0) {
                const ok = await askConfirm('套用歷史骰子設定會取代目前這桌的骰子，要繼續嗎？', {
                  confirmText: '取代',
                  cancelText: '取消',
                })
                if (!ok) return
              }
              for (const x of [rt, st, dt]) if (x?.id) void useTemplateOnce(x.id)
              // 再來一局：先把這桌的數字、骰子結果、回合歸零（上一局已存的終局分數會留下來）
              const rs = await supabase.rpc('game_table_reset_play', { p_table: table.id })
              if (rs.error) {
                await askConfirm('再來一局失敗，請稍後再試。', { confirmText: '好', cancelText: '關閉' })
                return
              }
              void api.saveSetup(table, {
                closed: false,
                tools,
                disabled: tools.filter((x) => !reopenPick.includes(x)),
                ...(rt ? { resRows: rt.rows.map((r): SheetRow => ({ ...r, id: newRowId(), kind: 'count' })) } : {}),
                ...(st ? { scoreRows: st.rows.map((r): SheetRow => ({ ...r, id: newRowId(), kind: 'score' })) } : {}),
              })
              if (dt) {
                const groups: DiceGroup[] = (dt.diceRows ?? [])
                  .filter((r) => r.faces.length > 0)
                  .map((r) => ({
                    id: uid(),
                    name: r.name,
                    count: Math.max(1, Math.min(MAX_DICE, Math.round(r.count) || 1)),
                    faces: r.faces.slice(0, MAX_FACES),
                    results: [],
                    ...(r.icon ? { icon: r.icon } : {}),
                  }))
                  .slice(0, MAX_DICE_GROUPS)
                setLocal((cur) => ({
                  ...cur,
                  dice: {
                    ...cur.dice,
                    [table.id]: { groups, log: [], pick: Object.fromEntries(groups.map((g) => [g.id, g.count])) },
                  },
                }))
              }
              setReopenPick(null)
            }}
            onCancel={() => setReopenPick(null)}
          />
        )}
        {isPlay && <RoundHost table={table} api={api} gatheringId={gatheringId} isAdmin={isAdmin} myId={myId} />}
        {isPlay && <SeatHost table={table} api={api} gatheringId={gatheringId} isAdmin={isAdmin} myId={myId} />}
        {full && (
          <GameFullNav
            bggName={table.bggName}
            gameName={table.title.trim()}
            isAdmin={isAdmin}
            above={<DiceTicker />}
            actionsView={actionsOf(table.bggName) ? <ActionsView table={table} myId={myId} /> : undefined}
            extra={
              // 規則 213 ①⑤ 第四格：順位還沒設好＝「順位」；設好（或回合計數器已開始）＝「下一回合」箭頭（計時器的「結束回合」同一個動作，只有輪到的人與管理者能按）
              // 沒勾回合計數器、計時器、也不用設順位的桌，這格不顯示（SeatButton、RoundButtons、TimerEndButton 各自回 null）
              <span className="gtb-navturn">
                {seatNeeded(table) && !table.seatInfo?.done && !roundOn(table) ? (
                  <SeatButton table={table} isAdmin={isAdmin} myId={myId} />
                ) : (
                  <>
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
                )}
              </span>
            }
          />
        )}
        {isPlay && (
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
      </DiceRollsScope>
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
    return ''
  }
  // 管理者點封面：有其他成員就先選這款的成員，沒有就直接進設定
  function askInvite(g: CoverGame) {
    if (members.some((m) => m.userId && m.userId !== myId)) setInviting(g)
    else void openSetupFor(g)
  }
  function pickTable(list: typeof shown) {
    const active = list.filter((t) => t.phase === 'play' && !t.closed)
    return latest(active.length > 0 ? active : list)
  }
  function openCover(g: CoverGame) {
    // 桌子資料還沒讀回來時不處理（否則已進行中的遊戲會被當成還沒開桌，變成重新設定）
    if (!api.loaded) return
    const list = tablesOf(g)
    if (isAdmin) {
      if (list.length > 0) setView({ kind: 'table', id: pickTable(list).id })
      else askInvite(g)
      return
    }
    // 一般出席者：被設定參加的桌 → 直接進房；還沒被加進 → 只看成員、玩過次數與歷史最高分
    if (list.filter(isMine).length === 0) {
      // 還沒被加進這款的桌（管理者還在設定、或沒把你加進去）：只看聚會成員、玩過次數與歷史最高分
      setHint('')
      setPreview(g)
      return
    }
    setHint('')
    setPreview(null)
    openToolsOf(g)
  }
  function openToolsOf(g: CoverGame) {
    const mineList = tablesOf(g).filter(isMine)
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
                enabled={api.loaded}
                onOpen={() => openCover(g)}
                onLong={isAdmin && has ? () => askInvite(g) : null}
              />
            )
          })}
        </ul>
      )}
      {games.length > 0 && members.length > 0 && (
        <details className="gtb-fold" open>
          <summary className="gtb-sub" style={{ cursor: 'pointer' }}>
            今天的成員（{members.length}）
          </summary>
          <p className="gtb-muted">{members.map((m) => m.name).join('、')}</p>
        </details>
      )}
      {isAdmin && games.length > 0 && (
        <NoteBang text="點封面開桌或進入；已有桌的遊戲，長按封面可再開一桌。" />
      )}
      {!isAdmin && hint && <p className="gtb-muted">{hint}</p>}
      {!isAdmin && preview && (
        <div className="gtb-choice" role="dialog" aria-label={preview.name}>
          <p className="gtb-sub">{preview.name}</p>
          <p className="gtb-muted">管理者還在設定這款遊戲，設定完成後，點這個封面就能進房。</p>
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
            <RowsTable
              kind={kind}
              rows={rows}
              onChange={onChange}
              resNames={resNames}
              gameBgg={helpFor.b}
              gameName={helpFor.name}
            />
          )}
        />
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
            void openSetupFor(g)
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
