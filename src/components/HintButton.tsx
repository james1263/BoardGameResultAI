import { useEffect, useRef, useState, type ButtonHTMLAttributes, type MouseEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import '../styles/hint-button.css'

// 分頁按鈕的說明（全站統一，〔使用者決定 2026-12-01〕）：
// 手機長按約 0.5 秒、電腦滑鼠停留一下，才顯示黑色說明泡泡；短按照常切換分頁。
// 標題的說明另用「！」放在標題旁（SectionHelp／InfoHint），不要用這個。
const HOLD_MS = 500
const HOVER_MS = 350
const SHOW_AFTER_RELEASE_MS = 2600

type Props = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'title'> & {
  hint?: ReactNode
  children: ReactNode
}

export default function HintButton({ hint, children, className, onClick, ...rest }: Props) {
  const ref = useRef<HTMLButtonElement>(null)
  const holdTimer = useRef<number | null>(null)
  const hideTimer = useRef<number | null>(null)
  const swallowClick = useRef(false)
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null)

  function clearTimers() {
    if (holdTimer.current !== null) window.clearTimeout(holdTimer.current)
    if (hideTimer.current !== null) window.clearTimeout(hideTimer.current)
    holdTimer.current = null
    hideTimer.current = null
  }

  function show() {
    const el = ref.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    const half = 130
    const center = rect.left + rect.width / 2
    const left = Math.min(Math.max(center, half + 8), window.innerWidth - half - 8)
    setPos({ left, top: rect.bottom + 8 })
  }

  useEffect(() => clearTimers, [])

  // 點別處或捲動就收起
  useEffect(() => {
    if (!pos) return
    const hide = () => setPos(null)
    window.addEventListener('scroll', hide, true)
    window.addEventListener('pointerdown', hide)
    return () => {
      window.removeEventListener('scroll', hide, true)
      window.removeEventListener('pointerdown', hide)
    }
  }, [pos])

  if (!hint) {
    return (
      <button type="button" className={className} onClick={onClick} {...rest}>
        {children}
      </button>
    )
  }

  return (
    <>
      <button
        ref={ref}
        type="button"
        className={`${className ?? ''} hb-btn`}
        onClick={(event: MouseEvent<HTMLButtonElement>) => {
          if (swallowClick.current) {
            swallowClick.current = false
            event.preventDefault()
            return
          }
          onClick?.(event)
        }}
        onPointerDown={(event) => {
          if (event.pointerType === 'mouse') return
          swallowClick.current = false
          clearTimers()
          holdTimer.current = window.setTimeout(() => {
            swallowClick.current = true
            show()
          }, HOLD_MS)
        }}
        onPointerUp={() => {
          if (holdTimer.current !== null) window.clearTimeout(holdTimer.current)
          holdTimer.current = null
          if (swallowClick.current) {
            hideTimer.current = window.setTimeout(() => setPos(null), SHOW_AFTER_RELEASE_MS)
          }
        }}
        onPointerCancel={() => {
          clearTimers()
          swallowClick.current = false
          setPos(null)
        }}
        onPointerEnter={(event) => {
          // 手機輕點後瀏覽器會補送「滑鼠移入」，只認真正的滑鼠，輕點才不會誤跳說明
          if (event.pointerType !== 'mouse') return
          clearTimers()
          holdTimer.current = window.setTimeout(show, HOVER_MS)
        }}
        onPointerLeave={(event) => {
          if (event.pointerType !== 'mouse') return
          clearTimers()
          setPos(null)
        }}
        onContextMenu={(event) => event.preventDefault()}
        {...rest}
      >
        {children}
      </button>
      {pos &&
        createPortal(
          <div className="hb-tip" role="tooltip" style={{ left: pos.left, top: pos.top }}>
            {hint}
          </div>,
          document.body,
        )}
    </>
  )
}
