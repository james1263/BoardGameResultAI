import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import ScoreSheetTool, { PlayView } from './ScoreSheetTool'
import DiceTool from './DiceTool'
import TimerSetup from './TimerSetup'
import TimerTool from './TimerTool'
import { DiceSetup, diceConfigOf, diceRowToGroup, groupToDiceRow, groupsOfConfig } from './DiceSetup'
import LadderTool, { LadderIcon } from './LadderTool'
import PlayersSetup from './PlayersSetup'
import IconView from './IconView'
import ToolHistory from './ToolHistory'
import ToolRoomQr from './ToolRoomQr'
import { useVip } from '../lib/useVip'
import { useIsAdmin } from '../lib/useIsAdmin'
import ToolRoomRolls from './ToolRoomRolls'
import GameSheetPicker, { type PickGame } from './GameSheetPicker'
import { runInnerBack, type BackStack } from '../lib/useInnerBack'
import { HelpBlock, HelpNote, HelpScope, type HelpApi } from './HelpNote'
import { askConfirm, showNotice } from '../lib/askConfirm'
import { deleteToolDraft, getToolDraft, setToolDraft } from '../lib/toolDraft'
import {
  closeToolRoom,
  createToolRoom,
  rollToolRoom,
  setToolRoomConfig,
  setToolRoomValue,
  type ToolRoomConfig,
  type ToolRoomTool,
} from '../lib/toolRoom'
import type { RollPart } from '../lib/diceRollSync'
import { useToolRoomSeats } from '../lib/useToolRoomSeats'
import { useToolRoomValues } from '../lib/useToolRoomValues'
import { checkVip, clearResourceSnapshot, historyKindOf, liveAmount, saveWithGame, type SheetTemplate } from '../lib/scoreSheet'
import { MAX_DICE_GROUPS, diceTemplate } from '../lib/gameTable'
import {
  WS_INFO,
  WS_KINDS,
  DEFAULT_TIMER,
  defaultNames,
  newToolId,
  type DiceConfig,
  type TimerConfig,
  type WsKind,
} from '../lib/toolWorkspace'
import '../styles/game-table.css'
import '../styles/tool-workspace.css'
import '../styles/tool-room.css'

// 小工具工作區：進來先設定工具、按「下一步」才進工作畫面；工作畫面用分頁放所有已加入的工具。
// 右上「＋」＝再加一個工具（先設定、按下一步才加進來，已有的數字不動）；每個工具都可以移除（按兩次確認）。
// 玩家名單共用：第一個需要玩家的工具設定一次，後面的工具沿用。

type Tool = {
  id: string
  kind: WsKind
  tpl: SheetTemplate | null
  dice: DiceConfig | null
  timer?: TimerConfig | null
  // 骰子有沒有儲存過（資源計數器、計分表看 tpl.id）
  saved?: boolean
  // 設定頁已經問過（或沒有更動所以不用問）要不要儲存：之後離開不再問
  decided?: boolean
}

// 離開（× 或關掉視窗）時暫存：只存在記憶體，重新整理網頁就清掉；每一種工具各存一份（存在 toolDraft.ts）。
// 暫存的是「已加進來的工具、玩家名單、排隊中的設定」，還沒儲存的計分表／資源數字另存在 ScoreSheetTool 的記憶體；
// 設定頁填到一半的欄位、骰子紀錄、計時器剩餘時間不保留。
type Draft = {
  initialKind: WsKind
  tools: Tool[]
  activeId: string | null
  players: string[]
  playersConfirmed: boolean
  queue: WsKind[]
  stepDone: number
  batchTools: number
  hadPlayersPage: boolean
  game?: { key: string; label: string } | null
}

// 還要走幾頁：需要玩家的工具先有一頁玩家（只有第一次，爬梯子每次都有），再有一頁表單／骰子（爬梯子只有玩家頁）
function remainingPages(queue: WsKind[], confirmed: boolean): number {
  let c = confirmed
  let n = 0
  for (const k of queue) {
    if (WS_INFO[k].needsPlayers && (!c || k === 'ladder')) {
      n += 1
      c = true
    }
    if (k !== 'ladder') n += 1
  }
  return n
}

function ToolPlusIcon() {
  return (
    <svg
      width="1.2em"
      height="1.2em"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="3" y="3" width="18" height="18" rx="4" />
      <path d="M12 8v8M8 12h8" />
    </svg>
  )
}

function KindIcon({ kind }: { kind: WsKind }) {
  return kind === 'ladder' ? <LadderIcon /> : <span aria-hidden="true">{WS_INFO[kind].icon}</span>
}

// 擲骰設定頁已搬到 DiceSetup.tsx（新增聚會精靈仍從這裡 import）
export { DiceSetup }

/* ───────────── 工作區 ───────────── */

export default function ToolWorkspace({
  initialKind,
  onExitToGrid,
  full = false,
  onToggleFull,
  guardRef,
  innerRef,
  games,
}: {
  initialKind: WsKind
  onExitToGrid: () => void
  full?: boolean
  onToggleFull?: () => void
  // 手機返回鍵、點視窗外面關閉前，外層會先問這裡（有還沒儲存的工具就問要不要儲存）；回傳 false＝不要關
  guardRef?: { current: (() => Promise<boolean>) | null }
  innerRef?: { current: (() => boolean) | null }
  // 「設定遊戲」可選的遊戲（選填）：選了才依這款列歷史設定，儲存時綁這款；沒選就列自己最常用的
  games?: PickGame[]
}) {
  const draft = useRef<Draft | null>(getToolDraft<Draft>(initialKind))
  const d0 = draft.current
  const [tools, setTools] = useState<Tool[]>(() => d0?.tools ?? [])
  const [activeId, setActiveId] = useState<string | null>(() => d0?.activeId ?? null)
  const [players, setPlayers] = useState<string[]>(() => d0?.players ?? defaultNames(4))
  const [playersConfirmed, setPlayersConfirmed] = useState(() => d0?.playersConfirmed ?? false)
  // 右上「…」：工具與玩家設定畫面（開著時工作畫面只是藏起來，數字不會掉）
  const [menuOpen, setMenuOpen] = useState(false)
  // QR Code 邀請、歷史工具、「＋」加入其他工具只有 VIP／管理者才有；一般登入是單機版，標題列只留全螢幕與「…」設定（2026-12-07 使用者決定）
  const vipInfo = useVip()
  const adminInfo = useIsAdmin()
  const canVip = vipInfo.isVip || adminInfo
  // 設定畫面裡按過一次「✕」、等第二次確認移除的工具 id
  const [delArm, setDelArm] = useState<string | null>(null)
  const delTimer = useRef<number | null>(null)
  // 資源計數器：上方玩家小卡點哪位就看哪位（人數變少時用 ap 夾回範圍內）
  const [activePlayer, setActivePlayer] = useState(0)
  // 計時器輪替順序（玩家索引排列）；null＝照玩家 1、2、3…
  const [turnOrder, setTurnOrder] = useState<number[] | null>(null)
  // 資源計數器每位玩家現在的數量（PlayView 回報，上方玩家小卡顯示用）
  const [resValues, setResValues] = useState<Array<Record<string, number>>>([])
  // 小工具房間（QR 加入）：按標題列 QR 圖示才建房；房間存在時 qrOpen 控制分享視窗
  const [room, setRoom] = useState<{ id: string; token: string; sig: string } | null>(null)
  const [qrOpen, setQrOpen] = useState(false)
  const roomRef = useRef<{ id: string; token: string; sig: string } | null>(null)
  const roomBusy = useRef(false)
  const seatTaken = useToolRoomSeats(room?.id ?? null)
  // 房間數字同步（資源計數器）：remoteRef 由 PlayView 登記，收到別人改的數字就寫進去；
  // pushedRef 記錄「已經和房間一致」的值（key＝座位|列 id），之後只送有差異的格子
  const remoteRef = useRef<((seat: number, row: string, value: number) => void) | null>(null)
  const pushedRef = useRef<Map<string, number>>(new Map())
  // 計分表（規則 86）：只在「終局算分」時同步；finalOn＝房主按了「開始終局算分」，scoreValues＝房主計分表現在的數字
  const scoreRemoteRef = useRef<((seat: number, row: string, value: number) => void) | null>(null)
  const [finalOn, setFinalOn] = useState(false)
  const [scoreValues, setScoreValues] = useState<Array<Record<string, number>>>([])
  useToolRoomValues(room?.id ?? null, (e) => {
    if (e.tool === 'score') {
      pushedRef.current.set(`s|${e.seat}|${e.row}`, e.value)
      scoreRemoteRef.current?.(e.seat, e.row, e.value)
      return
    }
    if (e.tool !== 'res') return
    pushedRef.current.set(`${e.seat}|${e.row}`, e.value)
    remoteRef.current?.(e.seat, e.row, e.value)
  })
  // 設定中的工具（排隊）：第一個就是目前的設定頁；空的就是工作畫面
  const [queue, setQueue] = useState<WsKind[]>(() => d0?.queue ?? [initialKind])
  // stepDone＝已走完的頁數；batchTools＝這一輪連續設定幾個工具（最後一個工具的最後一頁顯示「開始」）
  const [stepDone, setStepDone] = useState(() => d0?.stepDone ?? 0)
  const [batchTools, setBatchTools] = useState(() => d0?.batchTools ?? 1)
  // 這個工具有沒有走過「玩家」頁（有的話，表單頁的「上一步」回玩家頁）
  const [hadPlayersPage, setHadPlayersPage] = useState(() => d0?.hadPlayersPage ?? false)
  const [forcePlayers, setForcePlayers] = useState(false)
  const [formStage, setFormStage] = useState<'選表單' | '新增表單' | '編輯表單'>('選表單')
  // 計時器設定頁有沒有改過（沒改過、也沒填第二頁內容，離開時就不問）
  const timerDirty = useRef(false)
  const markTimerDirty = useCallback((d: boolean) => {
    timerDirty.current = d
  }, [])
  const snapRef = useRef<Draft | null>(null)
  const [history, setHistory] = useState<string[]>([])
  const [plusMenu, setPlusMenu] = useState<{ left: number; top: number } | null>(null)
  const [confirm, setConfirm] = useState<'del' | 'exit' | null>(null)
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [helpOpen, setHelpOpen] = useState(false)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [game, setGame] = useState<{ key: string; label: string } | null>(() => d0?.game ?? null)
  // 骰子工作畫面按 ×：回到骰子設定頁（只有骰子一個工具時）；存這個工具的 id
  const [redoDiceId, setRedoDiceId] = useState<string | null>(null)
  const backStack = useRef<BackStack['current']>([]) as unknown as BackStack
  const [diceInject, setDiceInject] = useState<{ n: number; groups: ReturnType<typeof diceRowToGroup>[] } | null>(null)
  const plusRef = useRef<HTMLButtonElement>(null)
  const confirmTimer = useRef<number | null>(null)

  // 說明文字：各元件用 <HelpNote> 登記，集中顯示在標題旁「！」
  const helpApi = useMemo<HelpApi>(
    () => ({
      set: (id, text) =>
        setNotes((cur) => {
          if (text === null) {
            if (!(id in cur)) return cur
            const next = { ...cur }
            delete next[id]
            return next
          }
          return cur[id] === text ? cur : { ...cur, [id]: text }
        }),
    }),
    [],
  )
  const noteList = Object.values(notes)

  const setup = queue.length > 0
  const kind = queue[0]

  snapRef.current = { initialKind, tools, activeId, players, playersConfirmed, queue, stepDone, batchTools, hadPlayersPage, game }

  useEffect(() => {
    // 暫存已經讀進畫面了，先清掉（關掉時再依現況重存），首頁小工具的紅點才會對
    deleteToolDraft(initialKind)
    return () => {
      if (confirmTimer.current !== null) window.clearTimeout(confirmTimer.current)
      if (delTimer.current !== null) window.clearTimeout(delTimer.current)
      clearResourceSnapshot()
      // 關掉小工具就把自己建的房間結束（掃碼的人不能再改）
      if (roomRef.current) void closeToolRoom(roomRef.current.id)
      // 關掉小工具：有加進來的工具、或設定走過第一頁，就暫存起來，下次打開同一種工具接著用（首頁小工具圖示會有紅點）
      const snap = snapRef.current
      if (snap && (snap.tools.length > 0 || snap.stepDone > 0 || snap.playersConfirmed)) setToolDraft(snap.initialKind, snap)
      else deleteToolDraft(initialKind)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function armConfirm(what: 'del' | 'exit') {
    setConfirm(what)
    if (confirmTimer.current !== null) window.clearTimeout(confirmTimer.current)
    confirmTimer.current = window.setTimeout(() => setConfirm(null), 3000)
  }

  function armDel(id: string) {
    setDelArm(id)
    if (delTimer.current !== null) window.clearTimeout(delTimer.current)
    delTimer.current = window.setTimeout(() => setDelArm(null), 3000)
  }

  // 小工具房間：房主擲的骰子送進房間，掃碼的人也看得到
  function sendRoll(parts: RollPart[]) {
    const r = roomRef.current
    if (r) void rollToolRoom(r.id, '房主', parts)
  }

  function record(text: string) {
    setHistory((cur) => [text, ...cur].slice(0, 5))
  }

  function finish(tool: Omit<Tool, 'id'>) {
    const id = newToolId()
    setTools((cur) => [...cur, { ...tool, id, decided: true }])
    setActiveId(id)
    setQueue(queue.slice(1))
    setHadPlayersPage(false)
    setForcePlayers(false)
    if (queue.length <= 1) {
      setStepDone(0)
      setBatchTools(1)
    } else {
      setStepDone(stepDone + 1)
    }
  }

  // 從歷史工具套用：該種工具已經在工作區就換成這份表單（數字重填），否則新增一個
  function closeHistory() {
    setHistoryOpen(false)
  }

  function applyHistory(tpl: SheetTemplate) {
    const k: WsKind = historyKindOf(tpl)
    closeHistory()
    if (k === 'dice') {
      const incoming = (tpl.diceRows ?? []).map(diceRowToGroup)
      if (incoming.length === 0) return
      // 正在設定骰子：把選到的組加進設定頁，不結束設定
      if (setup && kind === 'dice') {
        setDiceInject({ n: Date.now(), groups: incoming })
        return
      }
      setQueue([])
      setStepDone(0)
      setBatchTools(1)
      setHadPlayersPage(false)
      setForcePlayers(false)
      const existing = tools.find((t) => t.kind === 'dice')
      if (existing && existing.dice) {
        // 工作畫面已有骰子：加在後面（最多 MAX_DICE_GROUPS 組）
        const merged = [...groupsOfConfig(existing.dice), ...incoming].slice(0, MAX_DICE_GROUPS)
        setTools((cur) => cur.map((t) => (t.id === existing.id ? { ...t, dice: diceConfigOf(merged), saved: false } : t)))
        setActiveId(existing.id)
        return
      }
      const id = newToolId()
      setTools((cur) => [...cur, { id, kind: 'dice', tpl: null, dice: diceConfigOf(incoming), saved: true }])
      setActiveId(id)
      return
    }
    setQueue([])
    setStepDone(0)
    setBatchTools(1)
    setHadPlayersPage(false)
    setForcePlayers(false)
    setPlayersConfirmed(true)
    if (k === 'timer') {
      const cfg = tpl.timerConfig
      if (!cfg) return
      // 工作畫面已有計時器就換成這份設定，否則新增一個
      const existingTimer = tools.find((t) => t.kind === 'timer')
      if (existingTimer) {
        setTools((cur) => cur.map((t) => (t.id === existingTimer.id ? { ...t, timer: cfg, saved: true } : t)))
        setActiveId(existingTimer.id)
        return
      }
      const timerId = newToolId()
      setTools((cur) => [...cur, { id: timerId, kind: 'timer', tpl: null, dice: null, timer: cfg, saved: true }])
      setActiveId(timerId)
      return
    }
    const existing = tools.find((t) => t.kind === k)
    if (existing) {
      setTools((cur) => cur.map((t) => (t.id === existing.id ? { ...t, tpl } : t)))
      setActiveId(existing.id)
      return
    }
    const id = newToolId()
    setTools((cur) => [...cur, { id, kind: k, tpl, dice: null }])
    setActiveId(id)
  }

  function cancelSetup() {
    setQueue([])
    setStepDone(0)
    setBatchTools(1)
    setHadPlayersPage(false)
    setForcePlayers(false)
    setRedoDiceId(null)
    if (tools.length === 0) onExitToGrid()
  }

  // 設定的第一頁按「上一步」或 ×：已經有工具就直接回工作畫面（沒有東西會掉）；還沒有工具要先問，離開會暫存進度
  function exitSetup() {
    if (tools.length > 0) {
      cancelSetup()
      return
    }
    // 完全沒填第二頁的東西（玩家頁、選表單、計時器沒改）就直接離開，不問
    const filledSecondPage =
      !needsPlayersPage && ((kind === 'timer' && timerDirty.current) || ((kind === 'resource' || kind === 'score') && formStage !== '選表單'))
    if (!filledSecondPage) {
      onExitToGrid()
      return
    }
    void askConfirm('要離開設定嗎？目前設定的進度會暫存，下次打開這個工具可以接著設定。', {
      confirmText: '離開',
      cancelText: '繼續設定',
    }).then((ok) => {
      if (ok) onExitToGrid()
    })
  }

  // 「上一步」：表單頁回玩家頁；其他情況（第一頁）＝離開設定
  function goPrev() {
    if (hadPlayersPage && queue[0] !== 'ladder') {
      setHadPlayersPage(false)
      setForcePlayers(true)
      setStepDone((n) => Math.max(0, n - 1))
      return
    }
    exitSetup()
  }

  // 還沒儲存的工具（VIP 才問）：問要不要先儲存；回傳 false＝使用者決定先不移除／不離開
  async function offerSave(target: Tool): Promise<boolean> {
    // 設定頁已經問過（或完全沒更動）就不再問，避免離開時一直被問
    if (target.decided) return true
    // 只問「真的填了內容」的工具：空的資源／計分表、沒動過的預設骰子與計時器不問
    const diceFilled = (d: DiceConfig) =>
      groupsOfConfig(d).length > 0 && (Boolean(d.groups?.length) || Boolean(d.group) || d.count !== 2 || d.sides !== 6)
    const unsaved =
      target.kind === 'dice'
        ? Boolean(target.dice) && diceFilled(target.dice as DiceConfig) && !target.saved
        : target.kind === 'timer'
          ? Boolean(target.timer) && JSON.stringify(target.timer) !== JSON.stringify(DEFAULT_TIMER) && !target.saved
          : (target.kind === 'resource' || target.kind === 'score') &&
            target.tpl !== null &&
            target.tpl.id === null &&
            target.tpl.rows.length > 0
    if (!unsaved || !(await checkVip())) return true
    const yes = await askConfirm(`「${WS_INFO[target.kind].name}」還沒有儲存。要先儲存嗎？之後可以從右上角的時鐘快速帶入。`, {
      confirmText: '儲存',
      cancelText: '不儲存',
    })
    if (!yes) return true
    const tpl: SheetTemplate | null =
      target.kind === 'dice' && target.dice
        ? {
            id: null,
            title: '骰組',
            bggName: null,
            isOfficial: false,
            isShared: false,
            mine: true,
            rows: [],
            diceRows: groupsOfConfig(target.dice).map(groupToDiceRow),
            tool: 'dice',
          }
        : target.kind === 'timer' && target.timer
          ? {
              id: null,
              title: '倒數計時',
              bggName: null,
              isOfficial: false,
              isShared: false,
              mine: true,
              rows: [],
              timerConfig: target.timer,
              tool: 'timer',
            }
          : target.tpl
    if (!tpl) return true
    const res = await saveWithGame({ tpl, gameBgg: null, gameName: '', all: [], askBind: false, askShare: false })
    const savedTpl = res.tpl
    if (savedTpl) {
      setTools((cur) => cur.map((t) => (t.id === target.id ? { ...t, saved: true, tpl: t.tpl ? savedTpl : t.tpl } : t)))
      return true
    }
    return askConfirm(`${res.message || '儲存失敗。'}要直接繼續嗎？`, { confirmText: '繼續', cancelText: '先不要', danger: true })
  }

  async function removeTool(id: string) {
    const target = tools.find((t) => t.id === id)
    setConfirm(null)
    setDelArm(null)
    if (target && !(await offerSave(target))) return
    const rest = tools.filter((t) => t.id !== id)
    // 移除資源計數器：計分表連動的列會變成「資源已不存在」，改手動輸入
    if (target?.kind === 'resource') clearResourceSnapshot()
    if (rest.length === 0) {
      setTools([])
      onExitToGrid()
      return
    }
    setTools(rest)
    if (activeId === id) setActiveId(rest[0].id)
  }

  async function leaveAll() {
    for (const t of tools) {
      if (!(await offerSave(t))) return
    }
    onExitToGrid()
  }

  // 外層（返回鍵、點視窗外面）關閉前的檢查：每個還沒儲存的工具都問一次
  useEffect(() => {
    if (!guardRef) return
    guardRef.current = async () => {
      for (const t of tools) {
        if (!(await offerSave(t))) return false
      }
      return true
    }
    return () => {
      guardRef.current = null
    }
  })
  // 返回鍵（手機）：和 × 一樣，最裡面一層先退；沒有才讓外層關閉整個視窗
  useEffect(() => {
    if (!innerRef) return
    innerRef.current = () => {
      if (runInnerBack(backStack)) return true
      if (menuOpen) {
        setMenuOpen(false)
        return true
      }
      if (historyOpen) {
        closeHistory()
        return true
      }
      // 設定頁：返回鍵＝上一步（回玩家頁、回工作畫面，或回九格）
      if (setup) {
        goPrev()
        return true
      }
      return false
    }
    return () => {
      innerRef.current = null
    }
  })

  function handleX() {
    // 最裡面一層（骰面編輯、歷史工具的編輯）先退一層
    if (runInnerBack(backStack)) return
    // 「…」設定畫面：× 回到工作畫面
    if (menuOpen) {
      setMenuOpen(false)
      return
    }
    // 歷史工具：× 回到上一個畫面
    if (historyOpen) {
      closeHistory()
      return
    }
    // 重新設定骰子時按 ×：只有骰子一個工具就離開小工具（其他情況回工作畫面）
    if (setup && redoDiceId !== null) {
      setRedoDiceId(null)
      setQueue([])
      if (tools.length === 1) void leaveAll()
      return
    }
    if (setup) {
      exitSetup()
      return
    }
    // 骰子工作畫面（只有骰子）：× 回到骰子設定頁
    if (tools.length === 1 && tools[0].kind === 'dice' && tools[0].dice) {
      setRedoDiceId(tools[0].id)
      setStepDone(0)
      setBatchTools(1)
      setHadPlayersPage(false)
      setForcePlayers(false)
      setQueue(['dice'])
      return
    }
    if (tools.length === 0) {
      onExitToGrid()
      return
    }
    if (confirm === 'exit') {
      void leaveAll()
      return
    }
    armConfirm('exit')
  }

  roomRef.current = room
  // 玩家名單（人數＋名字）的簽名：建房時記下來，之後不一樣就代表名單改過了
  const playersSig = JSON.stringify(players.map((n) => n.trim()))

  // 標題列 QR 圖示：第一次按建房（用目前的玩家名單），之後只是重新顯示 QR Code
  async function openRoom() {
    if (room) {
      setQrOpen(true)
      return
    }
    if (roomBusy.current) return
    roomBusy.current = true
    const res = await createToolRoom(game?.label || '小工具', players.map((n) => n.trim()))
    roomBusy.current = false
    if ('error' in res) {
      await showNotice(res.error)
      return
    }
    setRoom({ ...res, sig: playersSig })
    setQrOpen(true)
  }

  // 房主改了玩家人數或名字：停手 1.5 秒後結束舊房間、用新名單建一間新的（新連結與 QR Code，舊的失效、已入座的人要重新掃）
  async function rebuildRoom() {
    const old = roomRef.current
    if (!old || roomBusy.current) return
    roomBusy.current = true
    const names = players.map((n) => n.trim())
    await closeToolRoom(old.id)
    const res = await createToolRoom(game?.label || '小工具', names)
    roomBusy.current = false
    if ('error' in res) {
      setRoom(null)
      setQrOpen(false)
      await showNotice('玩家名單改了，但重建房間失敗：' + res.error + '。舊房間已結束，請再按一次 QR 圖示重新建立。')
      return
    }
    setRoom({ ...res, sig: JSON.stringify(names) })
  }
  const rebuildRef = useRef(rebuildRoom)
  rebuildRef.current = rebuildRoom
  useEffect(() => {
    if (!room || room.sig === playersSig) return
    const t = window.setTimeout(() => void rebuildRef.current(), 1500)
    return () => window.clearTimeout(t)
  }, [room, playersSig])

  // 可以加的工具：還沒加過、也沒排隊的
  const addable = WS_KINDS.filter((k) => !tools.some((t) => t.kind === k) && !queue.includes(k))

  function togglePlusMenu() {
    if (plusMenu) {
      setPlusMenu(null)
      return
    }
    const rect = plusRef.current?.getBoundingClientRect()
    if (!rect) return
    const width = 168
    const left = Math.max(8, Math.min(rect.right - width, window.innerWidth - width - 8))
    setPlusMenu({ left, top: rect.bottom + 6 })
  }

  function addKind(k: WsKind) {
    setPlusMenu(null)
    setMenuOpen(false)
    setQueue((cur) => [...cur, k])
    if (setup) setBatchTools((n) => n + 1)
    else {
      setStepDone(0)
      setBatchTools(1)
    }
  }

  const needsPlayersPage = setup && WS_INFO[kind].needsPlayers && (!playersConfirmed || kind === 'ladder' || forcePlayers)
  const totalPages = stepDone + remainingPages(queue, playersConfirmed && !forcePlayers)
  const pageLabel =
    needsPlayersPage || kind === 'ladder' ? '設定玩家' : kind === 'dice' ? '設定骰子' : kind === 'timer' ? '設定計時' : formStage
  const stepText = totalPages > 1 ? `第 ${stepDone + 1}／${totalPages} 步・${pageLabel}` : pageLabel
  // 歷史工具（時鐘）：設定時只在「選表單」那一頁出現
  const showHistory =
    canVip &&
    (!setup ||
    (!needsPlayersPage && (kind === 'dice' || kind === 'timer' || ((kind === 'resource' || kind === 'score') && (formStage === '選表單' || formStage === '新增表單')))))
  const hasPlayerTool = tools.some((t) => WS_INFO[t.kind].needsPlayers)
  const ap = Math.max(0, Math.min(activePlayer, players.length - 1))
  const turnValid = turnOrder !== null && turnOrder.length === players.length && [...turnOrder].sort((x, y) => x - y).every((v, i) => v === i)
  const turnList: number[] = turnValid && turnOrder ? turnOrder : players.map((_, i) => i)
  // 畫面顯示順序（規則 70）：目前被點選／輪到的玩家置頂，接著是他的下一順位、再下一順位（環狀）。
  // 沒設順位就照玩家 N 編號；只換顯示順序，資料仍依玩家位置存
  const apAt = turnList.indexOf(ap)
  const viewList: number[] = apAt > 0 ? [...turnList.slice(apAt), ...turnList.slice(0, apAt)] : turnList
  const moveTurn = (k: number, d: -1 | 1) => {
    const to = k + d
    if (to < 0 || to >= turnList.length) return
    const next = turnList.slice()
    ;[next[k], next[to]] = [next[to], next[k]]
    setTurnOrder(next)
  }
  const resTool = tools.find((t) => t.kind === 'resource' && t.tpl) ?? null

  // 房間數字同步：房間換了（第一次建或重建）就把「已送過」的紀錄作廢，之後從和起始值有差異的格子送起
  const roomId = room?.id ?? null
  useEffect(() => {
    pushedRef.current = new Map()
  }, [roomId])

  // 房主的數字有變 → 停手 0.3 秒後，只把和房間不一樣的格子送上去（reset、改名單後也一樣處理）
  useEffect(() => {
    if (!roomId || !resTool?.tpl) return
    const rows = resTool.tpl.rows.filter((r) => r.kind === 'count')
    const timer = window.setTimeout(() => {
      resValues.forEach((vals, seat) => {
        for (const r of rows) {
          const v = vals?.[r.id]
          if (typeof v !== 'number') continue
          const key = `${seat}|${r.id}`
          if (v === (pushedRef.current.get(key) ?? r.init)) continue
          pushedRef.current.set(key, v)
          // 沒送成功就記成 NaN，下次數字有變動時會再送一次
          void setToolRoomValue(roomId, seat, 'res', r.id, v).then((ok) => {
            if (!ok) pushedRef.current.set(key, Number.NaN)
          })
        }
      })
    }, 300)
    return () => window.clearTimeout(timer)
  }, [roomId, resValues, resTool])

  // 終局算分：開始後，房主計分表有填過的格子才送上房間（取自資源的連動列兩邊各自換算，不送）
  const scoreTool = tools.find((t) => t.kind === 'score' && t.tpl) ?? null
  useEffect(() => {
    if (!roomId || !finalOn || !scoreTool?.tpl) return
    const rows = scoreTool.tpl.rows.filter((r) => r.kind !== 'hold')
    const timer = window.setTimeout(() => {
      scoreValues.forEach((vals, seat) => {
        for (const r of rows) {
          const v = vals?.[r.id]
          if (typeof v !== 'number') continue
          if (liveAmount(r, seat).state === 'ok') continue
          const key = `s|${seat}|${r.id}`
          if (v === pushedRef.current.get(key)) continue
          pushedRef.current.set(key, v)
          void setToolRoomValue(roomId, seat, 'score', r.id, v).then((ok) => {
            if (!ok) pushedRef.current.set(key, Number.NaN)
          })
        }
      })
    }, 300)
    return () => window.clearTimeout(timer)
  }, [roomId, finalOn, scoreValues, scoreTool])

  // 房主把資源列的定義（名稱、圖示、起始值）寫進房間，掃碼的人才有表格可以顯示
  const diceTool = tools.find((t) => t.kind === 'dice' && t.dice) ?? null
  const roomTools: ToolRoomTool[] = []
  if (resTool?.tpl) {
    roomTools.push({
      key: 'res',
      kind: 'resource',
      title: resTool.tpl.title,
      rows: resTool.tpl.rows
        .filter((r) => r.kind === 'count')
        .slice(0, 40)
        .map((r) => ({ id: r.id, name: r.name, icon: r.icon, init: r.init })),
    })
  }
  if (scoreTool?.tpl) {
    roomTools.push({
      key: 'score',
      kind: 'score',
      title: scoreTool.tpl.title,
      final: finalOn,
      rows: scoreTool.tpl.rows
        .filter((r) => r.kind !== 'hold')
        .slice(0, 40)
        .map((r) => ({
          id: r.id,
          name: r.name,
          icon: r.icon,
          sign: r.sign,
          mult: r.mult,
          ...(r.from ? { from: r.from, per: r.per ?? 1 } : {}),
        })),
    })
  }
  if (diceTool?.dice) {
    // 多組骰子用各組的骰面；只有「幾面骰」的單純設定就用 d 幾的標準骰面
    const gs = groupsOfConfig(diceTool.dice)
    roomTools.push({
      key: 'dice',
      kind: 'dice',
      groups:
        gs.length > 0
          ? gs.map((g) => ({
              id: g.id,
              name: g.name,
              icon: g.icon ?? '🎲',
              faces: g.faces.map((x) => ({ label: x.label, qty: x.qty })),
            }))
          : [{ id: 'd', name: `d${diceTool.dice.sides}`, icon: '🎲', faces: diceTemplate(diceTool.dice.sides) }],
    })
  }
  const roomCfg: ToolRoomConfig = { v: 1, tools: roomTools }
  const roomCfgJson = JSON.stringify(roomCfg)
  useEffect(() => {
    if (!roomId) return
    const timer = window.setTimeout(() => {
      void setToolRoomConfig(roomId, JSON.parse(roomCfgJson) as ToolRoomConfig)
    }, 400)
    return () => window.clearTimeout(timer)
  }, [roomId, roomCfgJson])
  // 連續設定時，最後一頁顯示「開始」
  const nextLabel = queue.length === 1 && batchTools > 1 ? '開始' : '下一步'

  const redoTool = redoDiceId !== null ? tools.find((x) => x.id === redoDiceId) : undefined
  const redoSeed =
    redoTool && redoTool.dice
      ? { id: null, title: '', customName: '', shared: false, groups: groupsOfConfig(redoTool.dice) }
      : undefined

  function renderSetup() {
    if (!setup) return null
    if (needsPlayersPage) {
      return (
        <div className="tw-setup-body">
          <HelpNote
            text={kind === 'ladder' ? '爬梯子用這份玩家名單。' : '先設定玩家（人數與名字只用在這次，不會儲存），之後加入的工具都沿用這份名單。'}
          />
          <PlayersSetup names={players} onChange={setPlayers} showNote={false} />
          <div className="tw-navbar">
            <button type="button" className="gt-secondary" onClick={goPrev}>
              ‹ 上一步
            </button>
            <button
              type="button"
              className="gt-primary"
              onClick={() => {
                setPlayersConfirmed(true)
                if (kind === 'ladder') {
                  finish({ kind, tpl: null, dice: null })
                } else {
                  setForcePlayers(false)
                  setHadPlayersPage(true)
                  setStepDone((n) => n + 1)
                }
              }}
            >
              {nextLabel}
            </button>
          </div>
        </div>
      )
    }
    if (kind === 'resource' || kind === 'score') {
      return (
        <ScoreSheetTool
          key={kind}
          tool={kind}
          pickLabel={nextLabel}
          onPick={(tpl) => finish({ kind, tpl, dice: null })}
          onExit={goPrev}
          onStage={setFormStage}
          gameBgg={game?.key ?? null}
          gameName={game?.label ?? ''}
          compact
          backStack={backStack}
        />
      )
    }
    if (kind === 'timer') {
      return (
        <TimerSetup
          key="timer"
          askSave
          nextLabel={nextLabel}
          onPrev={goPrev}
          onDirty={markTimerDirty}
          backStack={backStack}
          gameBgg={game?.key ?? null}
          gameName={game?.label ?? ''}
          onNext={(cfg) => finish({ kind, tpl: null, dice: null, timer: cfg, saved: true })}
        />
      )
    }
    if (kind === 'dice') {
      return (
        <DiceSetup
          key={redoDiceId ?? 'dice'}
          askSave
          nextLabel={nextLabel}
          inject={diceInject}
          seed={redoSeed}
          gameBgg={game?.key ?? null}
          gameName={game?.label ?? ''}
          backStack={backStack}
          // 上一步一律在左下角、下一步一律在右下角
          onPrev={goPrev}
          onNext={(cfg) => {
            if (redoDiceId !== null) {
              // 重新設定：換掉原本那個骰子工具，不新增
              const id = redoDiceId
              setTools((cur) => cur.map((x) => (x.id === id ? { ...x, dice: cfg, saved: true } : x)))
              setActiveId(id)
              setRedoDiceId(null)
              setQueue([])
              return
            }
            finish({ kind, tpl: null, dice: cfg, saved: true })
          }}
        />
      )
    }
    return null
  }

  const activeTool = tools.find((t) => t.id === activeId) ?? null

  const bang =
    noteList.length > 0 ? (
      <button
        type="button"
        className={`tw-info${helpOpen ? ' on' : ''}`}
        aria-label="說明"
        aria-expanded={helpOpen}
        onClick={() => setHelpOpen((v) => !v)}
      >
        !
      </button>
    ) : null

  return (
    <>
      <div className="gt-head tw-head ui-stog-host" data-kind={setup ? kind : undefined}>
        <span className="gt-title tw-title2">
          <span className="tw-t1">
            {setup ? (
              <>
                <KindIcon kind={kind} /> {WS_INFO[kind].name}
              </>
            ) : (
              <>
                🧰 小工具
                {bang}
              </>
            )}
          </span>
          {setup && (
            <span className="tw-t2">
              {stepText}
              {bang}
            </span>
          )}
        </span>
        <span className="gt-head-actions">
          {canVip && !setup && tools.length > 0 && !historyOpen && (
            <button
              type="button"
              className={`gt-plus${room ? ' on' : ''}`}
              aria-label="QR Code 邀請朋友加入"
              title="QR Code 邀請朋友加入"
              onClick={() => void openRoom()}
            >
              <svg width="1.2em" height="1.2em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinejoin="round" aria-hidden="true">
                <rect x="3" y="3" width="7" height="7" />
                <rect x="14" y="3" width="7" height="7" />
                <rect x="3" y="14" width="7" height="7" />
                <path d="M14 14h3v3h-3zM20 14v3M14 20h3M20 20h1" />
              </svg>
            </button>
          )}
          {showHistory && (
          <button
            type="button"
            className="gt-plus"
            aria-label="歷史工具"
            aria-expanded={historyOpen}
            title="歷史工具"
            onClick={() => (historyOpen ? closeHistory() : setHistoryOpen(true))}
          >
            <svg width="1.2em" height="1.2em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="9" />
              <path d="M12 7v5l3 2" />
            </svg>
          </button>
          )}
          {canVip && !setup && addable.length > 0 && (
            <button
              ref={plusRef}
              type="button"
              className="gt-plus"
              aria-label="加入其他工具"
              aria-expanded={plusMenu !== null}
              title="加入其他工具"
              onClick={togglePlusMenu}
            >
              <ToolPlusIcon />
            </button>
          )}
          {onToggleFull && (
            <button
              type="button"
              className="gt-plus"
              aria-label={full ? '縮小視窗' : '全螢幕'}
              aria-pressed={full}
              title={full ? '縮小視窗' : '全螢幕'}
              onClick={onToggleFull}
            >
              <svg width="1.2em" height="1.2em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                {full ? <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" /> : <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />}
              </svg>
            </button>
          )}
          {!setup && tools.length > 0 && !historyOpen && (
            <button
              type="button"
              className={`gt-plus${menuOpen ? ' on' : ''}`}
              aria-label={menuOpen ? '回到工具' : '工具與玩家設定'}
              aria-expanded={menuOpen}
              title={menuOpen ? '回到工具' : '工具與玩家設定'}
              onClick={() => setMenuOpen((v) => !v)}
            >
              <svg width="1.2em" height="1.2em" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <circle cx="5" cy="12" r="1.8" />
                <circle cx="12" cy="12" r="1.8" />
                <circle cx="19" cy="12" r="1.8" />
              </svg>
            </button>
          )}
          <button
            type="button"
            className="gt-close ui-desktop-close"
            aria-label={setup ? '取消設定' : '回到小工具'}
            onClick={handleX}
          >
            ×
          </button>
        </span>
      </div>

      <div className="gt-body gt-body-sheet tw-body">
        <div className="tw-root">
          {helpOpen && noteList.length > 0 && (
            <div className="tw-help-panel" role="note">
              {noteList.map((text, i) => (
                <p key={i}>{text}</p>
              ))}
            </div>
          )}
          {games && games.length > 0 && showHistory && (setup || historyOpen) && (
            <div style={{ display: 'grid', gridTemplateColumns: game ? '1fr auto' : '1fr', gap: 8, alignItems: 'start', margin: '0 0 8px' }}>
              <GameSheetPicker
                games={games}
                title="設定遊戲"
                placeholder={game ? game.label : '設定遊戲（選填）：顯示這款的歷史設定'}
                onPick={(key) => {
                  const g = games.find((x) => x.key === key)
                  setGame(g ? { key: g.key, label: g.label } : null)
                }}
              />
              {game && (
                <button type="button" className="gt-secondary" aria-label="清除遊戲" onClick={() => setGame(null)}>
                  ×
                </button>
              )}
            </div>
          )}
          {historyOpen && (
            <ToolHistory
              kind={(setup ? kind : activeTool?.kind) ?? kind}
              backStack={backStack}
              ownBack={false}
              gameBgg={game?.key ?? null}
              gameName={game?.label ?? ''}
              onApply={applyHistory}
              onClose={closeHistory}
            />
          )}
          {setup && (
            <HelpScope api={helpApi}>
              <div className="tw-setup" style={historyOpen ? { display: 'none' } : undefined}>
                {tools.length > 0 && (
                  <div className="tw-setup-tip">
                    <HelpNote text="要先設定好這個工具，按「下一步」才會加進來；已經填好的數字不會變。" />
                  </div>
                )}
                {renderSetup()}
              </div>
            </HelpScope>
          )}

          {tools.length > 0 && (
            <div className="tw-work" style={setup || historyOpen ? { display: 'none' } : undefined}>
              {/* 右上「…」的設定畫面：目前的工具（✕ 移除）與玩家名單 */}
              {menuOpen && (
                <div className="tw-menu">
                  <p className="tw-menu-tip">目前的工具（按 ✕ 移除，再按一次確認）</p>
                  <ul className="tw-menu-tools">
                    {tools.map((t) => {
                      // 只有骰子一個工具時不放「✕」：按上面的 × 就回骰子設定頁
                      const locked = t.kind === 'dice' && tools.length === 1
                      const armed = delArm === t.id
                      return (
                        <li key={t.id} data-kind={t.kind}>
                          <span className="tw-menu-name">
                            <KindIcon kind={t.kind} /> {WS_INFO[t.kind].name}
                          </span>
                          {!locked && (
                            <button
                              type="button"
                              className={`tw-menu-x${armed ? ' danger' : ''}`}
                              aria-label={`移除${WS_INFO[t.kind].name}`}
                              onClick={() => (armed ? void removeTool(t.id) : armDel(t.id))}
                            >
                              {armed ? '再按一次移除' : '✕'}
                            </button>
                          )}
                        </li>
                      )
                    })}
                  </ul>
                  {hasPlayerTool && (
                    <>
                      <p className="tw-menu-tip">玩家（人數與名字只用在這次）</p>
                      {room && <p className="tw-menu-tip">已建立 QR 房間：人數或名字改了會自動重建房間，舊 QR Code 失效、已入座的人要重新掃。</p>}
                      <HelpScope api={helpApi}>
                        <PlayersSetup names={players} onChange={setPlayers} />
                      </HelpScope>
                      {tools.some((t) => t.kind === 'timer') && players.length > 1 && (
                        <>
                          <p className="tw-menu-tip">計時器輪替順序（預設照玩家順序，可上下調整）</p>
                          <ul className="tw-menu-tools">
                            {turnList.map((p, k) => (
                              <li key={p} data-kind="timer">
                                <span className="tw-menu-name">
                                  {k + 1}　{players[p]?.trim() || `玩家${p + 1}`}
                                </span>
                                <span style={{ display: 'flex', gap: 6 }}>
                                  <button type="button" className="tw-menu-x" aria-label="往前" disabled={k === 0} onClick={() => moveTurn(k, -1)}>
                                    ↑
                                  </button>
                                  <button
                                    type="button"
                                    className="tw-menu-x"
                                    aria-label="往後"
                                    disabled={k === turnList.length - 1}
                                    onClick={() => moveTurn(k, 1)}
                                  >
                                    ↓
                                  </button>
                                </span>
                              </li>
                            ))}
                          </ul>
                        </>
                      )}
                    </>
                  )}
                </div>
              )}

              <div className="tw-main" style={menuOpen ? { display: 'none' } : undefined}>
                {hasPlayerTool && (
                  <div className="tw-strip">
                    {viewList.map((p) => {
                      const name = players[p] ?? ''
                      return (
                      <button
                        key={p}
                        type="button"
                        className={`tw-pcard${p === ap ? ' on' : ''}`}
                        onClick={() => {
                          // 目前是計分表：只換被選的玩家（計分表不再有自己的玩家膠囊）
                          const cur = tools.find((x) => x.id === activeId)
                          if (cur && cur.kind === 'score') {
                            setActivePlayer(p)
                            return
                          }
                          // 有資源計數器就跳到那位玩家的資源；其他工具只是看名單
                          if (!resTool) return
                          setActiveId(resTool.id)
                          setActivePlayer(p)
                          setConfirm(null)
                        }}
                      >
                        <b>{name.trim() || `玩家${p + 1}`}</b>
                        {seatTaken.includes(p) && <i className="tr-dot" aria-label="已入座" />}
                        {resTool?.tpl && (
                          <span className="tw-pres">
                            {resTool.tpl.rows
                              .filter((r) => r.kind === 'count')
                              .slice(0, 3)
                              .map((r) => (
                                <span key={r.id}>
                                  <IconView icon={r.icon} />
                                  {resValues[p]?.[r.id] ?? r.init}
                                </span>
                              ))}
                          </span>
                        )}
                      </button>
                      )
                    })}
                  </div>
                )}

                {/* 只有一個工具時不需要分頁 */}
                {tools.length > 1 && (
                  <div className="tw-tabs" role="tablist">
                    {tools.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        role="tab"
                        aria-selected={t.id === activeId}
                        aria-label={WS_INFO[t.kind].name}
                        data-kind={t.kind}
                        className={`tw-tab${t.id === activeId ? ' on' : ''}`}
                        onClick={() => {
                          setActiveId(t.id)
                          setConfirm(null)
                        }}
                      >
                        <KindIcon kind={t.kind} />
                        <span className="tw-tab-name">{WS_INFO[t.kind].short}</span>
                      </button>
                    ))}
                  </div>
                )}

                <div className="tw-panels">
                  {tools.map((t) => {
                    const show = !setup && !menuOpen && t.id === activeId
                    const body = (
                      <>
                        {t.kind === 'score' && t.tpl && room && (
                          <div className="tw-final">
                            <span>{finalOn ? '終局算分中：掃碼的人可以填自己的分數' : '想讓掃碼的人填自己的分數？'}</span>
                            <button type="button" className="tw-final-btn" onClick={() => setFinalOn((v) => !v)}>
                              {finalOn ? '結束同步' : '開始終局算分'}
                            </button>
                          </div>
                        )}
                        {(t.kind === 'resource' || t.kind === 'score') && t.tpl && (
                          <PlayView
                            tpl={t.tpl}
                            runKey={t.id}
                            names={players}
                            onNames={setPlayers}
                            active={show}
                            player={ap}
                            onPlayer={setActivePlayer}
                            onValues={t.kind === 'resource' ? setResValues : setScoreValues}
                            remoteRef={t.kind === 'resource' ? remoteRef : scoreRemoteRef}
                          />
                        )}
                        {t.kind === 'dice' && t.dice && (
                          <div className="tw-plain">
                            <DiceTool config={t.dice} history={history} onRecord={record} onRolled={sendRoll} />
                            {room && <ToolRoomRolls roomId={room.id} />}
                          </div>
                        )}
                        {t.kind === 'timer' && t.timer && (
                          <div className="tw-plain">
                            <TimerTool config={t.timer} names={players} order={turnValid ? turnList : undefined} onTurn={setActivePlayer} />
                          </div>
                        )}
                        {t.kind === 'ladder' && (
                          <div className="tw-plain">
                            <LadderTool key={players.length} names={players} />
                          </div>
                        )}
                      </>
                    )
                    return (
                      <div key={t.id} className="tw-panel" style={t.id === activeId ? undefined : { display: 'none' }}>
                        {show ? <HelpScope api={helpApi}>{body}</HelpScope> : <HelpBlock>{body}</HelpBlock>}
                      </div>
                    )
                  })}
                </div>

                {confirm === 'exit' && (
                  <div className="tw-foot">
                    <span className="gt-hint">再按一次 × 離開，會清掉這些工具的數字</span>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {qrOpen && room && <ToolRoomQr token={room.token} onClose={() => setQrOpen(false)} />}

      {plusMenu &&
        createPortal(
          <div className="gt-root gt-menu-backdrop gt-plus-backdrop" onClick={() => setPlusMenu(null)}>
            <div
              className="gt-menu"
              role="menu"
              style={{ left: plusMenu.left, top: plusMenu.top }}
              onClick={(event) => event.stopPropagation()}
            >
              {addable.map((k) => (
                <button key={k} type="button" role="menuitem" className="gt-menu-item" onClick={() => addKind(k)}>
                  <KindIcon kind={k} />
                  <span>{WS_INFO[k].name}</span>
                </button>
              ))}
            </div>
          </div>,
          document.body,
        )}
    </>
  )
}
