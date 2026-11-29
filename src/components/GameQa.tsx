import { useDeferredValue, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import GameErrata from './GameErrata'
import GameFaq, { countFaqItems, getFaqNote, getGameFaq, getUnofficialFaq } from './GameFaq'
import type { useGameErrata } from '../lib/useGameErrata'
import '../styles/gqa-tabs.css'
import '../styles/gqa-filter.css'
import '../styles/home-toolbar.css'
import '../styles/filter-sheet.css'
import { useBackClose } from '../lib/useBackClose'


// 篩選面板：和首頁一樣的底部面板（大類、主題各一個單選清單）；只在打開時才掛載，返回鍵只關這一層
function FilterSheet({
  groups,
  singleGroup,
  pickGroup,
  pickTopic,
  onGroup,
  onTopic,
  onClear,
  onClose,
}: {
  groups: { title: string; topics: { name: string; items: unknown[] }[] }[]
  singleGroup: boolean
  pickGroup: string | null
  pickTopic: string | null
  onGroup: (title: string | null) => void
  onTopic: (name: string | null) => void
  onClear: () => void
  onClose: () => void
}) {
  useBackClose(onClose, true)
  const topicGroup = singleGroup ? groups[0] : (groups.find((g) => g.title === pickGroup) ?? null)
  const row = (key: string, label: string, count: number | null, on: boolean, click: () => void) => (
    <button key={key} type="button" className="fs-row" role="radio" aria-checked={on} onClick={click}>
      <span className={`fs-box radio${on ? ' on' : ''}`}>{on ? '✓' : ''}</span>
      <span className="fs-row-label">{label}</span>
      {count !== null && <span className="fs-row-sub">{count}</span>}
    </button>
  )
  return createPortal(
    <div className="ht-backdrop gqa-fsheet-bd" onClick={onClose}>
      <div className="ht-sheet" role="dialog" aria-label="篩選" onClick={(event) => event.stopPropagation()}>
        <div className="ht-grip" aria-hidden="true" />
        <div className="ht-sheet-head">
          <strong>篩選</strong>
          <button type="button" className="ht-done" onClick={onClose}>
            完成
          </button>
        </div>
        {!singleGroup && (
          <>
            <p className="ht-tip">大類</p>
            <div className="fs-list" role="radiogroup" aria-label="大類">
              {row('all', '全部', null, pickGroup === null, () => onGroup(null))}
              {groups.map((g) =>
                row(g.title, g.title, g.topics.reduce((sum, t) => sum + t.items.length, 0), pickGroup === g.title, () =>
                  onGroup(g.title),
                ),
              )}
            </div>
          </>
        )}
        {topicGroup && (
          <>
            <p className="ht-tip">主題</p>
            <div className="fs-list" role="radiogroup" aria-label="主題">
              {row('all-topics', '全部主題', null, pickTopic === null, () => onTopic(null))}
              {topicGroup.topics.map((t) =>
                row(t.name, t.name, t.items.length, pickTopic === t.name, () => onTopic(t.name)),
              )}
            </div>
          </>
        )}
        <div className="fs-foot">
          <button type="button" className="fs-clear" onClick={onClear}>
            清除
          </button>
          <button type="button" className="fs-view" onClick={onClose}>
            完成
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
type Tab = 'faq' | 'errata' | 'bgg'

const TIP_FAQ = '出版商發布的官方問答，與規則書衝突時以官方為準。'
const TIP_ERRATA = '玩家實際玩錯後整理的常見錯誤，以及規則助手裡被認可的好答案。'
const TIP_BGG = '非官方：玩家製作的教學筆記與 BGG 討論整理，與官方衝突時以官方為準。'

// 「官方 FAQ・BGG 討論・玩錯紀錄（含我的AI回覆）」：最多三個分頁，一次只看一種資料。
// 分頁順序＝重要性：官方 FAQ → BGG 討論 → 玩錯紀錄。沒有資料的分頁不顯示（玩錯紀錄在讀取中、或你有待審／被退回的投稿時仍會顯示）。
// 「我要投稿」按鈕在彈窗標題列（GameModal），按下去用 openRequest 通知這裡切到玩錯紀錄並打開投稿視窗。
// 搜尋：分頁列最左邊一個放大鏡，按下去分頁列變搜尋框，搜的是目前所在的分頁（目前只有官方 FAQ、BGG 討論）。
// 說明文字：手機長按分頁標籤、電腦滑鼠停在標籤上才會跳出氣泡。
export default function GameQa({
  bggName,
  isAdmin,
  errataApi,
  showErrata,
  includeUnofficial = false,
  openRequest = false,
  onOpenHandled,
}: {
  bggName: string
  isAdmin: boolean
  errataApi: ReturnType<typeof useGameErrata>
  // 玩錯紀錄・我的AI回覆只有 VIP／管理者看得到（和原本的權限相同）
  showErrata: boolean
  // true＝BGG 討論也放在這裡的分頁（GameModal 要同時拿掉自己另外掛的那一區，否則會出現兩次）
  includeUnofficial?: boolean
  // 標題列「我要投稿」按下後為 true；這裡處理完會呼叫 onOpenHandled
  openRequest?: boolean
  onOpenHandled?: () => void
}) {
  const faqData = getGameFaq(bggName)
  const unofficialData = includeUnofficial ? getUnofficialFaq(bggName) : null
  const faqN = faqData ? countFaqItems(faqData) : 0
  const unoN = unofficialData ? countFaqItems(unofficialData) : 0
  const approved = errataApi.items.filter((i) => !i.status || i.status === 'approved')
  const aiN = approved.filter((i) => i.kind === 'ai_answer').length
  const errN = approved.length - aiN
  const mineOpenN = errataApi.items.filter(
    (i) => i.is_mine && (i.status === 'pending' || i.status === 'rejected'),
  ).length

  const [tab, setTab] = useState<Tab | null>(null)
  // 篩選：先選大類、再選主題（官方 FAQ 與 BGG 討論共用）；面板平常收起，選好後只剩一行摘要
  const [filterOpen, setFilterOpen] = useState(false)
  const [pickGroup, setPickGroup] = useState<string | null>(null)
  const [pickTopic, setPickTopic] = useState<string | null>(null)
  const rootRef = useRef<HTMLDivElement | null>(null)
  const [searching, setSearching] = useState(false)
  const [query, setQuery] = useState('')
  // 按「我要投稿」時，就算玩錯紀錄還是 0 筆也要出現這個分頁（投稿視窗掛在裡面）
  const [forceErrata, setForceErrata] = useState(false)
  const [submitNow, setSubmitNow] = useState(false)

  const tabs: { key: Tab; label: string; full: string; count: number | null; tip: string }[] = []
  if (faqData && faqN > 0) {
    const note = getFaqNote(bggName, 'official')
    tabs.push({
      key: 'faq',
      label: '官方 FAQ',
      full: '官方 FAQ',
      count: faqN,
      tip: note ? `${TIP_FAQ}\n${note}` : TIP_FAQ,
    })
  }
  if (unofficialData && unoN > 0) {
    const note = getFaqNote(bggName, 'unofficial')
    tabs.push({
      key: 'bgg',
      label: 'BGG 討論',
      full: 'BGG 討論',
      count: unoN,
      tip: note ? `${TIP_BGG}\n${note}` : TIP_BGG,
    })
  }
  if (showErrata && (errataApi.loading || approved.length > 0 || mineOpenN > 0 || forceErrata)) {
    tabs.push({
      key: 'errata',
      label: aiN === 0 ? '玩錯紀錄' : errN > 0 ? '玩錯・AI回覆' : '我的AI回覆',
      full: aiN === 0 ? '玩錯紀錄' : errN > 0 ? '玩錯紀錄・我的AI回覆' : '我的AI回覆',
      count: errataApi.loading ? null : approved.length,
      tip: TIP_ERRATA,
    })
  }

  const active: Tab | null = tabs.some((t) => t.key === tab) ? tab : (tabs[0]?.key ?? null)
  const canSearch = active === 'faq' || active === 'bgg'
  const filterData = active === 'bgg' ? unofficialData : active === 'faq' ? faqData : null
  const filterGroups = filterData?.groups ?? []
  const filterTopicN = filterGroups.reduce((sum, g) => sum + g.topics.length, 0)
  const canFilter = canSearch && filterTopicN >= 3
  // 只有一個大類時不顯示大類那一排，直接選主題
  const singleGroup = filterGroups.length === 1
  const topicRowGroup = singleGroup ? filterGroups[0] : (filterGroups.find((g) => g.title === pickGroup) ?? null)
  const hasFilter = pickGroup !== null || pickTopic !== null
  const filterSummary = [singleGroup ? null : pickGroup, pickTopic].filter(Boolean).join(' › ')
  // 分頁標籤先立刻切換，下面內容晚一點再換（內容多，切換時畫面才不會定住）
  const shown = useDeferredValue(active)

  // ---- 標題列「我要投稿」：切到玩錯紀錄並打開投稿視窗 ----
  useEffect(() => {
    if (!openRequest) return
    setForceErrata(true)
    setTab('errata')
    setSearching(false)
    setQuery('')
    setSubmitNow(true)
    onOpenHandled?.()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openRequest])

  // 換了篩選，內容回到最上面
  useEffect(() => {
    rootRef.current?.closest('.gm-sheet-body')?.scrollTo({ top: 0 })
  }, [pickGroup, pickTopic])

  function clearFilter() {
    setPickGroup(null)
    setPickTopic(null)
    setFilterOpen(false)
  }
  function choosePickGroup(title: string | null) {
    setPickGroup(title)
    setPickTopic(null)
    if (title === null) setFilterOpen(false)
  }
  function choosePickTopic(name: string | null) {
    setPickTopic(name)
    setFilterOpen(false)
  }

  // ---- 說明氣泡：手機長按 450ms、電腦滑鼠停 300ms ----
  const [tip, setTip] = useState<{ text: string; x: number; y: number } | null>(null)
  const timer = useRef<number | null>(null)
  const heldTip = useRef(false)

  function clearTimer() {
    if (timer.current !== null) {
      window.clearTimeout(timer.current)
      timer.current = null
    }
  }
  function hideTip() {
    clearTimer()
    setTip(null)
  }
  function showTip(el: HTMLElement, text: string) {
    const r = el.getBoundingClientRect()
    setTip({ text, x: Math.max(12, Math.min(r.left, window.innerWidth - 292)), y: r.bottom + 8 })
  }
  function armTip(el: HTMLElement, text: string, delay: number, byHold: boolean) {
    clearTimer()
    timer.current = window.setTimeout(() => {
      if (byHold) heldTip.current = true
      showTip(el, text)
    }, delay)
  }
  useEffect(() => () => clearTimer(), [])

  function changeTab(next: Tab) {
    setTab(next)
    setSearching(false)
    setQuery('')
    clearFilter()
    hideTip()
  }

  function closeSearch() {
    setSearching(false)
    setQuery('')
  }

  const searchPlaceholder =
    active === 'bgg' ? '搜尋 BGG 討論（例如：太陽能板、維護費）' : '搜尋官方 FAQ（例如：忠誠、切腹）'

  return (
    <div className="gqa" ref={rootRef}>
      {tabs.length === 0 ? (
        <p className="er-note">
          {showErrata
            ? '這款還沒有 FAQ 或玩錯紀錄。可以點右上角「我要投稿」。'
            : '這款還沒有資料。'}
        </p>
      ) : (
        <div className="gqa-bar">
          {searching && canSearch ? (
            <div className="gqa-searchbox">
              <svg className="gqa-ico" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                <circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" strokeWidth="2" />
                <path d="M16.5 16.5L21 21" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              </svg>
              <input
                type="search"
                className="gqa-search"
                autoFocus
                placeholder={searchPlaceholder}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                aria-label={searchPlaceholder}
              />
              <button type="button" className="gqa-cancel" onClick={closeSearch}>
                取消
              </button>
            </div>
          ) : (
            <>
              <button
                type="button"
                className="gqa-sbtn"
                aria-label="搜尋"
                disabled={!canSearch}
                onClick={() => setSearching(true)}
              >
                <svg className="gqa-ico" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
                  <circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" strokeWidth="2" />
                  <path d="M16.5 16.5L21 21" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                </svg>
              </button>
              <button
                type="button"
                className={`gqa-fbtn${filterOpen || hasFilter ? ' is-on' : ''}${hasFilter ? ' has-dot' : ''}`}
                aria-label="篩選"
                aria-expanded={filterOpen}
                disabled={!canFilter}
                onClick={() => setFilterOpen((open) => !open)}
              >
                <svg className="gqa-ico" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
                  <path
                    d="M4 5h16l-6 7.5V19l-4 2v-8.5z"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>
              <div className="gqa-tabs" role="tablist" aria-label="資料類型">
                {tabs.map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    role="tab"
                    className={`gqa-tab${active === t.key ? ' is-active' : ''}`}
                    aria-selected={active === t.key}
                    aria-label={t.full}
                    onPointerDown={(event) => {
                      if (event.pointerType === 'mouse') return
                      heldTip.current = false
                      armTip(event.currentTarget, t.tip, 450, true)
                    }}
                    onPointerEnter={(event) => {
                      if (event.pointerType === 'mouse') armTip(event.currentTarget, t.tip, 300, false)
                    }}
                    onPointerUp={(event) => {
                      if (event.pointerType !== 'mouse') hideTip()
                    }}
                    onPointerLeave={hideTip}
                    onPointerCancel={hideTip}
                    onBlur={hideTip}
                    onContextMenu={(event) => event.preventDefault()}
                    onClick={() => {
                      // 長按跳出氣泡後放開手指，不要順便切換分頁
                      if (heldTip.current) {
                        heldTip.current = false
                        return
                      }
                      changeTab(t.key)
                    }}
                  >
                    {t.label}
                    {t.count !== null && <span className="gqa-tab-n">{t.count}</span>}
                  </button>
                ))}
              </div>
            </>
          )}
                    {(false as boolean) && filterOpen && canFilter && !(searching && canSearch) && (
            <div className="gqa-fpanel">
              {!singleGroup && (
                <div className="gqa-chips" role="group" aria-label="大類">
                  <button
                    type="button"
                    className={`gqa-chip${pickGroup === null ? ' is-on' : ''}`}
                    onClick={() => choosePickGroup(null)}
                  >
                    全部
                  </button>
                  {filterGroups.map((g) => (
                    <button
                      key={g.title}
                      type="button"
                      className={`gqa-chip${pickGroup === g.title ? ' is-on' : ''}`}
                      onClick={() => choosePickGroup(g.title)}
                    >
                      {g.title}
                      <small>{g.topics.reduce((sum, t) => sum + t.items.length, 0)}</small>
                    </button>
                  ))}
                </div>
              )}
              {topicRowGroup && (
                <div className="gqa-chips" role="group" aria-label="主題">
                  <button
                    type="button"
                    className={`gqa-chip${pickTopic === null ? ' is-on' : ''}`}
                    onClick={() => choosePickTopic(null)}
                  >
                    全部主題
                  </button>
                  {topicRowGroup.topics.map((t) => (
                    <button
                      key={t.name}
                      type="button"
                      className={`gqa-chip${pickTopic === t.name ? ' is-on' : ''}`}
                      onClick={() => choosePickTopic(t.name)}
                    >
                      {t.name}
                      <small>{t.items.length}</small>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
          {hasFilter && !filterOpen && canFilter && (
            <div className="gqa-fsum">
              <span className="gqa-fsum-text">篩選：{filterSummary || '全部'}</span>
              <button type="button" className="gqa-fsum-x" onClick={clearFilter}>
                清除 ✕
              </button>
            </div>
          )}
        </div>
      )}
      {filterOpen && canFilter && !(searching && canSearch) && (
        <FilterSheet
          groups={filterGroups}
          singleGroup={singleGroup}
          pickGroup={pickGroup}
          pickTopic={pickTopic}
          onGroup={(title) => {
            setPickGroup(title)
            setPickTopic(null)
          }}
          onTopic={setPickTopic}
          onClear={clearFilter}
          onClose={() => setFilterOpen(false)}
        />
      )}
      {tip &&
        createPortal(
          <div role="tooltip" className="gqa-tip" style={{ left: tip.x, top: tip.y }}>
            {tip.text}
          </div>,
          document.body,
        )}

      {shown === 'faq' && faqData && (
        <section className="gqa-panel gqa-panel-faq">
          <GameFaq
            key={`${bggName}-faq`}
            bggName={bggName}
            hideSearch
            externalQuery={query}
            hideNotes
            pickGroup={pickGroup}
            pickTopic={pickTopic}
          />
        </section>
      )}

      {shown === 'bgg' && unofficialData && (
        <section className="gqa-panel gqa-panel-bgg">
          <GameFaq
            key={`${bggName}-bgg`}
            bggName={bggName}
            kind="unofficial"
            hideSearch
            externalQuery={query}
            hideNotes
            pickGroup={pickGroup}
            pickTopic={pickTopic}
          />
        </section>
      )}

      {shown === 'errata' && showErrata && (
        <section className="gqa-panel gqa-panel-errata">
          <GameErrata
            key={`${bggName}-errata`}
            bggName={bggName}
            isAdmin={isAdmin}
            embedded
            hideSubmit
            api={errataApi}
            openRequest={submitNow}
            onOpenHandled={() => setSubmitNow(false)}
          />
        </section>
      )}
    </div>
  )
}
