import { useState, type ReactNode } from 'react'

// 標題右側的「!」：說明文字預設隱藏，點了才展開；「!」大小跟著標題字級（比標題小）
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
            // 外層透明、多出的內距只用來加大點擊範圍（負 margin 抵銷，版面不變）；看得到的圓圈是裡面的 span，大小跟著標題字級、比標題小
            style={{
              flex: 'none',
              padding: 7,
              margin: -7,
              border: 'none',
              background: 'transparent',
              color: 'inherit',
              font: 'inherit',
              cursor: 'pointer',
            }}
          >
            <span
              aria-hidden="true"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: '0.95em',
                height: '0.95em',
                border: '1.5px solid currentColor',
                borderRadius: '50%',
                background: open ? 'rgba(128,128,128,0.2)' : 'transparent',
                fontSize: '0.8em',
                fontWeight: 800,
                lineHeight: 1,
                opacity: 0.7,
              }}
            >
              !
            </span>
          </button>
        )}
        {tools && <span style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 6 }}>{tools}</span>}
      </Tag>
      {open && help && <p className={noteClass}>{help}</p>}
    </>
  )
}
