import { useState, type CSSProperties, type ReactNode } from 'react'

// 「N 人想玩」小字：點一下展開名單，再點一下收起（不再用長按或滑鼠停留）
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
  const has = children !== undefined && children !== null && children !== false && children !== ''

  return (
    <span className="want-tip">
      <small
        className={className}
        role={has ? 'button' : undefined}
        aria-expanded={has ? open : undefined}
        style={
          {
            ...style,
            cursor: has ? 'pointer' : undefined,
            userSelect: 'none',
            WebkitUserSelect: 'none',
            WebkitTouchCallout: 'none',
          } as CSSProperties
        }
        onContextMenu={(event) => event.preventDefault()}
        onClick={() => {
          if (has) setOpen((value) => !value)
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
