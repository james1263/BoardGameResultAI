import { createPortal } from 'react-dom'
import { kpSetHost, kpShowKeys, useKeypad } from '../lib/scoreKeypad'
import '../styles/score-keypad.css'

// 手機自製數字鍵盤（〔使用者決定 2026-12-10〕規則 195）：取代系統數字鍵盤，固定在畫面底部。
// 按鍵順序 1～9，最下面一排＝上一個｜0｜下一個（最後一格的「下一個」變成「完成」）；上方一列＝目前這格的名字、退格、完成。
// 某一項「那一排所有玩家都填完」的那一瞬間（按下一個，或點別的格子），整個鍵盤區換成賽道轉播（ScoreViz 的迷你賽況畫進 host），
// 播完自動換回鍵盤，也可以點一下轉播區提早回到鍵盤；轉播期間點計分紙上的格子一樣可以接著輸入。

export default function ScoreKeypad({
  label,
  canPrev,
  last,
  onDigit,
  onBack,
  onPrev,
  onNext,
  onDone,
}: {
  label: string
  canPrev: boolean
  // 目前是最後一格：「下一個」改顯示「完成」
  last: boolean
  onDigit: (d: string) => void
  onBack: () => void
  onPrev: () => void
  onNext: () => void
  onDone: () => void
}) {
  const kp = useKeypad()
  const race = kp.mode === 'race'
  return createPortal(
    <div className={`kp-root${race ? ' race' : ''}`} role="group" aria-label={race ? '賽況轉播' : '數字鍵盤'}>
      {race ? (
        <>
          <div className="kp-head">
            <span className="kp-title">🐎 賽況轉播</span>
            <button type="button" className="kp-act" onClick={kpShowKeys}>
              回到鍵盤
            </button>
          </div>
          {/* ScoreViz 會把迷你賽況畫進這個容器；點一下就回到鍵盤 */}
          <div className="kp-race" ref={kpSetHost} onClick={kpShowKeys} />
        </>
      ) : (
        <>
          <div className="kp-head">
            <span className="kp-title">{label}</span>
            <button type="button" className="kp-act kp-back" aria-label="退格" onClick={onBack}>
              <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M9 5h11a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H9l-6-7z" />
                <path d="M13 9.5l5 5M18 9.5l-5 5" />
              </svg>
            </button>
            <button type="button" className="kp-act kp-done" onClick={onDone}>
              完成
            </button>
          </div>
          <div className="kp-keys">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
              <button key={d} type="button" className="kp-key" onClick={() => onDigit(d)}>
                {d}
              </button>
            ))}
            <button type="button" className="kp-key kp-nav" disabled={!canPrev} onClick={onPrev}>
              ‹ 上一個
            </button>
            <button type="button" className="kp-key" onClick={() => onDigit('0')}>
              0
            </button>
            <button type="button" className="kp-key kp-nav kp-next" onClick={onNext}>
              {last ? '完成' : '下一個 ›'}
            </button>
          </div>
        </>
      )}
    </div>,
    document.body,
  )
}
