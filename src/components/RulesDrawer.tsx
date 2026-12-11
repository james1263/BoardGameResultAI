import { useMemo, type ReactNode } from 'react'
import RulebookAssistant from './RulebookAssistant'
import GameQa from './GameQa'
import GameDocuments from '../GameDocuments'
import { countFaqItems, getGameFaq, getUnofficialFaq } from './GameFaq'
import { useGameDocuments } from '../lib/useGameDocuments'
import { useGameErrata } from '../lib/useGameErrata'

// 全螢幕「規則助手」抽屜的內容（規則 36、83；規則 213 ② 改四分頁）：
// 快速上手｜搜尋規則書｜連結與影片｜FAQ・討論。快速上手排第一、打開預設停在這頁。
// 快速上手所有人都看得到（有快速複習資料才有）；其他三頁只給 VIP／管理者（vipTabs）。
// 分頁狀態由外面（GameFullNav）管，因為抽屜標題列的搜尋、篩選鈕只在快速上手分頁出現。
export type RulesTab = 'quick' | 'search' | 'links' | 'qa'

export function rulesTabsOf(hasQuick: boolean, vipTabs: boolean, hasQa: boolean): { key: RulesTab; label: string }[] {
  const tabs: { key: RulesTab; label: string }[] = []
  if (hasQuick) tabs.push({ key: 'quick', label: '快速上手' })
  if (vipTabs) {
    tabs.push({ key: 'search', label: '搜尋規則書' }, { key: 'links', label: '連結與影片' })
    if (hasQa) tabs.push({ key: 'qa', label: 'FAQ・討論' })
  }
  return tabs
}

export default function RulesDrawer({
  bggName,
  gameName,
  isAdmin,
  vipTabs,
  quick,
  tab,
  onTab,
}: {
  bggName: string
  gameName: string
  isAdmin: boolean
  vipTabs: boolean
  quick?: ReactNode // 快速上手內容（沒有快速複習資料就不傳）
  tab: RulesTab
  onTab: (tab: RulesTab) => void
}) {
  const docsApi = useGameDocuments(bggName)
  const errataApi = useGameErrata(bggName, vipTabs)

  const hasQa = useMemo(() => {
    if (!vipTabs) return false
    const faq = getGameFaq(bggName)
    const uno = getUnofficialFaq(bggName)
    return (faq ? countFaqItems(faq) : 0) > 0 || (uno ? countFaqItems(uno) : 0) > 0 || errataApi.items.length > 0
  }, [bggName, vipTabs, errataApi.items.length])

  const tabs = rulesTabsOf(!!quick, vipTabs, hasQa)
  const active: RulesTab = tabs.some((t) => t.key === tab) ? tab : (tabs[0]?.key ?? 'quick')

  return (
    <div className="gfd-rules">
      {tabs.length > 1 && (
        <div className="gqa-tabs ui-pilltabs" role="tablist" aria-label="規則資料">
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              className={`gqa-tab ui-pilltab${active === t.key ? ' active' : ''}`}
              aria-selected={active === t.key}
              onClick={() => onTab(t.key)}
            >
              {t.label}
            </button>
          ))}
        </div>
      )}
      {active === 'quick' && quick}
      {active === 'search' && vipTabs && <RulebookAssistant bggName={bggName} gameName={gameName} />}
      {active === 'links' && vipTabs && (
        // 房間裡不顯示刪除（玩遊戲時容易誤按；規則 213 ⑧e），刪除留在遊戲詳細視窗與管理中心
        <GameDocuments key={bggName} api={docsApi} isAdmin={isAdmin} bggName={bggName} canSubmit={!isAdmin} allowDelete={false} />
      )}
      {active === 'qa' && vipTabs && (
        <GameQa key={bggName} bggName={bggName} isAdmin={isAdmin} errataApi={errataApi} showErrata includeUnofficial />
      )}
    </div>
  )
}
