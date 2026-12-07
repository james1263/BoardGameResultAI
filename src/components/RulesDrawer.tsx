import { useMemo, useState } from 'react'
import RulebookAssistant from './RulebookAssistant'
import GameQa from './GameQa'
import GameDocuments from '../GameDocuments'
import { countFaqItems, getGameFaq, getUnofficialFaq } from './GameFaq'
import { useGameDocuments } from '../lib/useGameDocuments'
import { useGameErrata } from '../lib/useGameErrata'

// 全螢幕「規則助手」抽屜的內容（規則 36）：和遊戲詳細視窗的規則頁一樣，
// 除了搜尋規則書，還有「規則連結與影片」、官方 FAQ、BGG 討論、玩錯紀錄（FAQ・討論・玩錯紀錄放在同一個分頁，
// 裡面本來就只在有資料時才顯示各自的分頁）。只有 VIP／管理者進得來，所以玩錯紀錄一律開放讀取。
type Tab = 'search' | 'links' | 'qa'

export default function RulesDrawer({
  bggName,
  gameName,
  isAdmin,
}: {
  bggName: string
  gameName: string
  isAdmin: boolean
}) {
  const docsApi = useGameDocuments(bggName)
  const errataApi = useGameErrata(bggName, true)
  const [tab, setTab] = useState<Tab>('search')

  const hasQa = useMemo(() => {
    const faq = getGameFaq(bggName)
    const uno = getUnofficialFaq(bggName)
    return (faq ? countFaqItems(faq) : 0) > 0 || (uno ? countFaqItems(uno) : 0) > 0 || errataApi.items.length > 0
  }, [bggName, errataApi.items.length])

  const tabs: { key: Tab; label: string }[] = [{ key: 'search', label: '搜尋規則書' }, { key: 'links', label: '連結與影片' }]
  if (hasQa) tabs.push({ key: 'qa', label: 'FAQ・討論' })
  const active: Tab = tabs.some((t) => t.key === tab) ? tab : 'search'

  return (
    <div className="gfd-rules">
      <div className="gqa-tabs ui-pilltabs" role="tablist" aria-label="規則資料">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            className={`gqa-tab ui-pilltab${active === t.key ? ' active' : ''}`}
            aria-selected={active === t.key}
            onClick={() => setTab(t.key)}
          >
            {t.label}
          </button>
        ))}
      </div>
      {active === 'search' && <RulebookAssistant bggName={bggName} gameName={gameName} />}
      {active === 'links' && (
        <GameDocuments key={bggName} api={docsApi} isAdmin={isAdmin} bggName={bggName} canSubmit={!isAdmin} />
      )}
      {active === 'qa' && (
        <GameQa key={bggName} bggName={bggName} isAdmin={isAdmin} errataApi={errataApi} showErrata includeUnofficial />
      )}
    </div>
  )
}
