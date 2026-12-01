import type { ReactNode } from 'react'
import SearchToggle from './SearchToggle'
import { FilterIcon } from './ToolIcons'
import DesktopClose from './DesktopClose'
import '../styles/window-head.css'

// 視窗標題列（全站統一，〔使用者決定 2026-12-01〕）：
// 左邊標題，右邊圖示群，由右到左固定是「搜尋、篩選、排序、專屬按鈕」；沒有的就不放，搜尋永遠在最右。
// 工具圖示在標題列（分頁列的上方）。點搜尋放大鏡：輸入框展開蓋住整個標題列，按 × 清空並收起。
// onClose：右上角 ✕（在搜尋右邊、最右）。只有電腦版顯示，手機用返回鍵或點外面關閉（見 DesktopClose）。
// slotRef：子元件自己管搜尋／排序狀態時，用 createPortal 把圖示放進這個位置（見 PlayersBoard）。
export default function WindowHead({
  title,
  help,
  search,
  filter,
  lead,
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
  // 專屬按鈕（＋ 新增、＋ 寫心得等），固定放在排序／篩選／搜尋的左邊
  lead?: ReactNode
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
        {lead}
        {sort}
        {filter && (
          <button
            type="button"
            className={`ui-iconbtn${filter.active ? ' is-on' : ''}${(filter.dot ?? filter.active) ? ' has-dot' : ''}`}
            aria-label={(filter.dot ?? filter.active) ? '篩選，已套用條件' : '篩選'}
            onClick={filter.onClick}
          >
            <FilterIcon />
          </button>
        )}
        {search && (
          <SearchToggle value={search.value} onChange={search.onChange} placeholder={search.placeholder} />
        )}
        {slotRef && <span className="ui-whead-slot" ref={slotRef} />}
        {onClose && <DesktopClose onClick={onClose} />}
      </div>
    </div>
  )
}
