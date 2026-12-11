import { memo, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { getCachedQuickReview, loadQuickReview, type QuickReviewData } from '../data/quickReview'
import type { ReviewSection } from '../data/quickReview/risingSun'
import '../styles/quick-review.css'
import TermText, { TermViewProvider, stripTerms } from './TermText'
import SearchToggle from './SearchToggle'
import TermGallery from './TermGallery'
import { getQuickReviewGalleries } from '../data/quickReview/galleries'
import { useVip } from '../lib/useVip'
import { useBackClose } from '../lib/useBackClose'

// memo：面板打字、勾選時，不重畫整份內容（內容很多，會卡）
const Items = memo(function Items({ section }: { section: ReviewSection }) {
  return (
    <ul className="qr-list">
      {section.items.map((item, i) => (
        <li key={i} className="qr-item">
          <span className="qr-text">
            {item.label && (
              <b className="qr-label">
                <TermText text={item.label} />
              </b>
            )}
            <TermText text={item.text} />
          </span>
          <span className="qr-src">{item.src}</span>
        </li>
      ))}
    </ul>
  )
})

// 關鍵字（空白分隔，全部都要出現）比對區塊標題與內文
function sectionMatches(section: ReviewSection, query: string): boolean {
  if (query === '') return true
  const hay = [section.title, ...section.items.map((item) => stripTerms(`${item.label ?? ''} ${item.text}`))]
    .join('\n')
    .toLowerCase()
  return query
    .split(/\s+/)
    .filter(Boolean)
    .every((word) => hay.includes(word))
}

export default function QuickReview({
  bggName,
  noteOpen = false,
  panelOpen = false,
  onPanelChange,
  onFilteredChange,
  initialPick,
  only,
  searchQuery,
}: {
  bggName: string
  // 說明（點標題列的標題）與篩選面板（標題列的篩選鈕）由外面控制
  noteOpen?: boolean
  panelOpen?: boolean
  onPanelChange?: (open: boolean) => void
  // 有沒有套用篩選（標題列篩選鈕的小圓點用）
  onFilteredChange?: (on: boolean) => void
  // 一開始就只顯示這些標題（全螢幕「終局計分」鈕用；使用者可按「取消篩選」看全部）
  initialPick?: string[]
  // 只顯示這些標題，而且不算「篩選」（不出現「篩選中」與「取消篩選」；規則 213 ③ 終局計分直接頁用）
  only?: string[]
  // 外面（全螢幕抽屜標題列的搜尋鈕）傳進來的搜尋字，和面板裡的關鍵字一起生效
  searchQuery?: string
}) {
  // 這一款的內容第一次要看才下載（載入過就直接用）
  const [data, setData] = useState<QuickReviewData | undefined>(() => getCachedQuickReview(bggName))
  useEffect(() => {
    const cached = getCachedQuickReview(bggName)
    setData(cached)
    if (cached) return
    let alive = true
    void loadQuickReview(bggName).then((d) => {
      if (alive) setData(d)
    })
    return () => {
      alive = false
    }
  }, [bggName])
  // 名詞長按看圖只開給 VIP／管理者（useVip 管理者也算）；在這裡查一次，內部的名詞共用
  const vip = useVip()
  const rootRef = useRef<HTMLDivElement | null>(null)
  // 已套用的篩選（按 OK 後才生效）
  const [applied, setApplied] = useState<string[]>(initialPick ?? [])
  const [appliedQuery, setAppliedQuery] = useState('')
  // 面板裡還沒按 OK 的草稿
  const [draftPick, setDraftPick] = useState<string[]>([])
  const [draftQuery, setDraftQuery] = useState('')
  // 取消篩選後要停在哪一個標題（title）；tick 讓同一個標題也能再捲一次
  const [anchor, setAnchor] = useState<string | null>(null)
  const [anchorTick, setAnchorTick] = useState(0)

  const allSections = data?.sections ?? []
  const onlyKey = only?.join('\n') ?? ''
  const sections = useMemo(
    () => (only ? allSections.filter((section) => only.includes(section.title)) : allSections),
    // only 每次 render 可能是新陣列，用 onlyKey 比較內容
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [allSections, onlyKey],
  )
  const query = `${appliedQuery} ${searchQuery ?? ''}`.trim().toLowerCase()
  const filtering = applied.length > 0 || query !== ''

  const visible = useMemo(
    () =>
      sections.filter(
        (section) =>
          (applied.length === 0 || applied.includes(section.title)) &&
          sectionMatches(section, query),
      ),
    [sections, applied, query],
  )

  // 取消篩選後，畫面停在剛剛看的那個標題
  useEffect(() => {
    if (!anchor || anchorTick === 0) return
    const target = Array.from(
      rootRef.current?.querySelectorAll<HTMLElement>('[data-qr-title]') ?? [],
    ).find((el) => el.dataset.qrTitle === anchor)
    target?.scrollIntoView({ block: 'start' })
  }, [anchor, anchorTick])

  // 篩選面板是底部面板：手機返回鍵只關這一層
  useBackClose(() => onPanelChange?.(false), panelOpen)

  useEffect(() => {
    onFilteredChange?.(filtering)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtering])
  // 面板打開時，草稿帶入目前已套用的篩選
  useEffect(() => {
    if (!panelOpen) return
    setDraftPick(applied)
    setDraftQuery(appliedQuery)
    // 只在面板打開那一刻同步
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [panelOpen])

  if (!data) return null
  const { draftNote } = data
  const main = visible.filter((section) => !section.fold)
  const folded = visible.filter((section) => section.fold)
  // 圖鑑（縮圖）：只有 VIP／管理者，篩選中與終局計分直接頁不顯示
  const galleries = vip.isVip && !filtering && !only ? getQuickReviewGalleries(bggName) : []

  function togglePick(title: string) {
    setDraftPick((current) =>
      current.includes(title) ? current.filter((t) => t !== title) : [...current, title],
    )
  }

  function applyFilter() {
    setApplied(draftPick)
    setAppliedQuery(draftQuery)
    setAnchor(null)
    onPanelChange?.(false)
  }

  function clearFilter() {
    const first = visible[0]?.title ?? null
    setApplied([])
    setAppliedQuery('')
    setDraftPick([])
    setDraftQuery('')
    onPanelChange?.(false)
    setAnchor(first)
    setAnchorTick((n) => n + 1)
  }

  return (
    <TermViewProvider value={vip.isVip}>
      <div className="qr" ref={rootRef}>
        {filtering && (
          <div className="qr-bar">
            <span className="qr-bar-info">篩選中：顯示 {visible.length} / {sections.length} 個區塊</span>
            <button type="button" className="qr-barbtn is-clear" onClick={clearFilter}>
              取消篩選
            </button>
          </div>
        )}

        {noteOpen && draftNote && <p className="qr-note">{draftNote}</p>}

        {panelOpen &&
          createPortal(
            <div className="qrs-backdrop" onClick={() => onPanelChange?.(false)}>
              <div
                className="qrs-sheet"
                role="dialog"
                aria-label="篩選快速複習"
                onClick={(event) => event.stopPropagation()}
              >
                <div className="qrs-head ui-stog-host">
                  <strong>篩選</strong>
                  <SearchToggle value={draftQuery} onChange={setDraftQuery} placeholder="搜尋關鍵字（例如：計分、戰鬥）" />
                  <button
                    type="button"
                    className="ui-iconbtn"
                    aria-label="關閉"
                    onClick={() => onPanelChange?.(false)}
                  >
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                      <path d="M6 6l12 12M18 6L6 18" />
                    </svg>
                  </button>
                </div>
                <p className="qrs-hint">勾選要看的標題（可複選）；都不勾＝全部顯示。</p>
                <ul className="qrs-pick">
                  {sections.map((section) => (
                    <li key={section.title}>
                      <label className="qrs-row">
                        <input
                          type="checkbox"
                          checked={draftPick.includes(section.title)}
                          onChange={() => togglePick(section.title)}
                        />
                        <span>
                          {section.title}
                          {section.fold && <small className="qrs-tag">較少用</small>}
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
                <div className="qrs-actions">
                  <button
                    type="button"
                    className="qrs-clear"
                    onClick={() => {
                      setDraftPick([])
                      setDraftQuery('')
                    }}
                  >
                    全部清除
                  </button>
                  <button type="button" className="qrs-ok" onClick={applyFilter}>
                    OK
                  </button>
                </div>
              </div>
            </div>,
            document.body,
          )}

        {visible.length === 0 && <p className="qr-empty">沒有符合的區塊。</p>}

        {main.map((section) => (
          <section key={section.title} className="qr-block" data-qr-title={section.title}>
            <h4 className="qr-title">{section.title}</h4>
            <Items section={section} />
          </section>
        ))}
        {folded.length > 0 && !filtering && !only && <p className="qr-more-head">較少用，需要時再看</p>}
        {folded.map((section) => (
          <details
            key={section.title}
            className="qr-fold"
            data-qr-title={section.title}
            open={filtering || only || anchor === section.title ? true : undefined}
          >
            <summary className="qr-sum">{section.title}</summary>
            <Items section={section} />
          </details>
        ))}
        {galleries.map((gallery) => (
          <TermGallery key={gallery.key} gallery={gallery} />
        ))}
      </div>
    </TermViewProvider>
  )
}
