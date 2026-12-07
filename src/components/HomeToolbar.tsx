import {
  useEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import {
  MINE_GROUP_LABELS,
  NEW_GAME_DAYS,
  RATING_FILTERS,
  RATING_FILTER_LABELS,
  isSortKeyAllowed,
  type ExtraSort,
  type MineGroup,
  type RatingFilter,
  type SortKey,
  type ViewMode,
} from '../lib/libraryTypes'
import { useBackClose } from '../lib/useBackClose'
import { TOOL_ICON_KEYS, type MineMode, type MineModes, type ToolIconKey } from '../lib/filterStorage'
import ViewToggle from './ViewToggle'
import '../styles/home-toolbar.css'
import '../styles/filter-sheet.css'
import '../styles/ht-tooltip.css'

const MAX_EXTRA_SORTS = 2

// 圖示列上有「只看／隱藏」模式的兩顆按鈕
type MineKey = 'want' | 'played'

function optionList(isAdmin: boolean, showMyScores: boolean) {
  const list: { value: SortKey; label: string }[] = []
  if (isAdmin) {
    list.push(
      { value: 'rankingEngine', label: 'Ranking engine' },
      { value: 'classicGameRanking', label: '常玩遊戲排名' },
      { value: 'scoreRank', label: '綜合分數' },
    )
  } else {
    list.push({ value: 'rankingEngine', label: '預設排序' })
    if (showMyScores) {
      list.push(
        { value: 'myOverall', label: '我的整體分數' },
        { value: 'myComposite', label: '我的綜合評分' },
      )
    }
  }
  list.push(
    { value: 'name', label: '桌遊名稱' },
    { value: 'bggScore', label: 'BGG 分數' },
    { value: 'bggDifficulty', label: 'BGG 難度' },
    { value: 'bggTime', label: '遊戲時間' },
  )
  return list
}

const svgProps = {
  width: 22,
  height: 22,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
}

function SearchIcon() {
  return (
    <svg {...svgProps}>
      <circle cx="11" cy="11" r="6.5" />
      <path d="M16 16l4.5 4.5" />
    </svg>
  )
}

function SortIcon() {
  return (
    <svg {...svgProps}>
      <path d="M8 5v14M8 19l-3-3M8 19l3-3" />
      <path d="M16 19V5M16 5l-3 3M16 5l3 3" />
    </svg>
  )
}

function FilterIcon() {
  return (
    <svg {...svgProps}>
      <path d="M4 7h16M7 12h10M10 17h4" />
    </svg>
  )
}

function SlidersIcon() {
  return (
    <svg {...svgProps}>
      <path d="M4 8h9M17 8h3M4 16h3M11 16h9" />
      <circle cx="15" cy="8" r="2" />
      <circle cx="9" cy="16" r="2" />
    </svg>
  )
}

function ChatIcon() {
  return (
    <svg {...svgProps}>
      <path d="M5 5h14a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-8l-4.5 3.5V16H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z" />
    </svg>
  )
}

function HeartIcon({ filled, slash = false }: { filled: boolean; slash?: boolean }) {
  return (
    <svg {...svgProps} width={20} height={20} fill={filled ? 'currentColor' : 'none'}>
      <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />
      {slash && <path d="M4 4l16 16" />}
    </svg>
  )
}

function CheckIcon({ slash = false }: { slash?: boolean }) {
  return (
    <svg {...svgProps} width={20} height={20} strokeWidth={2.4}>
      <path d="M5 12.5l4.5 4.5L19 7.5" />
      {slash && <path d="M4 4l16 16" />}
    </svg>
  )
}

function Sheet({
  title,
  onClose,
  children,
}: {
  title: string
  onClose: () => void
  children: ReactNode
}) {
  useBackClose(onClose, true)
  return createPortal(
    <div className="ht-backdrop" onClick={onClose}>
      <div
        className="ht-sheet"
        role="dialog"
        aria-label={title}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="ht-grip" aria-hidden="true" />
        <div className="ht-sheet-head">
          <strong>{title}</strong>
        </div>
        <div className="ht-sheet-body">{children}</div>
      </div>
    </div>,
    document.body,
  )
}

export default function HomeToolbar({
  searchText,
  onSearchChange,
  sortBy,
  onSortByChange,
  sortDirection,
  onToggleDirection,
  extraSorts,
  onExtraSortsChange,
  isAdmin,
  hasSession,
  filterCount,
  onOpenFilter,
  showNew,
  onShowNewChange,
  showCardInfo,
  onShowCardInfoChange,
  showCategory = true,
  onShowCategoryChange,
  viewMode,
  onViewModeChange,
  hiddenGroups,
  onHiddenGroupsChange,
  onlyGroups,
  onOnlyGroupsChange,
  mineModes,
  onMineModesChange,
  groupByMine,
  onGroupByMineChange,
  ratingFilter,
  onRatingFilterChange,
  canFilterByRating,
  showBoard,
  boardBadge,
  onOpenBoard,
  rightSlot,
  visible = true,
  pinToolbar = true,
  onPinToolbarChange,
  hiddenIcons = [],
  onHiddenIconsChange,
}: {
  searchText: string
  onSearchChange: (value: string) => void
  sortBy: SortKey
  onSortByChange: (value: SortKey) => void
  sortDirection: 'asc' | 'desc'
  onToggleDirection: () => void
  extraSorts: ExtraSort[]
  onExtraSortsChange: (next: ExtraSort[]) => void
  isAdmin: boolean
  hasSession: boolean
  filterCount: number
  onOpenFilter: () => void
  showNew: boolean
  onShowNewChange: (value: boolean) => void
  showCardInfo: boolean
  onShowCardInfoChange: (value: boolean) => void
  showCategory?: boolean
  onShowCategoryChange?: (value: boolean) => void
  viewMode: ViewMode
  onViewModeChange: (mode: ViewMode) => void
  hiddenGroups: MineGroup[]
  onHiddenGroupsChange: (next: MineGroup[]) => void
  // 只看（可複選）；和隱藏勾到同一項會是空白
  onlyGroups: MineGroup[]
  onOnlyGroupsChange: (next: MineGroup[]) => void
  // 想玩／已玩按鈕目前是「只看」還是「隱藏」模式（關掉按鈕後仍保留）
  mineModes: MineModes
  onMineModesChange: (next: MineModes) => void
  groupByMine: boolean
  onGroupByMineChange: (value: boolean) => void
  // 評分狀態（我評過／我還沒評）：屬於「我的紀錄」，所以放在屬性面板
  ratingFilter: RatingFilter
  onRatingFilterChange: (value: RatingFilter) => void
  canFilterByRating: boolean
  // 留言板圖示（VIP／管理者才有）
  showBoard?: boolean
  boardBadge?: string | number | null
  onOpenBoard?: () => void
  // 靠右的其他按鈕（小工具）
  rightSlot?: ReactNode
  // 圖示列是否畫出來（沒常駐又沒按「⋯」展開時為 false）
  visible?: boolean
  pinToolbar?: boolean
  onPinToolbarChange?: (value: boolean) => void
  // 圖示列裡被隱藏的圖示（「屬性」固定顯示）
  hiddenIcons?: ToolIconKey[]
  onHiddenIconsChange?: (next: ToolIconKey[]) => void
}) {
  const [searchOpen, setSearchOpen] = useState(false)
  const [panel, setPanel] = useState<'sort' | 'props' | null>(null)
  // 屬性面板的第二層：main＝一般設定、icons＝挑圖示列要顯示哪些圖示、mine＝我的紀錄（點開才看，面板不會太高）
  const [propsPage, setPropsPage] = useState<'main' | 'icons' | 'mine'>('main')
  const inputRef = useRef<HTMLInputElement | null>(null)

  // 手機長按圖示 0.45 秒顯示名字（電腦版靠 CSS 的滑鼠移上去）；長按後放開不會觸發點擊
  const lpTimer = useRef<number | null>(null)
  const lpFired = useRef(false)
  function lpClear() {
    if (lpTimer.current !== null) {
      window.clearTimeout(lpTimer.current)
      lpTimer.current = null
    }
  }
  function lpStart(event: ReactPointerEvent<HTMLDivElement>) {
    lpFired.current = false
    lpClear()
    const btn = (event.target as HTMLElement).closest('.ht-btn') as HTMLElement | null
    // 小工具按鈕自己有長按選單，不處理
    if (!btn || btn.classList.contains('gt-launch-icon')) return
    // 想玩／已玩按鈕：長按在「只看」和「隱藏」之間切換（滑鼠也能長按）
    const mineKey = btn.dataset.mine
    if (mineKey === 'want' || mineKey === 'played') {
      lpTimer.current = window.setTimeout(() => {
        lpTimer.current = null
        lpFired.current = true
        holdMine(mineKey)
      }, 450)
      return
    }
    if (event.pointerType === 'mouse') return
    lpTimer.current = window.setTimeout(() => {
      lpTimer.current = null
      lpFired.current = true
      btn.classList.add('ht-show-tip')
      window.setTimeout(() => btn.classList.remove('ht-show-tip'), 1800)
    }, 450)
  }
  function lpSwallowClick(event: ReactMouseEvent<HTMLDivElement>) {
    if (lpFired.current) {
      lpFired.current = false
      event.stopPropagation()
      event.preventDefault()
    }
  }

  const searching = searchOpen || searchText !== ''
  useEffect(() => {
    if (searchOpen) inputRef.current?.focus()
  }, [searchOpen])

  const options = optionList(isAdmin, hasSession)
  const activeExtras = extraSorts.filter(
    (s) => s.key !== sortBy && isSortKeyAllowed(s.key, isAdmin, hasSession),
  )
  const usedKeys = [sortBy, ...activeExtras.map((s) => s.key)]
  const sortCount = 1 + activeExtras.length

  function shownDir(key: SortKey, dir: 'asc' | 'desc'): 'asc' | 'desc' {
    // 綜合分數內部由小到大等於畫面上由大到小，標示要反過來
    if (key !== 'scoreRank') return dir
    return dir === 'asc' ? 'desc' : 'asc'
  }
  function dirLabel(key: SortKey, dir: 'asc' | 'desc') {
    return shownDir(key, dir) === 'asc' ? '升冪 ↑' : '降冪 ↓'
  }

  // 「只看」「隱藏」各存一份，和「屬性 › 我的紀錄」裡的勾選是同一份狀態
  const MINE_ROW_GROUPS: MineKey[] = ['want', 'played']
  const inHidden = (g: MineGroup) => hiddenGroups.includes(g)
  const inOnly = (g: MineGroup) => onlyGroups.includes(g)
  const without = (list: MineGroup[], g: MineGroup) => list.filter((x) => x !== g)
  const withItem = (list: MineGroup[], g: MineGroup) =>
    list.includes(g) ? list : [...list, g]
  const mineActive = (g: MineGroup) => inHidden(g) || inOnly(g)
  // 圖示列按鈕的模式（存起來，按鈕關掉也不會變回「只看」）：隱藏模式顯示斜線圖示
  const mineMode = (g: MineKey): MineMode => mineModes[g]
  const mineConflict = MINE_ROW_GROUPS.some((g) => inHidden(g) && inOnly(g))
  function setMode(group: MineKey, mode: MineMode) {
    if (mineModes[group] !== mode) onMineModesChange({ ...mineModes, [group]: mode })
  }
  // 點一下：用目前的模式開／關
  function tapMine(group: MineKey) {
    if (mineActive(group)) {
      onOnlyGroupsChange(without(onlyGroups, group))
      onHiddenGroupsChange(without(hiddenGroups, group))
      return
    }
    if (mineModes[group] === 'hide') {
      onHiddenGroupsChange(withItem(hiddenGroups, group))
    } else {
      onOnlyGroupsChange(withItem(onlyGroups, group))
    }
  }
  // 長按：在「只看」和「隱藏」之間切換，並馬上套用
  function holdMine(group: MineKey) {
    const next: MineMode = mineModes[group] === 'hide' ? 'only' : 'hide'
    onMineModesChange({ ...mineModes, [group]: next })
    if (next === 'only') {
      onHiddenGroupsChange(without(hiddenGroups, group))
      onOnlyGroupsChange(withItem(onlyGroups, group))
    } else {
      onOnlyGroupsChange(without(onlyGroups, group))
      onHiddenGroupsChange(withItem(hiddenGroups, group))
    }
  }
  // 面板裡勾選時，圖示列按鈕的模式跟著同步
  function toggleHidden(group: MineKey) {
    const on = !inHidden(group)
    onHiddenGroupsChange(on ? withItem(hiddenGroups, group) : without(hiddenGroups, group))
    if (on) setMode(group, 'hide')
  }
  function toggleOnly(group: MineKey) {
    const on = !inOnly(group)
    onOnlyGroupsChange(on ? withItem(onlyGroups, group) : without(onlyGroups, group))
    if (on) setMode(group, 'only')
  }

  function updateExtra(index: number, patch: Partial<ExtraSort>) {
    onExtraSortsChange(
      activeExtras.map((s, i) => (i === index ? { ...s, ...patch } : s)),
    )
  }

  function addSort() {
    const next = options.find((o) => !usedKeys.includes(o.value))
    if (!next) return
    onExtraSortsChange([...activeExtras, { key: next.value, direction: 'asc' }])
  }

  if (!visible) return null

  const showIcon = (key: ToolIconKey) => !hiddenIcons.includes(key)
  // 屬性面板裡列出的圖示（只列這個人看得到的）
  const iconChoices: { key: ToolIconKey; label: string }[] = [
    { key: 'search', label: '搜尋' },
    { key: 'sort', label: '排序' },
    { key: 'filter', label: '篩選' },
    ...(hasSession
      ? [
          { key: 'want' as const, label: '只看想玩' },
          { key: 'played' as const, label: '只看已玩' },
        ]
      : []),
    ...(showBoard ? [{ key: 'board' as const, label: '留言板' }] : []),
    { key: 'tools', label: '小工具' },
  ]
  const allIconsShown = iconChoices.every((c) => showIcon(c.key))
  // 「我的紀錄」第二層裡有幾項不是預設值（顯示在屬性面板那一列右邊）
  const mineCount =
    Number(groupByMine) +
    hiddenGroups.length +
    onlyGroups.length +
    Number(ratingFilter !== 'all')
  function toggleIcon(key: ToolIconKey) {
    onHiddenIconsChange?.(
      hiddenIcons.includes(key)
        ? hiddenIcons.filter((k) => k !== key)
        : [...hiddenIcons, key],
    )
  }
  function setAllIcons(show: boolean) {
    // 勾「全部顯示」＝全開；取消＝先全部隱藏，再自己勾想要的
    onHiddenIconsChange?.(show ? [] : TOOL_ICON_KEYS.filter((k) => iconChoices.some((c) => c.key === k)))
  }

  return (
    <div className="ht-wrap">
      <div
        className="ht-bar"
        role="toolbar"
        aria-label="搜尋、排序與篩選"
        onPointerDown={lpStart}
        onPointerUp={lpClear}
        onPointerCancel={lpClear}
        onClickCapture={lpSwallowClick}
        onContextMenu={(event) => {
          if (lpFired.current || lpTimer.current !== null) event.preventDefault()
        }}
      >
        <div className="ht-icons">
          {showIcon('search') && (
            <button
              type="button"
              className={`ht-btn ${searching ? 'on' : ''}`}
              aria-label="搜尋"
              aria-expanded={searching}
              onClick={() => {
                if (searching) {
                  onSearchChange('')
                  setSearchOpen(false)
                } else {
                  setSearchOpen(true)
                }
              }}
            >
              <SearchIcon />
            </button>
          )}
          {showIcon('sort') && (
            <button
              type="button"
              className={`ht-btn ${sortCount > 1 || sortBy !== 'rankingEngine' ? 'on' : ''}`}
              aria-label="排序"
              onClick={() => setPanel('sort')}
            >
              <SortIcon />
              {sortCount > 1 && <span className="ht-badge">{sortCount}</span>}
            </button>
          )}
          {showIcon('filter') && (
            <button
              type="button"
              className={`ht-btn ${filterCount > 0 ? 'on' : ''}`}
              aria-label={filterCount > 0 ? `篩選，已套用 ${filterCount} 項` : '篩選'}
              onClick={onOpenFilter}
            >
              <FilterIcon />
              {filterCount > 0 && <span className="ht-badge">{filterCount}</span>}
            </button>
          )}
          <button
            type="button"
            className="ht-btn"
            aria-label="屬性"
            onClick={() => setPanel('props')}
          >
            <SlidersIcon />
          </button>
        </div>

        {hasSession && (showIcon('want') || showIcon('played')) && (
          <div className="ht-mine" role="group" aria-label="只看或隱藏想玩、已玩（長按切換）">
            {showIcon('want') && (
              <button
                type="button"
                className={`ht-btn ht-mini ${mineActive('want') ? 'on' : ''}`}
                data-mine="want"
                aria-label={mineMode('want') === 'hide' ? '隱藏想玩' : '只看想玩'}
                aria-pressed={mineActive('want')}
                onClick={() => tapMine('want')}
              >
                <HeartIcon
                  filled={mineActive('want') && mineMode('want') === 'only'}
                  slash={mineMode('want') === 'hide'}
                />
              </button>
            )}
            {showIcon('played') && (
              <button
                type="button"
                className={`ht-btn ht-mini ${mineActive('played') ? 'on' : ''}`}
                data-mine="played"
                aria-label={mineMode('played') === 'hide' ? '隱藏已玩' : '只看已玩'}
                aria-pressed={mineActive('played')}
                onClick={() => tapMine('played')}
              >
                <CheckIcon slash={mineMode('played') === 'hide'} />
              </button>
            )}
          </div>
        )}

        <div className="ht-right">
          {showBoard && showIcon('board') && (
            <button
              type="button"
              className="ht-btn"
              aria-label={boardBadge ? `留言板，${boardBadge} 則新討論` : '留言板'}
              onClick={onOpenBoard}
            >
              <ChatIcon />
              {boardBadge ? <span className="ht-badge">{boardBadge}</span> : null}
            </button>
          )}
          {showIcon('tools') && rightSlot}
        </div>

        {searching && (
          <label className="ht-search">
            <input
              ref={inputRef}
              type="search"
              placeholder="搜尋桌遊名稱，例如：璀璨寶石"
              value={searchText}
              onChange={(event) => onSearchChange(event.target.value)}
              aria-label="搜尋桌遊名稱"
            />
            {searchText !== '' && (
              <button
                type="button"
                className="ui-stog-x"
                aria-label="清除文字"
                onClick={(event) => {
                  event.preventDefault()
                  onSearchChange('')
                  inputRef.current?.focus()
                }}
              >
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            )}
          </label>
        )}
      </div>

      {panel === 'sort' && (
        <Sheet title="排序" onClose={() => setPanel(null)}>
          <p className="ht-tip">上一層相同時，才看下一層。</p>

          <div className="ht-row">
            <span className="ht-step">先依</span>
            <select
              value={sortBy}
              aria-label="第 1 層排序依據"
              onChange={(event) => onSortByChange(event.target.value as SortKey)}
            >
              {options
                .filter((o) => o.value === sortBy || !usedKeys.includes(o.value))
                .map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
            </select>
            <button type="button" className="ht-dir" onClick={onToggleDirection}>
              {dirLabel(sortBy, sortDirection)}
            </button>
          </div>

          {activeExtras.map((level, index) => (
            <div className="ht-row" key={index}>
              <span className="ht-step">然後</span>
              <select
                value={level.key}
                aria-label={`第 ${index + 2} 層排序依據`}
                onChange={(event) =>
                  updateExtra(index, { key: event.target.value as SortKey })
                }
              >
                {options
                  .filter((o) => o.value === level.key || !usedKeys.includes(o.value))
                  .map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
              </select>
              <button
                type="button"
                className="ht-dir"
                onClick={() =>
                  updateExtra(index, {
                    direction: level.direction === 'asc' ? 'desc' : 'asc',
                  })
                }
              >
                {dirLabel(level.key, level.direction)}
              </button>
              <button
                type="button"
                className="ht-x"
                aria-label="移除這層排序"
                onClick={() =>
                  onExtraSortsChange(activeExtras.filter((_, i) => i !== index))
                }
              >
                ×
              </button>
            </div>
          ))}

          {activeExtras.length < MAX_EXTRA_SORTS && (
            <button type="button" className="ht-add" onClick={addSort}>
              ＋ 新增排序
            </button>
          )}
        </Sheet>
      )}

      {panel === 'props' && (
        <Sheet
          title={
            propsPage === 'icons'
              ? '圖示列顯示的圖示'
              : propsPage === 'mine'
                ? '我的紀錄'
                : '屬性'
          }
          onClose={() => {
            setPanel(null)
            setPropsPage('main')
          }}
        >
          {propsPage === 'icons' ? (
            <>
              <button type="button" className="ht-add" onClick={() => setPropsPage('main')}>
                ‹ 返回屬性
              </button>
              <label className="ht-prop-row">
                <span>全部顯示</span>
                <input
                  type="checkbox"
                  checked={allIconsShown}
                  onChange={(event) => setAllIcons(event.target.checked)}
                />
              </label>
              <label className="ht-prop-row">
                <span>屬性（固定顯示）</span>
                <input type="checkbox" checked disabled />
              </label>
              {iconChoices.map((choice) => (
                <label className="ht-prop-row" key={choice.key}>
                  <span>{choice.label}</span>
                  <input
                    type="checkbox"
                    checked={showIcon(choice.key)}
                    onChange={() => toggleIcon(choice.key)}
                  />
                </label>
              ))}
            </>
          ) : propsPage === 'mine' ? (
            <>
              <button type="button" className="ht-add" onClick={() => setPropsPage('main')}>
                ‹ 返回屬性
              </button>
              <label className="ht-prop-row">
                <span>依我的紀錄分區</span>
                <input
                  type="checkbox"
                  checked={groupByMine}
                  onChange={(event) => onGroupByMineChange(event.target.checked)}
                />
              </label>
              {MINE_ROW_GROUPS.map((group) => (
                <label className="ht-prop-row" key={`hide-${group}`}>
                  <span>隱藏「{MINE_GROUP_LABELS[group]}」</span>
                  <input
                    type="checkbox"
                    checked={inHidden(group)}
                    onChange={() => toggleHidden(group)}
                  />
                </label>
              ))}
              {MINE_ROW_GROUPS.map((group) => (
                <label className="ht-prop-row" key={`only-${group}`}>
                  <span>只看「{MINE_GROUP_LABELS[group]}」</span>
                  <input
                    type="checkbox"
                    checked={inOnly(group)}
                    onChange={() => toggleOnly(group)}
                  />
                </label>
              ))}
              {mineConflict && (
                <p className="fs-tip">「隱藏」和「只看」勾到同一項，畫面會是空白。</p>
              )}
              <div className="ht-prop-row ht-rating-label">
                <span>評分狀態</span>
              </div>
              {!canFilterByRating && (
                <p className="fs-tip">評分資料讀取完成後才能使用。</p>
              )}
              <div
                className="fs-seg ht-rating-seg"
                role="radiogroup"
                aria-label="評分狀態"
              >
                {RATING_FILTERS.map((value) => (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={ratingFilter === value}
                    className={ratingFilter === value ? 'on' : ''}
                    disabled={!canFilterByRating && value !== 'all'}
                    onClick={() => onRatingFilterChange(value)}
                  >
                    {RATING_FILTER_LABELS[value]}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <>
              <div className="ht-prop-row">
                <span>版面</span>
                <ViewToggle viewMode={viewMode} onChange={onViewModeChange} />
              </div>
              <label className="ht-prop-row">
                <span>顯示新遊戲（{NEW_GAME_DAYS} 天內加入）</span>
                <input
                  type="checkbox"
                  checked={showNew}
                  onChange={(event) => onShowNewChange(event.target.checked)}
                />
              </label>
              <label className="ht-prop-row">
                <span>顯示卡片文字</span>
                <input
                  type="checkbox"
                  checked={showCardInfo}
                  onChange={(event) => onShowCardInfoChange(event.target.checked)}
                />
              </label>
              {onShowCategoryChange && (
                <label className="ht-prop-row">
                  <span>顯示遊戲類型（封面上）</span>
                  <input
                    type="checkbox"
                    checked={showCategory}
                    onChange={(event) => onShowCategoryChange(event.target.checked)}
                  />
                </label>
              )}
              {hasSession && (
                <button
                  type="button"
                  className="ht-prop-row ht-prop-link"
                  onClick={() => setPropsPage('mine')}
                >
                  <span>我的紀錄</span>
                  <span className="ht-prop-val">
                    {mineCount === 0 ? '預設' : `${mineCount} 項設定`} ›
                  </span>
                </button>
              )}
              {onPinToolbarChange && (
                <label className="ht-prop-row">
                  <span>圖示列常駐（關閉後收進右上角「⋯」）</span>
                  <input
                    type="checkbox"
                    checked={pinToolbar}
                    onChange={(event) => onPinToolbarChange(event.target.checked)}
                  />
                </label>
              )}
              {onHiddenIconsChange && (
                <button
                  type="button"
                  className="ht-prop-row ht-prop-link"
                  onClick={() => setPropsPage('icons')}
                >
                  <span>圖示列顯示的圖示</span>
                  <span className="ht-prop-val">
                    {allIconsShown
                      ? '全部'
                      : `${iconChoices.filter((c) => showIcon(c.key)).length + 1} 個`}{' '}
                    ›
                  </span>
                </button>
              )}
            </>
          )}
        </Sheet>
      )}
    </div>
  )
}
