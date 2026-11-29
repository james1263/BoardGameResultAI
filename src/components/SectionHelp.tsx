import { useState, type ReactNode } from 'react'

// 標題右側的「!」：說明文字預設隱藏，點了才展開
export default function SectionHelp({
  tag = 'h4',
  className,
  title,
  help,
  noteClass = 'loy-admin-note',
}: {
  tag?: 'h3' | 'h4'
  className?: string
  title: ReactNode
  help?: ReactNode
  noteClass?: string
}) {
  const [open, setOpen] = useState(false)
  const Tag = tag
  return (
    <>
      <Tag className={className} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <span>{title}</span>
        {help && (
          <button
            type="button"
            aria-label="說明"
            aria-expanded={open}
            onClick={() => setOpen((value) => !value)}
            style={{
              flex: 'none',
              width: 22,
              height: 22,
              padding: 0,
              border: '1.5px solid currentColor',
              borderRadius: '50%',
              background: open ? 'rgba(128,128,128,0.2)' : 'transparent',
              color: 'inherit',
              font: 'inherit',
              fontSize: 13,
              fontWeight: 800,
              lineHeight: 1,
              opacity: 0.7,
              cursor: 'pointer',
            }}
          >
            !
          </button>
        )}
      </Tag>
      {open && help && <p className={noteClass}>{help}</p>}
    </>
  )
}
