import { useCallback, useEffect, useRef, useState } from 'react'
import { askConfirm } from '../lib/askConfirm'
import { useBackClose } from '../lib/useBackClose'
import { useInnerBack, type BackStack } from '../lib/useInnerBack'
import { WS_INFO, type TimerConfig, type WsKind } from '../lib/toolWorkspace'
import {
  checkVip,
  deleteTemplate,
  historyKindOf,
  historyView,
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
import '../styles/tool-history.css'

// 歷史工具：小工具右上角時鐘打開。依遊戲分類，自己的排前面，同一款也看得到別人分享的。
// 資源計數器、計分表：點「套用」直接帶入；骰子：先勾要用哪幾組，再加進這次的骰子。
// 自己的可以編輯、刪除；搜尋框在標題列右上角（由工作區控制，query 傳進來）。

export const MAX_CUSTOM = 5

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
  const [editing, setEditing] = useState<SheetTemplate | null>(null)
  const [pick, setPick] = useState<{ tpl: SheetTemplate; on: boolean[] } | null>(null)
  const alive = useRef(true)
  const supported = kind === 'resource' || kind === 'score' || kind === 'dice' || kind === 'timer'
  // 手機返回鍵只關歷史工具，回到上一個設定階段
  useBackClose(onClose, ownBack)
  useInnerBack(backStack, editing !== null || pick !== null, 1, () => {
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

  const searching = query.trim() !== ''
  const view = historyView(list, gameBgg)

  // 搜尋時：找全部，有自己存的組排前面，組內自己的排前面
  const groups = new Map<string, SheetTemplate[]>()
  if (searching) {
    for (const t of sortByPopularity(list.filter((x) => matches(x, query)))) {
      const k = groupKey(t)
      groups.set(k, [...(groups.get(k) ?? []), t])
    }
  }
  const ordered = [...groups.entries()]
    .map(([k, items]) => ({ k, items: [...items].sort((a, b) => Number(b.mine) - Number(a.mine)) }))
    .sort((a, b) => Number(b.items.some((t) => t.mine)) - Number(a.items.some((t) => t.mine)))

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
          <button type="button" className="gt-primary ss-sm" onClick={() => apply(t)}>
            套用
          </button>
          {t.mine && (
            <>
              <button type="button" className="gt-secondary ss-sm" onClick={() => setEditing(t)}>
                編輯
              </button>
              <button type="button" className="gt-secondary ss-sm" onClick={() => void remove(t)}>
                刪除
              </button>
            </>
          )}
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
      <div className="th-head">
        <b className="th-title">
          <svg width="1.1em" height="1.1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="9" />
            <path d="M12 7v5l3 2" />
          </svg>
          {WS_INFO[kind].name}・歷史工具
        </b>
        <span className="gt-hint">自訂名稱 {customUsed}/{MAX_CUSTOM}</span>
      </div>
      {extQuery === undefined && (
      <label className="th-search">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <circle cx="11" cy="11" r="6.5" />
          <path d="M16 16l4.5 4.5" />
        </svg>
        <input
          type="search"
          value={query}
          placeholder="搜尋表單或遊戲名稱"
          aria-label="搜尋表單或遊戲名稱"
          onChange={(event) => setQuery(event.target.value)}
        />
      </label>
      )}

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
      {status === 'ready' && supported && list.length === 0 && (
        <p className="gt-hint">還沒有儲存過的工具。設定工具按「下一步」時，可以選擇儲存。</p>
      )}
      {status === 'ready' && supported && searching && ordered.length === 0 && (
        <p className="gt-hint">找不到符合「{query}」的工具。</p>
      )}

      {status === 'ready' && supported && list.length > 0 && !searching && (
        <>
          {view.official.length > 0 && (
            <div>
              <p className="ss-section">{gameName ? `「${gameName}」官方專屬` : '官方專屬'}</p>
              <ul className="ss-list">{view.official.map(renderItem)}</ul>
            </div>
          )}
          {view.top.length > 0 && (
            <div>
              <p className="ss-section">{gameBgg ? `「${gameName}」最常用` : '我最常用的工具'}</p>
              <ul className="ss-list">{view.top.map(renderItem)}</ul>
            </div>
          )}
          {view.official.length + view.top.length === 0 && (
            <p className="gt-hint">
              {gameBgg
                ? '這款遊戲還沒有歷史設定。設定好之後存起來，就會出現在這裡；也可以用搜尋找其他工具。'
                : '你還沒有自己存過這種工具。設定好之後存起來，就會出現在這裡；也可以用搜尋找別人分享的。'}
            </p>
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
