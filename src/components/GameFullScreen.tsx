import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import QuickReview from './QuickReview'
import SearchToggle from './SearchToggle'
import RulesDrawer, { type RulesTab } from './RulesDrawer'
import { getCachedQuickReview, loadQuickReview, type QuickReviewData } from '../data/quickReview'
import { useBackClose } from '../lib/useBackClose'
import { useVip } from '../lib/useVip'

// 遊戲桌進行中的全螢幕外殼（Let's start 第一批 6-1）。
// FullShell：掛到 body、蓋住整個畫面；手機返回鍵只離開全螢幕（桌子不會結束）。
// GameFullNav：全螢幕底部的導覽列（規則 213）：規則助手｜（行動，第二批）｜終局計分｜順位或下一回合（由外面 extra 傳進來）。
//   「規則助手」抽屜四分頁，快速上手排第一（RulesDrawer）；VIP／管理者才有後三頁，一般人只有快速上手。
//   「終局計分」直接秀快速上手裡的終局計分區塊，不經篩選（標題列只有標題和 ×）；找不到終局／計分類標題就不顯示。

export function FullShell({ onExit, children }: { onExit: () => void; children: ReactNode }) {
  useBackClose(onExit)
  return createPortal(children, document.body)
}

// 快速複習裡「看起來是終局計分」的標題（各款標題寫法不一，用關鍵字找；找不到就不顯示按鈕）
const END_RE = /終局|終了|計分|結算|得分|遊戲結束|勝利|勝負/

type Drawer = 'rules' | 'end' | 'actions' | null

export function GameFullNav({
  bggName,
  gameName,
  extra,
  above,
  actionsView,
  isAdmin = false,
}: {
  bggName: string | null
  gameName: string
  extra?: ReactNode
  above?: ReactNode // 導覽列正上方（擲骰跑馬燈）
  actionsView?: ReactNode // 「行動」抽屜內容（規則 213 ④）；沒傳（這款沒有行動資料）就不顯示「行動」格
  isAdmin?: boolean
}) {
  const vip = useVip()
  const [data, setData] = useState<QuickReviewData | undefined>(() => (bggName ? getCachedQuickReview(bggName) : undefined))
  const [drawer, setDrawer] = useState<Drawer>(null)
  const [panelOpen, setPanelOpen] = useState(false)
  const [searchText, setSearchText] = useState('')
  const [rulesTab, setRulesTab] = useState<RulesTab>('quick')

  useEffect(() => {
    if (!bggName) {
      setData(undefined)
      return
    }
    const cached = getCachedQuickReview(bggName)
    if (cached) {
      setData(cached)
      return
    }
    let alive = true
    void loadQuickReview(bggName).then((d) => {
      if (alive) setData(d)
    })
    return () => {
      alive = false
    }
  }, [bggName])

  const endTitles = useMemo(() => (data?.sections ?? []).filter((s) => END_RE.test(s.title)).map((s) => s.title), [data])

  // 抽屜是一層視窗：返回鍵先關抽屜，再離開全螢幕
  useBackClose(() => setDrawer(null), drawer !== null)

  if (!bggName)
    return (
      <>
        {above}
        {extra ? <div className="gtb-nav">{extra}</div> : null}
      </>
    )
  if (!data && !vip.isVip && !extra) return <>{above}</>

  function close() {
    setDrawer(null)
    setPanelOpen(false)
    setSearchText('')
  }

  const canRules = !!data || vip.isVip
  // 快速上手分頁（沒有快速複習資料就沒有這頁）；搜尋、篩選鈕在抽屜標題列
  const quickTab = data ? (
    <QuickReview bggName={bggName} searchQuery={searchText} panelOpen={panelOpen} onPanelChange={setPanelOpen} />
  ) : undefined
  const showQuickTools = drawer === 'rules' && !!data && (rulesTab === 'quick' || !vip.isVip)
  const title = drawer === 'end' ? '終局計分' : drawer === 'actions' ? '行動' : '規則助手'

  return (
    <>
      {above}
      <div className="gtb-nav">
        {canRules && (
          <button
            type="button"
            className="gtb-btn"
            onClick={() => {
              setRulesTab(data ? 'quick' : 'search')
              setDrawer('rules')
            }}
          >
            規則助手
          </button>
        )}
        {actionsView && (
          <button type="button" className="gtb-btn" onClick={() => setDrawer('actions')}>
            行動
          </button>
        )}
        {endTitles.length > 0 && (
          <button type="button" className="gtb-btn" onClick={() => setDrawer('end')}>
            終局計分
          </button>
        )}
        {extra}
      </div>
      {drawer &&
        createPortal(
          <div className="gfd-backdrop" onClick={close}>
            <div className="gfd-sheet" role="dialog" aria-label={title} onClick={(event) => event.stopPropagation()}>
              <div className="gfd-head ui-stog-host">
                <b>{title}</b>
                <span className="gfd-icons">
                  {showQuickTools && <SearchToggle value={searchText} onChange={setSearchText} placeholder="搜尋快速上手" />}
                  {showQuickTools && (
                    <button type="button" className="ui-iconbtn" aria-label="篩選" onClick={() => setPanelOpen(true)}>
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M4 5h16l-6.2 7.2V19l-3.6-1.8v-5z" />
                      </svg>
                    </button>
                  )}
                  <button type="button" className="ui-iconbtn" aria-label="關閉" onClick={close}>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                      <path d="M6 6l12 12M18 6L6 18" />
                    </svg>
                  </button>
                </span>
              </div>
              <div className="gfd-body">
                {drawer === 'end' ? (
                  <QuickReview key="end" bggName={bggName} only={endTitles} />
                ) : drawer === 'actions' ? (
                  actionsView
                ) : (
                  <RulesDrawer
                    bggName={bggName}
                    gameName={gameName}
                    isAdmin={isAdmin}
                    vipTabs={vip.isVip}
                    quick={quickTab}
                    tab={rulesTab}
                    onTab={(next) => {
                      setRulesTab(next)
                      setPanelOpen(false)
                    }}
                  />
                )}
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  )
}
