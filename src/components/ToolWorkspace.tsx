import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import ScoreSheetTool, { PlayView } from './ScoreSheetTool'
import DiceTool, { loadDice } from './DiceTool'
import DiceEditor from './DiceEditor'
import LadderTool, { LadderIcon } from './LadderTool'
import PlayersSetup from './PlayersSetup'
import ToolHistory from './ToolHistory'
import { HelpBlock, HelpNote, HelpScope, type HelpApi } from './HelpNote'
import { clearResourceSnapshot, toolOf, type SheetTemplate } from '../lib/scoreSheet'
import { MAX_DICE_GROUPS, diceSummaryText, diceTemplate, faceTotal, newDiceGroup, type DiceGroup } from '../lib/gameTable'
import {
  WS_INFO,
  WS_KINDS,
  defaultNames,
  newToolId,
  type DiceConfig,
  type WsKind,
} from '../lib/toolWorkspace'
import '../styles/game-table.css'
import '../styles/tool-workspace.css'

// 小工具工作區：進來先設定工具、按「下一步」才進工作畫面；工作畫面用分頁放所有已加入的工具。
// 右上「＋」＝再加一個工具（先設定、按下一步才加進來，已有的數字不動）；每個工具都可以移除（按兩次確認）。
// 玩家名單共用：第一個需要玩家的工具設定一次，後面的工具沿用。

type Tool = {
  id: string
  kind: WsKind
  tpl: SheetTemplate | null
  dice: DiceConfig | null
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

/* ───────────── 擲骰設定頁 ───────────── */

// 新增聚會精靈也會用這個設定頁（NewGatheringWizard）
export function DiceSetup({ onNext }: { onNext: (cfg: DiceConfig) => void }) {
  const saved = loadDice()
  // 每一組骰子各自設定顆數與骰面（最多 MAX_DICE_GROUPS 組）；快速選 d4～d20 或自訂骰面
  const [groups, setGroups] = useState<DiceGroup[]>(() => [
    { ...newDiceGroup(), count: saved.count, faces: diceTemplate(saved.sides) },
  ])
  const [editingId, setEditingId] = useState<string | null>(null)
  const [fresh, setFresh] = useState(false)
  const editing = groups.find((g) => g.id === editingId) ?? null

  function nameOf(g: DiceGroup): string {
    if (g.name.trim()) return g.name.trim()
    return g.faces.every((f) => /^\d+$/.test(f.label) && f.qty === 1) ? `d${g.faces.length}` : '自訂骰'
  }

  function addGroup() {
    const g = newDiceGroup()
    setGroups((cur) => [...cur, g])
    setEditingId(g.id)
    setFresh(true)
  }

  if (editing) {
    return (
      <div className="tw-setup-body">
        <div className="gtb-root gtb-root tw-dice-editor">
          <DiceEditor
            initial={editing}
            onSave={(g) => {
              setGroups((cur) => cur.map((x) => (x.id === g.id ? g : x)))
              setEditingId(null)
              setFresh(false)
            }}
            onCancel={() => {
              if (fresh) setGroups((cur) => cur.filter((x) => x.id !== editing.id))
              setEditingId(null)
              setFresh(false)
            }}
          />
        </div>
      </div>
    )
  }

  return (
    <div className="tw-setup-body">
      <HelpNote text={`最多 ${MAX_DICE_GROUPS} 組骰子，每組各自設定顆數與骰面（例如 A 骰 2 顆＋B 骰 1 顆）。點「編輯」可選 d4～d20 或自訂骰面符號。`} />
      <ul className="tw-note" style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 8 }}>
        {groups.map((g) => (
          <li key={g.id} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ flex: 1, minWidth: 0 }}>
              <b>{nameOf(g)}</b> × {g.count} 顆
              <span className="gt-hint" style={{ display: 'block' }}>
                骰面：{diceSummaryText(g)}
              </span>
            </span>
            <button type="button" className="gt-secondary" onClick={() => setEditingId(g.id)}>
              編輯
            </button>
            {groups.length > 1 && (
              <button
                type="button"
                className="gt-secondary"
                aria-label="刪除這組骰子"
                onClick={() => setGroups((cur) => cur.filter((x) => x.id !== g.id))}
              >
                ✕
              </button>
            )}
          </li>
        ))}
      </ul>
      <button type="button" className="gt-secondary" disabled={groups.length >= MAX_DICE_GROUPS} onClick={addGroup}>
        ＋ 新增一組骰子（{groups.length}／{MAX_DICE_GROUPS}）
      </button>

      <div className="gt-actions">
        <button
          type="button"
          className="gt-primary"
          disabled={groups.length === 0}
          onClick={() =>
            onNext({
              count: groups[0].count,
              sides: faceTotal(groups[0].faces),
              group: groups[0],
              groups,
            })
          }
        >
          下一步
        </button>
      </div>
    </div>
  )
}

/* ───────────── 工作區 ───────────── */

export default function ToolWorkspace({
  initialKind,
  onExitToGrid,
  full = false,
  onToggleFull,
}: {
  initialKind: WsKind
  onExitToGrid: () => void
  full?: boolean
  onToggleFull?: () => void
}) {
  const [tools, setTools] = useState<Tool[]>([])
  const [activeId, setActiveId] = useState<string | null>(null)
  const [players, setPlayers] = useState<string[]>(() => defaultNames(4))
  const [playersConfirmed, setPlayersConfirmed] = useState(false)
  const [playersOpen, setPlayersOpen] = useState(false)
  // 設定中的工具（排隊）：第一個就是目前的設定頁；空的就是工作畫面
  const [queue, setQueue] = useState<WsKind[]>([initialKind])
  const [stepDone, setStepDone] = useState(0)
  const [stepTotal, setStepTotal] = useState(1)
  const [history, setHistory] = useState<string[]>([])
  const [plusMenu, setPlusMenu] = useState<{ left: number; top: number } | null>(null)
  const [confirm, setConfirm] = useState<'del' | 'exit' | null>(null)
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [helpOpen, setHelpOpen] = useState(false)
  const [historyOpen, setHistoryOpen] = useState(false)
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

  useEffect(
    () => () => {
      if (confirmTimer.current !== null) window.clearTimeout(confirmTimer.current)
      clearResourceSnapshot()
    },
    [],
  )

  function armConfirm(what: 'del' | 'exit') {
    setConfirm(what)
    if (confirmTimer.current !== null) window.clearTimeout(confirmTimer.current)
    confirmTimer.current = window.setTimeout(() => setConfirm(null), 3000)
  }

  function record(text: string) {
    setHistory((cur) => [text, ...cur].slice(0, 5))
  }

  function finish(tool: Omit<Tool, 'id'>) {
    const id = newToolId()
    setTools((cur) => [...cur, { ...tool, id }])
    setActiveId(id)
    setQueue(queue.slice(1))
    if (queue.length <= 1) {
      setStepDone(0)
      setStepTotal(1)
    } else {
      setStepDone(stepDone + 1)
    }
  }

  // 從歷史工具套用：該種工具已經在工作區就換成這份表單（數字重填），否則新增一個
  function applyHistory(tpl: SheetTemplate) {
    const k: WsKind = toolOf(tpl)
    setHistoryOpen(false)
    setQueue([])
    setStepDone(0)
    setStepTotal(1)
    setPlayersConfirmed(true)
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
    setStepTotal(1)
    if (tools.length === 0) onExitToGrid()
  }

  function removeTool(id: string) {
    const target = tools.find((t) => t.id === id)
    const rest = tools.filter((t) => t.id !== id)
    // 移除資源計數器：計分表連動的列會變成「資源已不存在」，改手動輸入
    if (target?.kind === 'resource') clearResourceSnapshot()
    setConfirm(null)
    if (rest.length === 0) {
      setTools([])
      onExitToGrid()
      return
    }
    setTools(rest)
    if (activeId === id) setActiveId(rest[0].id)
  }

  function handleX() {
    if (setup) {
      cancelSetup()
      return
    }
    if (tools.length === 0) {
      onExitToGrid()
      return
    }
    if (confirm === 'exit') {
      onExitToGrid()
      return
    }
    armConfirm('exit')
  }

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
    setQueue((cur) => [...cur, k])
    if (setup) setStepTotal((n) => n + 1)
    else {
      setStepDone(0)
      setStepTotal(1)
    }
  }

  const title: ReactNode = setup ? (
    <>
      <KindIcon kind={kind} /> {WS_INFO[kind].name}
      {stepTotal > 1 ? `（第 ${stepDone + 1}／${stepTotal} 步）` : '（設定）'}
    </>
  ) : (
    '🧰 小工具'
  )

  const needsPlayersPage = setup && WS_INFO[kind].needsPlayers && (!playersConfirmed || kind === 'ladder')
  const hasPlayerTool = tools.some((t) => WS_INFO[t.kind].needsPlayers)
  // 連續設定時，最後一頁顯示「開始」
  const nextLabel = queue.length === 1 && stepTotal > 1 ? '開始' : '下一步'

  function renderSetup() {
    if (!setup) return null
    if (needsPlayersPage) {
      return (
        <div className="tw-setup-body">
          <HelpNote
            text={kind === 'ladder' ? '爬梯子用這份玩家名單。' : '先設定玩家（人數與名字只用在這次，不會儲存），之後加入的工具都沿用這份名單。'}
          />
          <PlayersSetup names={players} onChange={setPlayers} />
          <div className="gt-actions">
            <button
              type="button"
              className="gt-primary"
              onClick={() => {
                setPlayersConfirmed(true)
                if (kind === 'ladder') finish({ kind, tpl: null, dice: null })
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
          onExit={cancelSetup}
        />
      )
    }
    if (kind === 'dice') {
      return <DiceSetup key="dice" onNext={(cfg) => finish({ kind, tpl: null, dice: cfg })} />
    }
    return null
  }

  const activeTool = tools.find((t) => t.id === activeId) ?? null

  return (
    <>
      <div className="gt-head">
        <span className="gt-title">
          {title}
          {noteList.length > 0 && (
            <button
              type="button"
              className={`tw-info${helpOpen ? ' on' : ''}`}
              aria-label="說明"
              aria-expanded={helpOpen}
              onClick={() => setHelpOpen((v) => !v)}
            >
              !
            </button>
          )}
        </span>
        <span className="gt-head-actions">
          <button
            type="button"
            className="gt-plus"
            aria-label="歷史工具"
            aria-expanded={historyOpen}
            title="歷史工具"
            onClick={() => setHistoryOpen((v) => !v)}
          >
            <svg width="1.2em" height="1.2em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="9" />
              <path d="M12 7v5l3 2" />
            </svg>
          </button>
          {addable.length > 0 && (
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
          <button
            type="button"
            className="gt-close"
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
          {historyOpen && (
            <ToolHistory
              kind={(setup ? kind : activeTool?.kind) ?? kind}
              onApply={applyHistory}
              onClose={() => setHistoryOpen(false)}
            />
          )}
          {setup && (
            <HelpScope api={helpApi}>
              <div className="tw-setup" style={historyOpen ? { display: 'none' } : undefined}>
                {tools.length > 0 && (
                  <div className="tw-setup-tip">
                    <HelpNote text="要先設定好這個工具，按「下一步」才會加進來；已經填好的數字不會變。" />
                    <button type="button" className="ss-link" onClick={cancelSetup}>
                      ‹ 取消，回到工作畫面
                    </button>
                  </div>
                )}
                {renderSetup()}
              </div>
            </HelpScope>
          )}

          {tools.length > 0 && (
            <div className="tw-work" style={setup || historyOpen ? { display: 'none' } : undefined}>
              <div className="tw-side" role="tablist" aria-orientation="vertical">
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
                    <span className="tw-tab-ico">
                      <KindIcon kind={t.kind} />
                    </span>
                    <span className="tw-tab-name">{WS_INFO[t.kind].short}</span>
                  </button>
                ))}
                {hasPlayerTool && (
                  <button
                    type="button"
                    role="tab"
                    aria-selected={playersOpen}
                    aria-label="玩家名單"
                    className={`tw-tab tw-tab-players${playersOpen ? ' on' : ''}`}
                    onClick={() => setPlayersOpen((v) => !v)}
                  >
                    <span className="tw-tab-ico" aria-hidden="true">
                      👥
                    </span>
                    <span className="tw-tab-name">玩家 {players.length}</span>
                  </button>
                )}
              </div>

              <div className="tw-main">
                {playersOpen && hasPlayerTool && (
                  <div className="tw-players-panel">
                    <HelpScope api={helpApi}>
                      <PlayersSetup names={players} onChange={setPlayers} />
                    </HelpScope>
                  </div>
                )}

                <div className="tw-panels">
                  {tools.map((t) => {
                    const show = !setup && t.id === activeId
                    const body = (
                      <>
                        {(t.kind === 'resource' || t.kind === 'score') && t.tpl && (
                          <PlayView tpl={t.tpl} names={players} onNames={setPlayers} active={show} />
                        )}
                        {t.kind === 'dice' && t.dice && (
                          <div className="tw-plain">
                            <DiceTool config={t.dice} history={history} onRecord={record} />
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
                      <div key={t.id} className="tw-panel" style={show ? undefined : { display: 'none' }}>
                        {show ? <HelpScope api={helpApi}>{body}</HelpScope> : <HelpBlock>{body}</HelpBlock>}
                      </div>
                    )
                  })}
                </div>

                {activeTool && (
                  <div className="tw-foot">
                    <button
                      type="button"
                      className={`ss-link tw-remove${confirm === 'del' ? ' danger' : ''}`}
                      onClick={() => (confirm === 'del' ? removeTool(activeTool.id) : armConfirm('del'))}
                    >
                      {confirm === 'del'
                        ? `再按一次移除「${WS_INFO[activeTool.kind].name}」`
                        : `移除「${WS_INFO[activeTool.kind].name}」`}
                    </button>
                    {confirm === 'exit' && <span className="gt-hint">再按一次 × 離開，會清掉這些工具的數字</span>}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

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
