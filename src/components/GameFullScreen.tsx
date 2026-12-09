import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import QuickReview from './QuickReview'
import SearchToggle from './SearchToggle'
import RulesDrawer from './RulesDrawer'
import { getCachedQuickReview, loadQuickReview, type QuickReviewData } from '../data/quickReview'
import { useBackClose } from '../lib/useBackClose'
import { useVip } from '../lib/useVip'

// 遊戲桌進行中的全螢幕外殼（Let's start 第一批 6-1）。
// FullShell：掛到 body、蓋住整個畫面；手機返回鍵只離開全螢幕（桌子不會結束）。
// GameFullNav：全螢幕底部的窄導覽列。「快速上手」「終局計分」點了從下面往上開抽屜（抽屜標題列右邊有篩選，
//   篩選面板裡有搜尋）；「終局計分」只在快速複習裡找得到終局／計分類標題時才出現；
//   這款遊戲沒有快速複習就整條不顯示。

export function FullShell({ onExit, children }: { onExit: () => void; children: ReactNode }) {
  useBackClose(onExit)
  return createPortal(children, document.body)
}

// 快速複習裡「看起來是終局計分」的標題（各款標題寫法不一，用關鍵字找；找不到就不顯示按鈕）
const END_RE = /終局|終了|計分|結算|得分|遊戲結束|勝利|勝負/

type Drawer = { kind: 'quick' | 'rules'; title: string; pick: string[] } | null

export function GameFullNav({
  bggName,
  gameName,
  extra,
  above,
  isAdmin = false,
}: {
  bggName: string | null
  gameName: string
  extra?: ReactNode
  above?: ReactNode // 導覽列正上方（擲骰跑馬燈）
  isAdmin?: boolean
}) {
  const vip = useVip()
  const [data, setData] = useState<QuickReviewData | undefined>(() => (bggName ? getCachedQuickReview(bggName) : undefined))
  const [drawer, setDrawer] = useState<Drawer>(null)
  const [panelOpen, setPanelOpen] = useState(false)
  const [searchText, setSearchText] = useState('')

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

  return (
    <>
      {above}
      <div className="gtb-nav">
        {data && (
          <button type="button" className="gtb-btn" onClick={() => setDrawer({ kind: 'quick', title: '快速上手', pick: [] })}>
            快速上手
          </button>
        )}
        {endTitles.length > 0 && (
          <button type="button" className="gtb-btn" onClick={() => setDrawer({ kind: 'quick', title: '終局計分', pick: endTitles })}>
            終局計分
          </button>
        )}
        {vip.isVip && (
          <button type="button" className="gtb-btn" onClick={() => setDrawer({ kind: 'rules', title: '規則助手', pick: [] })}>
            規則助手
          </button>
        )}
        {extra}
      </div>
      {drawer &&
        createPortal(
          <div className="gfd-backdrop" onClick={close}>
            <div className="gfd-sheet" role="dialog" aria-label={drawer.title} onClick={(event) => event.stopPropagation()}>
              <div className="gfd-head ui-stog-host">
                <b>{drawer.title}</b>
                <span className="gfd-icons">
                  {drawer.kind === 'quick' && <SearchToggle value={searchText} onChange={setSearchText} placeholder="搜尋快速上手" />}
                  {drawer.kind === 'quick' && (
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
                {drawer.kind === 'rules' ? (
                  <RulesDrawer bggName={bggName} gameName={gameName} isAdmin={isAdmin} />
                ) : (
                  <QuickReview
                    key={drawer.title}
                    bggName={bggName}
                    initialPick={drawer.pick}
                    searchQuery={searchText}
                    panelOpen={panelOpen}
                    onPanelChange={setPanelOpen}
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
