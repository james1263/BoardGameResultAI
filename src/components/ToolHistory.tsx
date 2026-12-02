import { useCallback, useEffect, useRef, useState } from 'react'
import { askConfirm } from '../lib/askConfirm'
import { useBackClose } from '../lib/useBackClose'
import { WS_INFO, type WsKind } from '../lib/toolWorkspace'
import {
  checkVip,
  deleteTemplate,
  loadTemplates,
  sortByPopularity,
  toolOf,
  TOOL_INFO,
  useTemplateOnce,
  type SheetTemplate,
} from '../lib/scoreSheet'
import '../styles/tool-history.css'

// 歷史工具：小工具右上角時鐘打開。依遊戲分類，自己的排前面，同一款也看得到別人分享的；
// 點「套用」直接帶入。目前只有資源計數器與計分表，骰子之後再加。

export const MAX_CUSTOM = 5

function groupKey(t: SheetTemplate): string {
  return t.bggName ?? (t.customName ? `自訂：${t.customName}` : '未分類')
}

export default function ToolHistory({
  kind,
  onApply,
  onClose,
}: {
  // 只顯示目前這種工具的歷史（資源計數器只看資源計數器，計分表只看計分表）
  kind: WsKind
  onApply: (tpl: SheetTemplate) => void
  onClose: () => void
}) {
  const [list, setList] = useState<SheetTemplate[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error' | 'novip'>('loading')
  const alive = useRef(true)
  const supported = kind === 'resource' || kind === 'score'
  // 手機返回鍵只關歷史工具，回到上一個設定階段
  useBackClose(onClose, true)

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
    const res = await loadTemplates(kind === 'resource' ? 'resource' : 'score')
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
    if (t.id) void useTemplateOnce(t.id)
    onApply(t)
  }

  const customUsed = list.filter((t) => t.mine && !t.bggName && t.customName).length

  // 分組：有自己存的組排前面，組內自己的排前面
  const groups = new Map<string, SheetTemplate[]>()
  for (const t of sortByPopularity(list)) {
    const k = groupKey(t)
    groups.set(k, [...(groups.get(k) ?? []), t])
  }
  const ordered = [...groups.entries()]
    .map(([k, items]) => ({ k, items: [...items].sort((a, b) => Number(b.mine) - Number(a.mine)) }))
    .sort((a, b) => Number(b.items.some((t) => t.mine)) - Number(a.items.some((t) => t.mine)))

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
        <button type="button" className="ss-link" onClick={onClose}>
          ‹ 回到工作畫面
        </button>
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
        <p className="gt-hint">「{WS_INFO[kind].name}」的歷史工具還沒開放，之後會加入。</p>
      )}
      {status === 'ready' && supported && list.length === 0 && (
        <p className="gt-hint">還沒有儲存過的工具。設定工具按「下一步」時，可以選擇儲存。</p>
      )}

      {ordered.map(({ k, items }) => (
        <div key={k}>
          <p className="ss-section">{k}</p>
          <ul className="ss-list">
            {items.map((t) => (
              <li key={t.id ?? t.title} className="ss-item">
                <div className="ss-item-main">
                  <b>{t.title}</b>
                  <span className="gt-hint">
                    {TOOL_INFO[toolOf(t)].icon} {TOOL_INFO[toolOf(t)].label}・{t.rows.length} 列
                    {t.mine ? '・我的' : t.isOfficial ? '・官方' : '・VIP 分享'}
                  </span>
                </div>
                <div className="ss-item-btns">
                  <button type="button" className="gt-primary ss-sm" onClick={() => apply(t)}>
                    套用
                  </button>
                  {t.mine && (
                    <button type="button" className="gt-secondary ss-sm" onClick={() => void remove(t)}>
                      刪除
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  )
}
