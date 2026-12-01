import type { ReactNode } from 'react'
import SearchToggle from './SearchToggle'
import '../styles/window-head.css'

// 視窗標題列（全站統一，〔使用者決定 2026-12-01〕）：
// 左邊標題，右邊圖示群，由右到左固定是「搜尋、篩選、排序」；沒有的就不放，搜尋永遠在最右。
// 工具圖示在標題列（分頁列的上方）。點搜尋放大鏡：輸入框展開蓋住整個標題列，按 × 清空並收起。
// 瀏覽類視窗不放 ✕（用手機返回鍵或點外面關閉）；有未儲存內容的表單類視窗傳 onClose 才顯示 ✕。
// slotRef：子元件自己管搜尋／排序狀態時，用 createPortal 把圖示放進這個位置（見 PlayersBoard）。
export default function WindowHead({
  title,
  help,
  search,
  filter,
  sort,
  onClose,
  slotRef,
}: {
  title: string
  // 標題旁的「!」說明
  help?: ReactNode
  search?: { value: string; onChange: (value: string) => void; placeholder: string }
  // active＝亮起；dot＝右上角小圓點（有套用條件）；沒傳 dot 就跟著 active
  filter?: { active: boolean; dot?: boolean; onClick: () => void }
  // 傳 <SortButton bare ... />
  sort?: ReactNode
  onClose?: () => void
  slotRef?: (el: HTMLSpanElement | null) => void
}) {
  return (
    <div className="ui-whead ui-stog-host">
      <h2 className="ui-whead-title">{title}</h2>
      {help}
      <div className="ui-whead-tools">
        {sort}
        {filter && (
          <button
            type="button"
            className={`ui-iconbtn${filter.active ? ' is-on' : ''}${(filter.dot ?? filter.active) ? ' has-dot' : ''}`}
            aria-label={(filter.dot ?? filter.active) ? '篩選，已套用條件' : '篩選'}
            onClick={filter.onClick}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M4 7h16M7 12h10M10 17h4" />
            </svg>
          </button>
        )}
        {search && (
          <SearchToggle value={search.value} onChange={search.onChange} placeholder={search.placeholder} />
        )}
        {slotRef && <span className="ui-whead-slot" ref={slotRef} />}
        {onClose && (
          <button type="button" className="ui-iconbtn" aria-label="關閉" onClick={onClose}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        )}
      </div>
    </div>
  )
}
