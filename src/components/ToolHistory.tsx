import { useCallback, useEffect, useRef, useState } from 'react'
import { askConfirm } from '../lib/askConfirm'
import { useBackClose } from '../lib/useBackClose'
import { useInnerBack, type BackStack } from '../lib/useInnerBack'
import { WS_INFO, type TimerConfig, type WsKind } from '../lib/toolWorkspace'
import {
  checkVip,
  deleteTemplate,
  historyKindOf,
  loadTemplates,
  saveTemplate,
  sortByPopularity,
  TOOL_INFO,
  useTemplateOnce,
  type SheetTemplate,
} from '../lib/scoreSheet'
import { SheetEditor } from './ScoreSheetTool'
import { DiceSetup, diceRowToGroup, type DiceSeed } from './DiceSetup'
import TimerSetup from './TimerSetup'
import SearchToggle from './SearchToggle'
import '../styles/tool-history.css'

// 歷史工具：小工具右上角時鐘打開。依遊戲分類，自己的排前面，同一款也看得到別人分享的。
// 資源計數器、計分表：點「套用」直接帶入；骰子：先勾要用哪幾組，再加進這次的骰子。
// 自己的可以編輯、刪除；搜尋框在標題列右上角（由工作區控制，query 傳進來）。

export const MAX_CUSTOM = 5
// 別人的專屬工具、別人的一般工具各列最受歡迎的幾份（規則 150 ②）
const TOP_OTHERS = 5

type HistoryTab = 'game' | 'general'

function groupKey(t: SheetTemplate): string {
  return t.bggName ?? (t.customName ? `自訂：${t.customName}` : '未分類')
}

function matches(t: SheetTemplate, q: string): boolean {
  const n = q.trim().toLowerCase()
  if (!n) return true
  return [t.title, t.customName ?? '', t.bggName ?? ''].some((x) => x.toLowerCase().includes(n))
}

function timerSummary(c: TimerConfig | undefined): string {
  if (!c) return '設定讀不到'
  const min = (sec: number) => `${Math.round((sec / 60) * 10) / 10} 分`
  if (c.mode === 'single') return `單次 ${c.singleSec >= 60 ? min(c.singleSec) : `${c.singleSec} 秒`}`
  if (c.mode === 'turn') return `每回合 ${c.turnSec} 秒`
  if (c.mode === 'pool') return `每人 ${min(c.poolSec)}`
  return `每人 ${min(c.poolSec)}＋讀秒 ${c.byoSec} 秒×${c.periods}`
}

function diceName(r: { name: string; faces: Array<{ label: string; qty: number }> }): string {
  if (r.name.trim()) return r.name.trim()
  return r.faces.every((f) => /^\d+$/.test(f.label) && f.qty === 1) ? `d${r.faces.length}` : '自訂骰'
}

export default function ToolHistory({
  kind,
  query: extQuery,
  onApply,
  onClose,
  backStack,
  gameBgg,
  gameName,
  ownBack = true,
}: {
  // 只顯示目前這種工具的歷史（資源計數器只看資源計數器，計分表只看計分表，骰子只看骰子）
  kind: WsKind
  // 外面（例如成員協助設定視窗）自己放搜尋時才傳；沒傳就用這裡內建的搜尋列
  query?: string
  onApply: (tpl: SheetTemplate) => void
  onClose: () => void
  // 標題列 ×：編輯、挑骰子都只退一層；退到清單後再按才關歷史工具
  backStack?: BackStack
  // 小工具有選遊戲：官方專屬置頂（不占名額）＋這款最常用 5 份；沒選：自己最常用 8 份。搜尋時不受這個上限
  gameBgg?: string | null
  gameName?: string
  // 手機返回鍵：true＝自己登記一層（獨立使用時）；小工具工作區自己統一處理返回鍵，傳 false
  ownBack?: boolean
}) {
  const [ownQuery, setQuery] = useState('')
  const query = extQuery ?? ownQuery
  const [list, setList] = useState<SheetTemplate[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error' | 'novip'>('loading')
  const [tab, setTab] = useState<HistoryTab>(gameBgg ? 'game' : 'general')
  const [editing, setEditing] = useState<SheetTemplate | null>(null)
  const [compare, setCompare] = useState<{ old: SheetTemplate; next: SheetTemplate } | null>(null)
  const [pick, setPick] = useState<{ tpl: SheetTemplate; on: boolean[] } | null>(null)
  const alive = useRef(true)
  const supported = kind === 'resource' || kind === 'score' || kind === 'dice' || kind === 'timer'
  // 手機返回鍵只關歷史工具，回到上一個設定階段
  useBackClose(onClose, ownBack)
  useInnerBack(backStack, editing !== null || pick !== null || compare !== null, 1, () => {
    if (compare) {
      setCompare(null)
      return true
    }
    if (pick) {
      setPick(null)
      return true
    }
    if (editing) {
      setEditing(null)
      return true
    }
    return false
  })

  const refresh = useCallback(async () => {
    if (!supported) {
      setStatus('ready')
      return
    }
    const vip = await checkVip()
    if (!alive.current) return
    if (!vip) {
      setStatus('novip')
      return
    }
    const res = await loadTemplates(kind === 'dice' || kind === 'timer' || kind === 'resource' ? kind : 'score')
    if (!alive.current) return
    if (res === null) {
      setStatus('error')
      return
    }
    setList(res)
    setStatus('ready')
  }, [supported, kind])

  // 小工具上方選了（或清掉）遊戲：選了就看「指定遊戲」，清掉就看「一般工具」
  useEffect(() => {
    setTab(gameBgg ? 'game' : 'general')
  }, [gameBgg])

  useEffect(() => {
    alive.current = true
    void refresh()
    return () => {
      alive.current = false
    }
  }, [refresh])

  async function remove(t: SheetTemplate) {
    if (!t.id) return
    const ok = await askConfirm(`確定刪除「${t.title}」？刪除後無法復原。`, {
      confirmText: '刪除',
      cancelText: '取消',
      danger: true,
    })
    if (!ok) return
    await deleteTemplate(t.id)
    void refresh()
  }

  function apply(t: SheetTemplate) {
    if (t.tool === 'timer' && !t.timerConfig) return
    if (t.tool === 'dice') {
      setPick({ tpl: t, on: (t.diceRows ?? []).map(() => true) })
      return
    }
    if (t.id) void useTemplateOnce(t.id)
    onApply(t)
  }

  function confirmPick() {
    if (!pick) return
    const rows = (pick.tpl.diceRows ?? []).filter((_, i) => pick.on[i])
    if (rows.length === 0) return
    if (pick.tpl.id) void useTemplateOnce(pick.tpl.id)
    const tpl = { ...pick.tpl, diceRows: rows }
    setPick(null)
    onApply(tpl)
  }

  // 編輯計時器：只改設定，標題、遊戲、分享狀態維持原樣
  async function saveTimerEdit(cfg: TimerConfig) {
    if (!editing) return
    const res = await saveTemplate({ ...editing, timerConfig: cfg })
    if (!res.id) {
      await askConfirm(res.message || '儲存失敗。', { confirmText: '好', cancelText: '關閉' })
      return
    }
    setEditing(null)
    void refresh()
  }

  // 把別人的專屬工具複製成自己的專屬（規則 150 ①(4)、③）。每人每款每種工具只有 1 份：
  // 已有時先進左右比較畫面（左＝以前的、右＝現在的），點「現在的」再確認才取代；點「以前的」什麼都不發生
  async function commitDedicated(t: SheetTemplate) {
    const res = await saveTemplate({ ...t, id: null, mine: true, isShared: false, isOfficial: false, customName: null })
    if (!res.id) {
      await askConfirm(res.message || '儲存失敗。', { confirmText: '好', cancelText: '關閉' })
      return
    }
    void refresh()
  }

  async function setDedicated(t: SheetTemplate) {
    if (!t.bggName) return
    const old = list.find(
      (x) => x.mine && !x.isOfficial && x.bggName === t.bggName && historyKindOf(x) === historyKindOf(t),
    )
    if (old) {
      setCompare({ old, next: t })
      return
    }
    await commitDedicated(t)
  }

  async function chooseNew() {
    if (!compare) return
    const { old, next } = compare
    const ok = await askConfirm(`確定用「${next.title}」取代你以前的專屬工具「${old.title}」？取代後以前的無法復原。`, {
      confirmText: '取代',
      cancelText: '取消',
      danger: true,
    })
    if (!ok) return
    setCompare(null)
    await commitDedicated(next)
  }

  function describe(t: SheetTemplate): string[] {
    if (t.tool === 'dice') {
      const rs = t.diceRows ?? []
      return [`${rs.length} 組骰子`, rs.map((r) => `${diceName(r)}×${r.count}`).join('、')]
    }
    if (t.tool === 'timer') return [timerSummary(t.timerConfig)]
    const shown = t.rows.slice(0, 8).map((r) => `${r.icon}${r.name}`.trim()).join('、')
    return [`${t.rows.length} 列`, t.rows.length > 8 ? `${shown}…` : shown]
  }

  const customUsed = list.filter((t) => t.mine && !t.bggName && t.customName).length

  // 編輯自己的表單／骰子：存完回到歷史清單，不會自動套用
  if (editing) {
    const back = () => setEditing(null)
    const done = () => {
      setEditing(null)
      void refresh()
    }
    if (editing.tool === 'dice') {
      const seed: DiceSeed = {
        id: editing.id,
        title: editing.title,
        customName: editing.customName ?? '',
        shared: editing.isShared,
        bggName: editing.bggName,
        groups: (editing.diceRows ?? []).map(diceRowToGroup),
      }
      return (
        <div className="tw-setup th-root">
          <DiceSetup askSave nextLabel="完成" seed={seed} backStack={backStack} onPrev={back} onNext={done} />
        </div>
      )
    }
    if (editing.tool === 'timer') {
      return (
        <div className="tw-setup th-root">
          <TimerSetup initial={editing.timerConfig ?? null} nextLabel="儲存" onPrev={back} backStack={backStack} onNext={(cfg) => void saveTimerEdit(cfg)} />
        </div>
      )
    }
    return (
      <div className="tw-setup th-root">
        <SheetEditor
          initial={editing}
          tool={historyKindOf(editing) === 'resource' ? 'resource' : 'score'}
          isVip
          onBack={back}
          onUse={done}
          useLabel="完成"
          onChanged={() => void refresh()}
          gameName=""
          all={list}
          defaultSave
          backStack={backStack}
        />
      </div>
    )
  }

  if (compare) {
    const col = (label: string, t: SheetTemplate, primary: boolean) => (
      <div className="th-cmp-col">
        <p className="ss-section">{label}</p>
        <b>{t.title}</b>
        {describe(t).map((line, i) => (
          <p key={i} className="gt-hint">
            {line}
          </p>
        ))}
        <button
          type="button"
          className={primary ? 'gt-primary' : 'gt-secondary'}
          onClick={() => (primary ? void chooseNew() : setCompare(null))}
        >
          {primary ? '改用現在的' : '保留以前的'}
        </button>
      </div>
    )
    return (
      <div className="tw-setup th-root">
        <p className="gt-hint">這款遊戲每人只能有 1 份專屬工具，請選要留哪一份。</p>
        <div className="th-cmp">
          {col('以前的設定', compare.old, false)}
          {col('現在的設定', compare.next, true)}
        </div>
      </div>
    )
  }

  const searching = query.trim() !== ''
  const pool = list.filter((t) => !t.isOfficial)

  // 搜尋時：找全部（符合目前分頁），有自己存的組排前面，組內自己的排前面
  const groups = new Map<string, SheetTemplate[]>()
  if (searching) {
    const base = list.filter((x) => (tab === 'game' ? !!x.bggName : !x.bggName) && matches(x, query))
    for (const t of sortByPopularity(base)) {
      const k = tab === 'game' ? groupKey(t) : '一般工具'
      groups.set(k, [...(groups.get(k) ?? []), t])
    }
  }
  const ordered = [...groups.entries()]
    .map(([k, items]) => ({ k, items: [...items].sort((a, b) => Number(b.mine) - Number(a.mine)) }))
    .sort((a, b) => Number(b.items.some((t) => t.mine)) - Number(a.items.some((t) => t.mine)))

  // 沒搜尋時：指定遊戲＝這款的官方專屬、自己的專屬、別人的專屬前 5；一般工具＝自己的、別人的前 5
  const gameOfficial = gameBgg ? sortByPopularity(list.filter((t) => t.isOfficial && t.bggName === gameBgg)) : []
  const gameMine = gameBgg ? sortByPopularity(pool.filter((t) => t.mine && t.bggName === gameBgg)) : []
  const gameOthers = gameBgg
    ? sortByPopularity(pool.filter((t) => !t.mine && t.isShared && t.bggName === gameBgg)).slice(0, TOP_OTHERS)
    : []
  const generalMine = sortByPopularity(pool.filter((t) => t.mine && !t.bggName))
  const generalOthers = sortByPopularity(pool.filter((t) => !t.mine && t.isShared && !t.bggName)).slice(0, TOP_OTHERS)

  function renderItem(t: SheetTemplate) {
    const isDice = t.tool === 'dice'
    const isTimer = t.tool === 'timer'
    const kindInfo = isDice
      ? { icon: '🎲', label: '骰子' }
      : isTimer
        ? { icon: '⏱️', label: '倒數計時器' }
        : TOOL_INFO[historyKindOf(t) === 'resource' ? 'resource' : 'score']
    return (
      <li key={t.id ?? t.title} className="ss-item" style={{ flexWrap: 'wrap' }}>
        {t.mine && (
          <button type="button" className="gt-secondary ss-sm" aria-label={`刪除「${t.title}」`} onClick={() => void remove(t)}>
            ✕
          </button>
        )}
        <div className="ss-item-main">
          <b>{t.title}</b>
          <span className="gt-hint">
            {kindInfo.icon} {kindInfo.label}・{isDice ? `${t.diceRows?.length ?? 0} 組` : isTimer ? timerSummary(t.timerConfig) : `${t.rows.length} 列`}
            {t.mine ? '・我的' : t.isOfficial ? '・官方' : '・VIP 分享'}
            {t.mine && t.isShared ? '・已分享' : ''}
            {!searching && !gameBgg && t.bggName ? `・${t.bggName}` : ''}
            {(t.useCount ?? 0) > 0 ? `・用過 ${t.useCount} 次` : ''}
          </span>
        </div>
        <div className="ss-item-btns">
          {t.mine && (
            <button type="button" className="gt-secondary ss-sm" onClick={() => setEditing(t)}>
              編輯
            </button>
          )}
          {tab === 'game' && !t.mine && !t.isOfficial && !!t.bggName && (
            <button type="button" className="gt-secondary ss-sm" onClick={() => void setDedicated(t)}>
              設成專屬
            </button>
          )}
          <button type="button" className="gt-primary ss-sm" onClick={() => apply(t)}>
            套用
          </button>
        </div>
        {pick && pick.tpl.id === t.id && (
          <div className="th-pick" style={{ flexBasis: '100%' }}>
            <b>要用哪幾組骰子？</b>
            {(t.diceRows ?? []).map((r, i) => (
              <label key={i}>
                <input
                  type="checkbox"
                  checked={pick.on[i] ?? false}
                  onChange={(event) =>
                    setPick({ ...pick, on: pick.on.map((v, k2) => (k2 === i ? event.target.checked : v)) })
                  }
                />
                <span>
                  {diceName(r)} × {r.count} 顆
                  <span className="gt-hint" style={{ display: 'block' }}>
                    骰面：{r.faces.map((f) => (f.qty > 1 ? `${f.label}×${f.qty}` : f.label)).join('、')}
                  </span>
                </span>
              </label>
            ))}
            <p className="gt-hint">會加進這次的骰子後面，最多 8 組。</p>
            <div className="th-pick-btns">
              <button type="button" className="gt-secondary" onClick={() => setPick(null)}>
                取消
              </button>
              <button type="button" className="gt-primary" disabled={!pick.on.some(Boolean)} onClick={confirmPick}>
                加入
              </button>
            </div>
          </div>
        )}
      </li>
    )
  }

  return (
    <div className="tw-setup th-root">
      <div className="th-head ui-stog-host">
        <b className="th-title">
          <svg width="1.1em" height="1.1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="9" />
            <path d="M12 7v5l3 2" />
          </svg>
          {WS_INFO[kind].name}・歷史工具
        </b>
        {tab === 'general' && <span className="gt-hint">自訂名稱 {customUsed}/{MAX_CUSTOM}</span>}
        {extQuery === undefined && (
          <SearchToggle value={ownQuery} onChange={setQuery} placeholder="搜尋表單或遊戲名稱" />
        )}
      </div>

      {status === 'loading' && <p className="gt-hint">讀取中…</p>}
      {status === 'novip' && <p className="gt-hint">歷史工具需要 VIP。</p>}
      {status === 'error' && (
        <p className="gt-msg">
          讀不到歷史工具。
          <button type="button" className="ss-link" onClick={() => void refresh()}>
            重試
          </button>
        </p>
      )}
      {status === 'ready' && !supported && (
        <p className="gt-hint">「{WS_INFO[kind].name}」沒有歷史工具。</p>
      )}
      {status === 'ready' && supported && (
        <div role="tablist" style={{ display: 'flex', gap: '8px', margin: '8px 0' }}>
          {(['game', 'general'] as const).map((k) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={tab === k}
              className={tab === k ? 'gt-primary ss-sm' : 'gt-secondary ss-sm'}
              onClick={() => setTab(k)}
            >
              {k === 'game' ? '指定遊戲' : '一般工具'}
            </button>
          ))}
        </div>
      )}
      {status === 'ready' && supported && searching && ordered.length === 0 && (
        <p className="gt-hint">找不到符合「{query}」的工具。</p>
      )}

      {status === 'ready' && supported && !searching && tab === 'game' && (
        <>
          {!gameBgg && (
            <p className="gt-hint">先在上方「設定遊戲」選一款，或用搜尋找遊戲，就會列出那款的專屬工具。</p>
          )}
          {gameBgg && gameOfficial.length > 0 && (
            <div>
              <p className="ss-section">{gameName ? `「${gameName}」官方專屬` : '官方專屬'}</p>
              <ul className="ss-list">{gameOfficial.map(renderItem)}</ul>
            </div>
          )}
          {gameBgg && (
            <div>
              <p className="ss-section">我的專屬工具</p>
              {gameMine.length > 0 ? (
                <ul className="ss-list">{gameMine.map(renderItem)}</ul>
              ) : (
                <p className="gt-hint">這款你還沒有專屬工具。設定好之後存起來並指定這款遊戲，就會出現在這裡。</p>
              )}
            </div>
          )}
          {gameBgg && gameOthers.length > 0 && (
            <div>
              <p className="ss-section">別人的專屬工具（最受歡迎）</p>
              <ul className="ss-list">{gameOthers.map(renderItem)}</ul>
            </div>
          )}
        </>
      )}

      {status === 'ready' && supported && !searching && tab === 'general' && (
        <>
          <div>
            <p className="ss-section">我的一般工具</p>
            {generalMine.length > 0 ? (
              <ul className="ss-list">{generalMine.map(renderItem)}</ul>
            ) : (
              <p className="gt-hint">你還沒有存過一般工具。設定好之後存起來（不指定遊戲），就會出現在這裡。</p>
            )}
          </div>
          {generalOthers.length > 0 && (
            <div>
              <p className="ss-section">別人的一般工具（最受歡迎）</p>
              <ul className="ss-list">{generalOthers.map(renderItem)}</ul>
            </div>
          )}
        </>
      )}

      {searching &&
        ordered.map(({ k, items }) => (
          <div key={k}>
            <p className="ss-section">{k}</p>
            <ul className="ss-list">{items.map(renderItem)}</ul>
          </div>
        ))}
    </div>
  )
}
