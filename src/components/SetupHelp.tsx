import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { supabase } from '../lib/supabase'
import { askConfirm } from '../lib/askConfirm'
import { useBackClose } from '../lib/useBackClose'
import { MAX_DICE_GROUPS, diceSummaryText, newDiceGroup, type DiceGroup, type Draft } from '../lib/gameTable'
import { newRowId, type SheetRow, type SheetTemplate } from '../lib/scoreSheet'
import { fromRow, useSetupLocks, type DraftRow, type SetupLock, type SetupTool } from '../lib/setupDraftSync'
import DiceEditor from './DiceEditor'
import { diceRowToGroup } from './DiceSetup'
import ToolHistory from './ToolHistory'
import SearchToggle from './SearchToggle'
import IconView from './IconView'
import '../styles/today-room.css'
import '../styles/game-invite.css'
import '../styles/setup-help.css'

// 成員協助設定（第 3 步）：已按「加入」的成員可以替這款遊戲設定資源、計分、骰子的內容。
// 規則：按「我來設定」才取鎖（同一個工具同時只有一個人能改）；編輯中每 60 秒續約，
// 5 分鐘沒動作鎖自動失效；標題、工具勾選、玩家名單只有管理者能改，這裡只唯讀顯示。
// 寫入走 game_setup_member_save，由資料庫檢查「有沒有持有未過期的鎖」。

const TOOL_NAME: Record<SetupTool, string> = { resource: '資源', score: '計分表', dice: '骰子' }
const HEARTBEAT_MS = 60000
const SAVE_DELAY = 800

type Work = Partial<{ resource: SheetRow[]; score: SheetRow[]; dice: DiceGroup[] }>

// 被別人鎖住時顯示的提示列；管理者畫面傳 onUnlock 就多一顆「解除鎖定」
export function LockBanner({ name, onUnlock }: { name: string; onUnlock?: () => void }) {
  return (
    <p className="sh-lockbar">
      <span>{name} 設定中，暫時不能修改</span>
      {onUnlock && (
        <button type="button" className="gtb-link" onClick={onUnlock}>
          解除鎖定
        </button>
      )}
    </p>
  )
}

function explain(message: string): string {
  if (message.includes('locked by other')) return '這一塊已經有人在設定了。'
  if (message.includes('lock not held')) return '你的鎖已經失效（太久沒動作），剛才的修改沒有存到。'
  if (message.includes('draft not found')) return '管理者已經開始這桌，不能再設定了。'
  if (message.includes('not allowed')) return '你還沒加入這款遊戲，不能協助設定。'
  if (message.includes('not signed in')) return '請先登入。'
  return '操作失敗，請稍後再試。'
}

export default function SetupHelp({
  gatheringId,
  game,
  renderRows,
  onClose,
}: {
  gatheringId: string
  game: { b: string; name: string }
  // 資源／計分的列編輯器由外層（GameTable）提供，這裡不重複寫一份
  renderRows: (kind: 'resource' | 'score', rows: SheetRow[], onChange: (rows: SheetRow[]) => void, resNames: string[]) => ReactNode
  onClose: () => void
}) {
  useBackClose(onClose)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [gone, setGone] = useState(false)
  const [loadError, setLoadError] = useState(false)
  const [work, setWork] = useState<Work>({})
  const [msg, setMsg] = useState('')
  const [diceEdit, setDiceEdit] = useState<DiceGroup | null>(null)
  // 歷史工具：只有取鎖編輯中才能開；history 是正在看哪一種工具的歷史
  const [history, setHistory] = useState<SetupTool | null>(null)
  const [query, setQuery] = useState('')
  const { locks, refresh } = useSetupLocks(gatheringId, game.b, true)
  const workRef = useRef<Work>({})
  workRef.current = work
  const timers = useRef<Partial<Record<SetupTool, number>>>({})

  // 草稿：打開時讀一次；管理者或別人改了就用 Realtime 更新（自己正在編輯的那塊不被蓋掉）
  useEffect(() => {
    let alive = true
    void supabase
      .from('game_setup_drafts')
      .select('*')
      .eq('gathering_id', gatheringId)
      .eq('bgg_name', game.b)
      .maybeSingle()
      .then((res) => {
        if (!alive) return
        if (res.error) {
          setLoadError(true)
          return
        }
        if (!res.data) {
          setGone(true)
          return
        }
        setDraft(fromRow(res.data as DraftRow, null))
      })
    const channel = supabase
      .channel(`setup-help-${gatheringId}-${game.b}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'game_setup_drafts', filter: `gathering_id=eq.${gatheringId}` },
        (payload) => {
          if (payload.eventType === 'DELETE') {
            const old = payload.old as { bgg_name?: string }
            if (!old.bgg_name || old.bgg_name === game.b) setGone(true)
            return
          }
          const row = payload.new as unknown as DraftRow
          if (row.bgg_name !== game.b) return
          const next = fromRow(row, null)
          if (next) setDraft(next)
        },
      )
      .subscribe()
    return () => {
      alive = false
      void supabase.removeChannel(channel)
    }
  }, [gatheringId, game.b])

  const unlock = useCallback(
    (tool: SetupTool | null) => supabase.rpc('game_setup_unlock', { p_gathering: gatheringId, p_bgg: game.b, p_tool: tool }),
    [gatheringId, game.b],
  )

  // 離開視窗（或這個畫面被卸載）時，放掉我持有的所有鎖
  useEffect(() => {
    return () => {
      for (const t of Object.values(timers.current)) if (t !== undefined) window.clearTimeout(t)
      if (Object.keys(workRef.current).length > 0) void unlock(null)
    }
  }, [unlock])

  function dropWork(tool: SetupTool) {
    setWork((cur) => {
      const next = { ...cur }
      delete next[tool]
      return next
    })
  }

  async function save(tool: SetupTool, data: unknown): Promise<boolean> {
    const res = await supabase.rpc('game_setup_member_save', {
      p_gathering: gatheringId,
      p_bgg: game.b,
      p_tool: tool,
      p_data: data,
    })
    if (res.error) {
      setMsg(explain(res.error.message))
      dropWork(tool)
      void refresh()
      return false
    }
    return true
  }

  // 編輯中續約：每 60 秒重新取一次自己的鎖；失敗（被別人搶走、過期）就退出編輯
  useEffect(() => {
    const timer = window.setInterval(() => {
      for (const tool of Object.keys(workRef.current) as SetupTool[]) {
        void supabase
          .rpc('game_setup_lock', { p_gathering: gatheringId, p_bgg: game.b, p_tool: tool })
          .then((res) => {
            if (!res.error) return
            setMsg(explain(res.error.message))
            dropWork(tool)
            void refresh()
          })
      }
    }, HEARTBEAT_MS)
    return () => window.clearInterval(timer)
  }, [gatheringId, game.b, refresh])

  async function take(tool: SetupTool) {
    if (!draft) return
    setMsg('')
    const res = await supabase.rpc('game_setup_lock', { p_gathering: gatheringId, p_bgg: game.b, p_tool: tool })
    if (res.error) {
      setMsg(explain(res.error.message))
      void refresh()
      return
    }
    const start = tool === 'resource' ? draft.resRows : tool === 'score' ? draft.scoreRows : draft.dice ?? []
    setWork((cur) => ({ ...cur, [tool]: start }))
    void refresh()
  }

  function edit(tool: SetupTool, data: SheetRow[] | DiceGroup[]) {
    setWork((cur) => ({ ...cur, [tool]: data }))
    const old = timers.current[tool]
    if (old !== undefined) window.clearTimeout(old)
    timers.current[tool] = window.setTimeout(() => {
      timers.current[tool] = undefined
      void save(tool, data)
    }, SAVE_DELAY)
  }

  async function finish(tool: SetupTool) {
    const pending = timers.current[tool]
    if (pending !== undefined) {
      window.clearTimeout(pending)
      timers.current[tool] = undefined
    }
    const latest = workRef.current[tool]
    if (latest !== undefined) {
      const ok = await save(tool, latest)
      if (!ok) return
    }
    dropWork(tool)
    setDiceEdit(null)
    await unlock(tool)
    void refresh()
  }

  // 從歷史工具套用：資源、計分表整份取代（已有內容先問）；骰子加在目前骰子後面，最多 MAX_DICE_GROUPS 組
  async function applyHistory(tool: SetupTool, tpl: SheetTemplate) {
    setHistory(null)
    if (work[tool] === undefined) {
      setMsg('你的鎖已經失效，請重新按「我來設定」。')
      return
    }
    if (tool === 'dice') {
      const add = (tpl.diceRows ?? []).map(diceRowToGroup)
      const cur = work.dice ?? []
      const next = [...cur, ...add].slice(0, MAX_DICE_GROUPS)
      if (next.length < cur.length + add.length) setMsg(`骰子最多 ${MAX_DICE_GROUPS} 組，多的沒有加進來。`)
      edit('dice', next)
      return
    }
    const cur = work[tool] ?? []
    if (cur.length > 0) {
      const ok = await askConfirm('目前已經有設定內容，套用後會整份取代。要繼續嗎？', {
        confirmText: '取代',
        cancelText: '取消',
        danger: true,
      })
      if (!ok) return
    }
    const rows: SheetRow[] = tpl.rows.map((r): SheetRow => ({ ...r, id: newRowId(), kind: tool === 'resource' ? 'count' : 'score' }))
    edit(tool, rows)
  }

  function rowsOf(tool: 'resource' | 'score'): SheetRow[] {
    return work[tool] ?? (tool === 'resource' ? draft?.resRows : draft?.scoreRows) ?? []
  }

  function block(tool: SetupTool, content: (editing: boolean) => ReactNode) {
    const lock: SetupLock | undefined = locks.find((l) => l.tool === tool)
    const editing = work[tool] !== undefined
    const other = Boolean(lock && !lock.mine)
    return (
      <section className="sh-block" key={tool}>
        <div className="sh-blockhead">
          <p className="gtb-sub">{TOOL_NAME[tool]}</p>
          {editing ? (
            <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <button
                type="button"
                className="gtb-link"
                aria-label="歷史工具"
                onClick={() => {
                  setDiceEdit(null)
                  setQuery('')
                  setHistory(tool)
                }}
              >
                <svg width="1.2em" height="1.2em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <circle cx="12" cy="12" r="9" />
                  <path d="M12 7v5l3 2" />
                </svg>
              </button>
              <button type="button" className="gtb-btn main" onClick={() => void finish(tool)}>
                完成
              </button>
            </span>
          ) : (
            <button type="button" className="gtb-btn" disabled={other} onClick={() => void take(tool)}>
              我來設定
            </button>
          )}
        </div>
        {lock && !lock.mine && <LockBanner name={lock.name} />}
        {content(editing)}
      </section>
    )
  }

  const tools = draft?.tools ?? []

  return createPortal(
    <div className="tr-backdrop tr-backdrop-x gi-backdrop" onClick={onClose}>
      <div
        className="tr-sheet tr-sheet-x gi-sheet"
        role="dialog"
        aria-modal="true"
        aria-label="協助設定"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="tr-sheet-head">
          <div>
            <p className="tr-kicker">協助設定</p>
            <p className="tr-sheet-title">{game.name}</p>
          </div>
          <button type="button" className="tr-x" aria-label="關閉" onClick={onClose}>
            ✕
          </button>
        </div>

        <div className="gtb-root gtb-root-x sh-body">
          {loadError && <p className="gtb-error">讀取失敗，請稍後再試。</p>}
          {gone && <p className="gtb-error">管理者已經開始這桌（或取消了設定），不能再設定了。</p>}
          {!draft && !gone && !loadError && <p className="gtb-muted">讀取中…</p>}
          {msg && <p className="gtb-error">{msg}</p>}

          {draft && !gone && history !== null && (
            <div className="gt-root">
              <div className="ui-stog-host" style={{ display: 'flex', justifyContent: 'flex-end', minHeight: 44 }}>
                <SearchToggle value={query} onChange={setQuery} placeholder="搜尋歷史工具" />
              </div>
              <ToolHistory
                kind={history}
                query={query}
                onApply={(tpl) => void applyHistory(history, tpl)}
                onClose={() => setHistory(null)}
              />
            </div>
          )}

          {draft && !gone && history === null && (
            <>
              <p className="gtb-muted">
                玩家：{draft.players.length > 0 ? draft.players.map((p) => p.name).join('、') : '（管理者還沒設定）'}
              </p>
              {tools.length === 0 && <p className="gtb-muted">管理者還沒勾選要用的工具。</p>}

              {tools.includes('resource') &&
                block('resource', (editing) =>
                  editing ? (
                    renderRows('resource', rowsOf('resource'), (rows) => edit('resource', rows), [])
                  ) : (
                    <ul className="sh-list">
                      {draft.resRows.length === 0 && <li className="gtb-muted">還沒設定</li>}
                      {draft.resRows.map((r) => (
                        <li key={r.id}>
                          <IconView icon={r.icon} /> {r.name}　起始 {r.init}
                        </li>
                      ))}
                    </ul>
                  ),
                )}

              {tools.includes('score') &&
                block('score', (editing) =>
                  editing ? (
                    renderRows(
                      'score',
                      rowsOf('score'),
                      (rows) => edit('score', rows),
                      rowsOf('resource').map((r) => r.name.trim()).filter(Boolean),
                    )
                  ) : (
                    <ul className="sh-list">
                      {draft.scoreRows.length === 0 && <li className="gtb-muted">還沒設定</li>}
                      {draft.scoreRows.map((r) => (
                        <li key={r.id}>
                          <IconView icon={r.icon} /> {r.name}
                        </li>
                      ))}
                    </ul>
                  ),
                )}

              {tools.includes('dice') && block('dice', (editing) => {
                const groups = work.dice ?? draft.dice ?? []
                if (editing && diceEdit) {
                  return (
                    <DiceEditor
                      initial={diceEdit}
                      hideCount
                      onSave={(g) => {
                        const exists = groups.some((x) => x.id === g.id)
                        edit('dice', exists ? groups.map((x) => (x.id === g.id ? g : x)) : [...groups, g])
                        setDiceEdit(null)
                      }}
                      onCancel={() => setDiceEdit(null)}
                    />
                  )
                }
                return (
                  <>
                    <ul className="sh-list">
                      {groups.length === 0 && <li className="gtb-muted">還沒設定</li>}
                      {groups.map((g) => (
                        <li key={g.id}>
                          <span>
                            {g.name || '骰子'}：{diceSummaryText(g)}
                          </span>
                          {editing && (
                            <span className="sh-rowbtns">
                              <button type="button" className="gtb-link" onClick={() => setDiceEdit(g)}>
                                編輯
                              </button>
                              <button
                                type="button"
                                className="gtb-link"
                                onClick={() =>
                                  edit(
                                    'dice',
                                    groups.filter((x) => x.id !== g.id),
                                  )
                                }
                              >
                                刪除
                              </button>
                            </span>
                          )}
                        </li>
                      ))}
                    </ul>
                    {editing && groups.length < MAX_DICE_GROUPS && (
                      <button type="button" className="gtb-btn" onClick={() => setDiceEdit(newDiceGroup())}>
                        ＋ 新增一組
                      </button>
                    )}
                  </>
                )
              })}
            </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  )
}
