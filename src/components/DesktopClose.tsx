// 視窗右上角 ✕：只在電腦版（滑鼠）顯示，手機（觸控）不顯示，靠返回鍵與點背景關閉。
// 樣式在 window-head.css（.ui-desktop-close）。
export default function DesktopClose({
  onClick,
  className = '',
}: {
  onClick: () => void
  className?: string
}) {
  return (
    <button
      type="button"
      className={`ui-iconbtn ui-desktop-close ${className}`.trim()}
      aria-label="關閉"
      onClick={onClick}
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
        <path d="M6 6l12 12M18 6L6 18" />
      </svg>
    </button>
  )
}
