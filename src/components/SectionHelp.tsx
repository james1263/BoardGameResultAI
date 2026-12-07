import { useState, type ReactNode } from 'react'

// 標題右側的「!」：說明文字預設隱藏，點了才展開
// tools：標題列最右邊要放的工具（例如 SearchToggle）；有給時標題列就是搜尋的 ui-stog-host，展開時蓋滿整列
export default function SectionHelp({
  tag = 'h4',
  className,
  title,
  help,
  noteClass = 'loy-admin-note',
  tools,
}: {
  tag?: 'h3' | 'h4'
  className?: string
  title: ReactNode
  help?: ReactNode
  noteClass?: string
  tools?: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const Tag = tag
  return (
    <>
      <Tag
        className={tools ? `${className ? `${className} ` : ''}ui-stog-host` : className}
        style={{ display: 'flex', alignItems: 'center', gap: 8, ...(tools ? { position: 'relative' } : {}) }}
      >
        <span>{title}</span>
        {help && (
          <button
            type="button"
            aria-label="說明"
            aria-expanded={open}
            onClick={() => setOpen((value) => !value)}
            style={{
              flex: 'none',
              position: 'relative',
              width: 18,
              height: 18,
              padding: 0,
              border: '1.5px solid currentColor',
              borderRadius: '50%',
              background: open ? 'rgba(128,128,128,0.2)' : 'transparent',
              color: 'inherit',
              font: 'inherit',
              fontSize: 11,
              fontWeight: 800,
              lineHeight: 1,
              opacity: 0.7,
              cursor: 'pointer',
            }}
          >
            !
          </button>
        )}
        {tools && <span style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 6 }}>{tools}</span>}
      </Tag>
      {open && help && <p className={noteClass}>{help}</p>}
    </>
  )
}
