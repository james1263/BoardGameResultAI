import { createPortal } from 'react-dom'
import '../styles/score-keypad.css'

// 手機自製數字鍵盤（〔使用者決定 2026-12-10〕規則 195）：取代系統數字鍵盤，固定在畫面底部。
// 按鍵順序 1～9，最下面一排＝上一個｜0｜下一個（最後一格的「下一個」變成「完成」）；上方一列＝目前這格的名字、退格。

export default function ScoreKeypad({
  label,
  canPrev,
  last,
  onDigit,
  onBack,
  onPrev,
  onNext,
}: {
  label: string
  canPrev: boolean
  // 目前是最後一格：「下一個」改顯示「完成」
  last: boolean
  onDigit: (d: string) => void
  onBack: () => void
  onPrev: () => void
  onNext: () => void
}) {
  return createPortal(
    <div className="kp-root" role="group" aria-label="數字鍵盤">
          <div className="kp-head">
            <span key={label} className="kp-title">{label}</span>
            <button type="button" className="kp-act kp-back" aria-label="退格" onClick={onBack}>
              <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M9 5h11a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H9l-6-7z" />
                <path d="M13 9.5l5 5M18 9.5l-5 5" />
              </svg>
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
    </div>,
    document.body,
  )
}
