import { useState } from 'react'
import { createPortal } from 'react-dom'
import '../styles/sort-sheet.css'

export type SortFieldOption = { key: string; label: string }

// 共用排序按鈕：平常只有一顆圖示，點了從底部跳出面板（排序依據、方向）。
// 全站統一用它，不要再放文字鈕（「↓ 高→低」）或下拉選單。
export default function SortButton({
    fields,
    field,
    reversed,
    directions,
    onChange,
    bare = false,
}: {
    // bare：放在視窗標題列時用，沒有外框、跟搜尋／篩選圖示同大小
    bare?: boolean
    fields: SortFieldOption[]
    field: string
    reversed: boolean
    // 回傳 [預設方向的字, 反向的字]
    directions: (field: string) => [string, string]
    onChange: (field: string, reversed: boolean) => void
}) {
    const [open, setOpen] = useState(false)
    const dir = directions(field)

    return (
        <>
            <button
                type="button"
                className={bare ? 'ui-iconbtn' : 'ui-sortbtn'}
                aria-label="排序"
                aria-haspopup="dialog"
                aria-expanded={open}
                onClick={() => setOpen(true)}
            >
                <svg
                    viewBox="0 0 24 24"
                    width="20"
                    height="20"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                >
                    <path d="M4 7h16M7 12h10M10 17h4" />
                </svg>
            </button>
            {open &&
                createPortal(
                    <div className="ui-sheet-backdrop" onClick={() => setOpen(false)}>
                        <div
                            className="ui-sheet"
                            role="dialog"
                            aria-modal="true"
                            aria-label="排序"
                            onClick={(event) => event.stopPropagation()}
                        >
                            <div className="ui-sheet-head">
                                <h3>排序</h3>
                                <button
                                    type="button"
                                    className="ui-sheet-x"
                                    aria-label="關閉"
                                    onClick={() => setOpen(false)}
                                >
                                    ×
                                </button>
                            </div>
                            {fields.length > 1 && (
                                <>
                                    <p className="ui-sheet-label">排序依據</p>
                                    <div className="ui-sheet-opts">
                                        {fields.map((item) => (
                                            <button
                                                key={item.key}
                                                type="button"
                                                className={`ui-sheet-opt ${item.key === field ? 'on' : ''}`}
                                                aria-pressed={item.key === field}
                                                onClick={() => onChange(item.key, false)}
                                            >
                                                {item.label}
                                            </button>
                                        ))}
                                    </div>
                                </>
                            )}
                            <p className="ui-sheet-label">方向</p>
                            <div className="ui-sheet-opts two">
                                <button
                                    type="button"
                                    className={`ui-sheet-opt ${!reversed ? 'on' : ''}`}
                                    aria-pressed={!reversed}
                                    onClick={() => onChange(field, false)}
                                >
                                    {dir[0]}
                                </button>
                                <button
                                    type="button"
                                    className={`ui-sheet-opt ${reversed ? 'on' : ''}`}
                                    aria-pressed={reversed}
                                    onClick={() => onChange(field, true)}
                                >
                                    {dir[1]}
                                </button>
                            </div>
                        </div>
                    </div>,
                    document.body,
                )}
        </>
    )
}
