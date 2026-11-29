import { useRef, useState, type CSSProperties, type ReactNode } from 'react'

// 「N 人想玩」小字：不另外放 ▾，滑鼠停留或手機長按（約 0.45 秒）才顯示是誰
export default function WantTip({
  label,
  children,
  className,
  style,
}: {
  label: string
  children?: ReactNode
  className?: string
  style?: CSSProperties
}) {
  const [open, setOpen] = useState(false)
  const timer = useRef<number | null>(null)
  const has = children !== undefined && children !== null && children !== false && children !== ''

  function clear() {
    if (timer.current !== null) {
      window.clearTimeout(timer.current)
      timer.current = null
    }
  }

  return (
    <span className="want-tip">
      <small
        className={className}
        style={
          {
            ...style,
            cursor: has ? 'help' : undefined,
            userSelect: 'none',
            WebkitTouchCallout: 'none',
          } as CSSProperties
        }
        onPointerEnter={(event) => {
          if (has && event.pointerType === 'mouse') setOpen(true)
        }}
        onPointerLeave={(event) => {
          if (event.pointerType === 'mouse') setOpen(false)
          clear()
        }}
        onPointerDown={(event) => {
          if (!has || event.pointerType === 'mouse') return
          clear()
          timer.current = window.setTimeout(() => {
            setOpen((value) => !value)
            timer.current = null
          }, 450)
        }}
        onPointerUp={clear}
        onPointerCancel={clear}
        onContextMenu={(event) => event.preventDefault()}
        onClick={() => {
          if (open) setOpen(false)
        }}
      >
        {label}
      </small>
      {open && has && (
        <small style={{ display: 'block', marginTop: 4, color: '#6b5a3c', lineHeight: 1.6 }}>
          {children}
        </small>
      )}
    </span>
  )
}
