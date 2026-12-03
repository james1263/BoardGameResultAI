import { useEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import QuickReview from './QuickReview'
import { getCachedQuickReview, loadQuickReview } from '../data/quickReview'
import { useBackClose } from '../lib/useBackClose'

// 遊戲桌進行中的全螢幕外殼（Let's start 第一批 6-1）。
// FullShell：掛到 body、蓋住整個畫面；手機返回鍵只離開全螢幕（桌子不會結束）。
// GameFullNav：全螢幕底部的窄導覽列，目前只有「快速上手」，點了從下面往上開抽屜；
//   這款遊戲沒有快速複習就整條不顯示。

export function FullShell({ onExit, children }: { onExit: () => void; children: ReactNode }) {
  useBackClose(onExit)
  return createPortal(children, document.body)
}

export function GameFullNav({ bggName }: { bggName: string | null }) {
  const [has, setHas] = useState<boolean>(() => (bggName ? Boolean(getCachedQuickReview(bggName)) : false))
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (!bggName) {
      setHas(false)
      return
    }
    if (getCachedQuickReview(bggName)) {
      setHas(true)
      return
    }
    let alive = true
    void loadQuickReview(bggName).then((d) => {
      if (alive) setHas(Boolean(d))
    })
    return () => {
      alive = false
    }
  }, [bggName])

  // 抽屜是一層視窗：返回鍵先關抽屜，再離開全螢幕
  useBackClose(() => setOpen(false), open)

  if (!bggName || !has) return null

  return (
    <>
      <div className="gtb-nav">
        <button type="button" className="gtb-btn" onClick={() => setOpen(true)}>
          快速上手
        </button>
      </div>
      {open &&
        createPortal(
          <div className="gfd-backdrop" onClick={() => setOpen(false)}>
            <div className="gfd-sheet" role="dialog" aria-label="快速上手" onClick={(event) => event.stopPropagation()}>
              <div className="gfd-head">
                <b>快速上手</b>
                <button type="button" className="ui-iconbtn" aria-label="關閉" onClick={() => setOpen(false)}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                    <path d="M6 6l12 12M18 6L6 18" />
                  </svg>
                </button>
              </div>
              <div className="gfd-body">
                <QuickReview bggName={bggName} />
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  )
}
