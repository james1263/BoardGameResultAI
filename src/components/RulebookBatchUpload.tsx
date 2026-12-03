import { FilterIcon } from './ToolIcons'
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { supabase } from '../lib/supabase'
import { askConfirm, askInput } from '../lib/askConfirm'
import { sniffPdfLanguage, takeEmptyPageNote } from '../lib/extractPdfText'
import {
  defaultDocTitle,
  isSafeUrl,
  uploadPdfDocument,
  useGameDocuments,
  type DocLanguage,
  type DocScope,
  updateDocScope,
  type DocType,
  type GameDocument,
} from '../lib/useGameDocuments'
import { docIcon, docLabel, indexSuffix, scopeLabel, SCOPE_LABELS } from '../lib/docLabels'
import '../styles/rb-docs.css'
import '../styles/rb-docs-tidy.css'
import '../styles/rb-admin-v2.css'
import '../styles/upload-row.css'
import ErrataAdmin from './ErrataAdmin'
import TermSuggestionsAdmin from './TermSuggestionsAdmin'
import UploadModal from './UploadModal'
import GlossaryAdmin from './GlossaryAdmin'
import GlossaryMisses from './GlossaryMisses'
import PendingBadge from './PendingBadge'
import SearchToggle from './SearchToggle'
import GameSheetPicker from './GameSheetPicker'
import SubmissionsAdmin from './SubmissionsAdmin'
import { reviewSubmission, useAdminSubmissions, type AdminSubmission } from '../lib/useRuleSubmissions'

type GameOption = {
  bgg_name: string
  name: string
  removed_at?: string | null
  reference_only?: boolean | null
}
type DocKind = 'rulebook' | 'faq' | 'errata'
type Lang = 'zh' | 'en' | 'other'
type LangStatus = 'detecting' | 'detected' | 'unknown' | 'manual'
type RowStatus = 'ready' | 'uploading' | 'done' | 'error'

type Row = {
  id: string
  file: File
  bggName: string
  docType: DocKind
  language: Lang
  langStatus: LangStatus
  langManual: boolean
  status: RowStatus
  message: string
  guessed: boolean
  scope: DocScope
  // 範圍是系統猜的（使用者沒改過）；改過就不再覆蓋
  scopeManual: boolean
  expansionName: string
}
const FILE_LIMIT = 1024 * 1024 * 1024
const DB_LIMIT = 500 * 1024 * 1024
function usageLevel(used: number, limit: number): string {
  const p = (used / limit) * 100
  return p >= 95 ? 'danger' : p >= 80 ? 'warn' : 'ok'
}
function QuotaLine({ label, used, limit, limitText }: { label: string; used: number; limit: number; limitText: string }) {
  const pct = (used / limit) * 100
  return (
    <div className={`rbv-quota-line ${usageLevel(used, limit)}`}>
      <div className="rbv-quota-text">
        <span>{label}</span>
        <span className="rbv-quota-num">
          {Math.round(used / 1024 / 1024)} MB / {limitText}
        </span>
      </div>
      <span className="rbv-quota-bar">
        <i style={{ width: `${Math.min(100, pct)}%` }} />
      </span>
    </div>
  )
}
type StorageUsage = {
  buckets: { bucket_id: string; file_count: number; total_bytes: number }[]
  files: { name: string; size: number }[]
}

type AllDoc = {
  id: string
  bgg_name: string
  title: string | null
  source_type: string
  storage_path: string | null
  doc_type?: string | null
  content_scope?: string | null
  language?: string | null
  ai_indexed?: boolean | null
  index_status?: string | null
  page_count?: number | null
}

// ── 從檔名猜遊戲／類型／語言 ──────────────────────────────

function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fff]+/g, ' ')
    .trim()
}

function compact(text: string): string {
  return normalize(text).replace(/ /g, '')
}

// 檔名裡常見、但不屬於遊戲名稱的字
const NOISE =
  /\b(rulebook|rulebooks|rules|rule|faq|errata|manual|english|chinese|en|zh|cn|tw|v\d+|final|web|print|compressed|ocr|pager|teach|aid)\b/g

// 遊戲名稱裡的版本字（Second Edition、2e…），比對時不當成名稱的一部分
const EDITION_WORDS = new Set([
  'the', 'a', 'an', 'of', 'and', 'edition', 'ed', 'second', 'first', 'third',
  '1st', '2nd', '3rd', '1e', '2e', '3e',
])

function coreName(text: string): string {
  return normalize(text.replace(/\(.*?\)/g, ' '))
    .split(' ')
    .filter((t) => t && !EDITION_WORDS.has(t))
    .join('')
}

function guessGame(fileName: string, games: GameOption[]): string {
  const base = fileName.replace(/\.pdf$/i, '')
  const fileCompact = normalize(base).replace(NOISE, ' ').replace(/ /g, '')

  let bestScore = 0
  let bestNames: string[] = []

  for (const game of games) {
    const english = coreName(game.bgg_name)
    const chinese = game.name.trim()
    let score = 0

    if (english && fileCompact && english === fileCompact) {
      score = 1000
    } else if (english.length >= 4 && fileCompact.includes(english)) {
      score = 500 + english.length
    }

    if (chinese.length >= 2 && base.includes(chinese)) {
      score = Math.max(score, 400 + chinese.length)
    }

    if (score === 0) continue
    if (score > bestScore) {
      bestScore = score
      bestNames = [game.bgg_name]
    } else if (score === bestScore) {
      bestNames.push(game.bgg_name)
    }
  }

  // 只有唯一最佳才採用；有多款同分就不猜，讓使用者自己選
  return bestNames.length === 1 ? bestNames[0] : ''
}

function guessDocType(fileName: string): DocKind {
  const lower = fileName.toLowerCase()
  if (lower.includes('faq')) return 'faq'
  if (lower.includes('errata') || fileName.includes('勘誤')) return 'errata'
  return 'rulebook'
}

function guessLanguage(fileName: string): Lang {
  if (/[\u4e00-\u9fff]/.test(fileName)) return 'zh'
  if (/(^|[^a-z])(zh|cn|tw|chinese)([^a-z]|$)/i.test(fileName)) return 'zh'
  return 'en'
}

function langText(lang: string): string {
  if (lang === 'zh') return '中文'
  if (lang === 'en') return '英文'
  return '其他語言'
}

function guessScope(fileName: string): DocScope {
  const lower = fileName.toLowerCase()
  if (lower.includes('faq') || lower.includes('errata') || fileName.includes('勘誤')) return 'faq'
  if (lower.includes('expansion') || fileName.includes('擴充')) return 'expansion'
  // 玩家整理的檔案（非官方）：預設猜「玩家整理」，猜錯可在文件列改範圍
  if (
    /player|fan[-_ ]?made|cheat|summary|reference|one[-_ ]?pag|quick[-_ ]?(ref|guide)|teach/i.test(fileName) ||
    /玩家整理|整理|懶人包|速查|摘要/.test(fileName)
  )
    return 'player_notes' as DocScope
  return 'main'
}

// 讀完 PDF 前幾頁後，依內容再猜一次範圍（只在檔名猜不出來、還是「主遊戲」時用）
function guessScopeByContent(head: string, pages: number): DocScope | null {
  const top = head.slice(0, 400)
  if (/\bfaq\b|frequently asked|\berrata\b|常見問題|勘誤/.test(top) && pages <= 24) return 'faq'
  if (/player aid|cheat ?sheet|quick ?(reference|start|guide)|summary|懶人包|速查|玩家整理/.test(top) && pages <= 8)
    return 'player_notes' as DocScope
  if (/\bexpansion\b|擴充/.test(top)) return 'expansion'
  return null
}

function formatMb(bytes: number): string {
  return (bytes / 1024 / 1024).toFixed(1) + ' MB'
}

type CoverRow = {
  game: GameOption
  uploads: number
  indexed: number
  links: number
  pages: number
  linkTitles: string[]
}
type YesNo = 'all' | 'yes' | 'no'

function buildCoverRows(games: GameOption[], docs: AllDoc[]): CoverRow[] {
  const byGame = new Map<string, AllDoc[]>()
  for (const d of docs) {
    const list = byGame.get(d.bgg_name)
    if (list) list.push(d)
    else byGame.set(d.bgg_name, [d])
  }
  const rank = (r: CoverRow) =>
    r.uploads === 0 && r.links === 0 ? 0 : r.uploads === 0 ? 1 : r.links === 0 ? 2 : 3
  return games
    .filter((g) => !g.removed_at && !g.reference_only)
    .map((game) => {
      const list = byGame.get(game.bgg_name) ?? []
      const uploads = list.filter((d) => d.source_type === 'upload')
      const indexed = uploads.filter((d) => d.ai_indexed && d.index_status === 'completed')
      const links = list.filter((d) => d.source_type !== 'upload')
      const pages = indexed.reduce((sum, d) => sum + (d.page_count ?? 0), 0)
      return {
        game, uploads: uploads.length, indexed: indexed.length, links: links.length, pages,
        linkTitles: links.map((d) => (d.title ?? '').trim()).filter((t) => t !== '')
      }
    })
    .sort(
      (a, b) =>
        rank(a) - rank(b) ||
        (a.game.name || a.game.bgg_name).localeCompare(b.game.name || b.game.bgg_name, 'zh-Hant'),
    )
}

// ── 「顯示 N / M 款」＋ ⓘ（說明預設收起）─────────────────────
function CountLine({ shown, total, note }: { shown: number; total: number; note: string }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <div className="rbv-countrow">
        <p className="rbv-count">
          顯示 {shown} / {total} 款
        </p>
        <button
          type="button"
          className="rbv-info"
          aria-label="說明"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
        >
          !
        </button>
      </div>
      {open && <p className="rbv-note">{note}</p>}
    </>
  )
}

const LARGE_FILE_BYTES = 15 * 1024 * 1024

const STATUS_LABEL: Record<RowStatus, string> = {
  ready: '待上傳',
  uploading: '上傳中',
  done: '完成',
  error: '失敗',
}

// 語言只是顯示用的標記（檢索不看語言）：影片＝其他、中文介紹＝中文、其餘看標題有沒有中文字
function guessLinkLanguage(type: DocType, title: string): DocLanguage {
  if (type === 'video') return 'other'
  if (type === 'intro') return 'zh'
  return /[\u4e00-\u9fff]/.test(title) ? 'zh' : 'en'
}

// 影片網站的連結：貼上時自動把類型選成「影片」
function isVideoUrl(url: string): boolean {
  return /^https?:\/\/([a-z0-9-]+\.)*(youtube\.com|youtu\.be|bilibili\.com|b23\.tv|vimeo\.com)\//i.test(
    url.trim(),
  )
}

// ── 遊戲選擇（輸入就自動列出符合的遊戲，點一下就選好） ──────────

function gameLabel(game: GameOption): string {
  return game.name ? `${game.name}（${game.bgg_name}）` : game.bgg_name
}

function GamePicker({
  games,
  value,
  onChange,
  disabled,
}: {
  games: GameOption[]
  value: string
  onChange: (bggName: string) => void
  disabled?: boolean
}) {
  const selected = games.find((g) => g.bgg_name === value)

  // 已選好：顯示名稱＋「更換」
  if (selected) {
    return (
      <div className="rb-picked">
        <span>{gameLabel(selected)}</span>
        <button
          type="button"
          className="admin-link"
          disabled={disabled}
          onClick={() => {
            onChange('')
          }}
        >
          更換
        </button>
      </div>
    )
  }

  const options = games.map((g) => ({
    key: g.bgg_name,
    label: gameLabel(g),
    search: `${g.name} ${g.bgg_name}`,
  }))

  return (
    <GameSheetPicker
      games={options}
      placeholder="選擇遊戲（中文或英文都能搜尋）"
      className="rb-missing"
      disabled={disabled}
      onPick={onChange}
    />
  )
}

// ── 文件列表裡，單一遊戲展開後的文件 ───────────────────────

function GameDocGroup({
  bggName,
  sizeByName,
  onDeleted,
  onChanged,
  filter,
}: {
  bggName: string
  sizeByName: Map<string, number>
  onDeleted: () => void
  onChanged: () => void
  filter: (doc: GameDocument) => boolean
}) {
  const docsApi = useGameDocuments(bggName)
  const [error, setError] = useState('')
  const [editId, setEditId] = useState<string | null>(null)
  const [editTitle, setEditTitle] = useState('')
  const [editUrl, setEditUrl] = useState('')
  const [editBusy, setEditBusy] = useState(false)

  function startEdit(doc: GameDocument) {
    setEditId(doc.id)
    setEditTitle(doc.title ?? '')
    setEditUrl(doc.external_url ?? '')
    setError('')
  }

  async function saveLink(doc: GameDocument) {
    setError('')
    const title = editTitle.trim()
    const url = editUrl.trim()
    if (!title) {
      setError('標題要填。')
      return
    }
    if (!isSafeUrl(url)) {
      setError('網址要以 http:// 或 https:// 開頭。')
      return
    }
    const type: DocType =
      doc.doc_type === 'video' || doc.doc_type === 'other'
        ? isVideoUrl(url)
          ? 'video'
          : 'other'
        : doc.doc_type
    setEditBusy(true)
    const { data, error: updateError } = await supabase
      .from('game_documents')
      .update({
        title,
        external_url: url,
        doc_type: type,
        language: guessLinkLanguage(type, title),
      })
      .eq('id', doc.id)
      .select('id')
    setEditBusy(false)
    if (updateError) {
      setError(updateError.message)
      return
    }
    if (!data || data.length === 0) {
      setError('沒有更新到這筆連結，請確認是用管理者帳號登入。')
      return
    }
    setEditId(null)
    onChanged()
  }

  async function remove(doc: GameDocument) {
    const text =
      doc.source_type === 'upload'
        ? '確定要刪除這份文件嗎？PDF 原檔與搜尋索引都會一起刪除，無法復原。'
        : '確定要刪除這份文件連結嗎？'
    if (!(await askConfirm(text))) return
    setError('')
    const message = await docsApi.deleteDoc(doc)
    if (message) setError(message)
    else onDeleted()
  }

  async function changeScope(doc: GameDocument, scope: DocScope) {
    let name = doc.expansion_name ?? ''
    if (scope === 'expansion') {
      const input = await askInput('擴充名稱（例如 Kami Unbound）', {
        placeholder: 'Kami Unbound',
        defaultValue: name,
      })
      if (input === null) return
      name = input.trim()
    }
    const message = await updateDocScope(doc.id, scope, name)
    if (message) setError(message)
    else onChanged()
  }

  return (
    <div className="rbd-body">
      {docsApi.isLoading && <p className="rb-hint">載入文件中…</p>}
      {docsApi.loadError && <p className="admin-error">{docsApi.loadError}</p>}
      {error && <p className="admin-error">{error}</p>}
      <ul>
        {docsApi.docs.filter(filter).map((doc) => {
          const size =
            doc.source_type === 'upload' ? sizeByName.get(`${doc.id}.pdf`) : undefined
          return (
            <li key={doc.id} className="rb-docitem">
              {editId === doc.id ? (
                <div className="rb-fields rb-linkform">
                  <label className="admin-field">
                    <span>標題</span>
                    <input
                      type="text"
                      value={editTitle}
                      onChange={(event) => setEditTitle(event.target.value)}
                    />
                  </label>
                  <label className="admin-field">
                    <span>網址</span>
                    <input
                      type="url"
                      value={editUrl}
                      onChange={(event) => setEditUrl(event.target.value)}
                    />
                  </label>
                  <div className="rb-actions">
                    <button
                      type="button"
                      className="ma-btn"
                      disabled={editBusy}
                      onClick={() => void saveLink(doc)}
                    >
                      {editBusy ? '儲存中…' : '儲存'}
                    </button>
                    <button type="button" className="admin-link" onClick={() => setEditId(null)}>
                      取消
                    </button>
                  </div>
                </div>
              ) : doc.source_type === 'external' && isSafeUrl(doc.external_url) ? (
                <a
                  className="bgg-link"
                  href={doc.external_url}
                  target="_blank"
                  rel="noreferrer"
                >
                  {docIcon(doc)} {docLabel(doc)} ↗
                </a>
              ) : (
                <span className="rbd-docname">
                  {docIcon(doc)} {docLabel(doc)}
                  {indexSuffix(doc)}
                  {doc.source_type === 'upload' && (
                    <span className="rbd-size">　{langText(doc.language)}</span>
                  )}
                  {size != null && <span className="rbd-size">　{formatMb(size)}</span>}
                </span>
              )}
              {editId !== doc.id && (
                <div className="rbd-actions">
                  {doc.source_type === 'external' && (
                    <button type="button" className="rbd-del" onClick={() => startEdit(doc)}>
                      編輯
                    </button>
                  )}
                  {doc.source_type === 'upload' && (
                    <select
                      className="rbd-scope"
                      title={scopeLabel(doc.content_scope, doc.expansion_name)}
                      value={doc.content_scope ?? 'main'}
                      onChange={(event) =>
                        void changeScope(doc, event.target.value as DocScope)
                      }
                    >
                      {(Object.keys(SCOPE_LABELS) as DocScope[]).map((key) => (
                        <option key={key} value={key}>
                          {SCOPE_LABELS[key]}
                        </option>
                      ))}
                    </select>
                  )}
                  <button
                    type="button"
                    className="rbd-del"
                    onClick={() => remove(doc)}
                  >
                    刪除
                  </button>
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}

// ── 元件 ─────────────────────────────────────────────

// ── 規則書清單：雙重篩選（規則書狀態 × 連結狀態）＋每列雙徽章 ───────

function FilterChips({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: YesNo
  options: { key: YesNo; text: string; n: number }[]
  onChange: (value: YesNo) => void
}) {
  return (
    <div className="rbv-filter">
      <span className="rbv-filter-label">{label}</span>
      <div className="rbv-chips" role="group" aria-label={label}>
        {options.map((o) => (
          <button
            key={o.key}
            type="button"
            aria-pressed={value === o.key}
            className={`rbv-chip ${value === o.key ? 'active' : ''}`}
            onClick={() => onChange(o.key)}
          >
            {o.text}
            <small>{o.n}</small>
          </button>
        ))}
      </div>
    </div>
  )
}

// 標題列用的圖示（＋ 用 SVG，兩條線等長才會置中）
function PlusSvg() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <path d="M12 5v14M5 12h14" />
    </svg>
  )
}

// toolSlot：管理中心標題列上的位置。有傳（就算還是 null）＝工具放進標題列；沒傳＝照舊放在清單上方
function placeTools(toolSlot: HTMLElement | null | undefined, node: ReactNode) {
  if (toolSlot === undefined) return <div className="rbv-searchrow ui-stog-host">{node}</div>
  return toolSlot ? createPortal(node, toolSlot) : null
}

function RulebookOverviewList({
  rows,
  loaded,
  pdfFilter,
  setPdfFilter,
  linkFilter,
  setLinkFilter,
  pendingOnly,
  setPendingOnly,
  query,
  setQuery,
  openIds,
  onToggle,
  sizeByName,
  listTick,
  onChanged,
  onDeleted,
  onAddLink,
  leading,
  toolSlot,
}: {
  rows: CoverRow[]
  loaded: boolean
  pdfFilter: YesNo
  setPdfFilter: (v: YesNo) => void
  linkFilter: YesNo
  setLinkFilter: (v: YesNo) => void
  pendingOnly: boolean
  setPendingOnly: (v: boolean) => void
  query: string
  setQuery: (v: string) => void
  openIds: string[]
  onToggle: (bggName: string) => void
  sizeByName: Map<string, number>
  listTick: number
  onChanged: () => void
  onDeleted: () => void
  onAddLink: (bggName: string) => void
  leading?: ReactNode
  toolSlot?: HTMLElement | null
}) {
  const [filtOpen, setFiltOpen] = useState(false)
  const q = query.trim().toLocaleLowerCase()
  const shown = rows.filter((r) => {
    if (pdfFilter === 'yes' && r.uploads === 0) return false
    if (pdfFilter === 'no' && r.uploads > 0) return false
    if (linkFilter === 'yes' && r.links === 0) return false
    if (linkFilter === 'no' && r.links > 0) return false
    if (pendingOnly && !(r.uploads > 0 && r.indexed === 0)) return false
    if (q && !r.game.name.toLocaleLowerCase().includes(q) && !r.game.bgg_name.toLocaleLowerCase().includes(q)) {
      return false
    }
    return true
  })
  const upN = rows.filter((r) => r.uploads > 0).length
  const lkN = rows.filter((r) => r.links > 0).length
  const pendingN = rows.filter((r) => r.uploads > 0 && r.indexed === 0).length
  const filtered = pdfFilter !== 'all' || linkFilter !== 'all' || pendingOnly || q !== ''
  const activeN = (pdfFilter !== 'all' ? 1 : 0) + (linkFilter !== 'all' ? 1 : 0) + (pendingOnly ? 1 : 0)

  return (
    <section className="rbv-list">
      <>
        {filtOpen && (
          <div className="rbv-filters">
            <FilterChips
              label="規則書"
              value={pdfFilter}
              onChange={setPdfFilter}
              options={[
                { key: 'all', text: '全部', n: rows.length },
                { key: 'yes', text: '已上傳', n: upN },
                { key: 'no', text: '未上傳', n: rows.length - upN },
              ]}
            />
            <FilterChips
              label="連結"
              value={linkFilter}
              onChange={setLinkFilter}
              options={[
                { key: 'all', text: '全部', n: rows.length },
                { key: 'yes', text: '已連結', n: lkN },
                { key: 'no', text: '未連結', n: rows.length - lkN },
              ]}
            />
            <div className="rbv-filter">
              <span className="rbv-filter-label">索引</span>
              <div className="rbv-chips">
                <button
                  type="button"
                  aria-pressed={pendingOnly}
                  className={`rbv-chip ${pendingOnly ? 'active' : ''}`}
                  onClick={() => setPendingOnly(!pendingOnly)}
                >
                  只看索引未完成<small>{pendingN}</small>
                </button>
              </div>
            </div>
          </div>
        )}

        {placeTools(
          toolSlot,
          <>
            {leading}
            <button
              type="button"
              className={toolSlot === undefined ? `rbv-filterbtn ${filtOpen || activeN > 0 ? 'on' : ''}` : `ui-iconbtn${filtOpen || activeN > 0 ? ' is-on' : ''}${activeN > 0 ? ' has-dot' : ''}`}
              aria-label="篩選"
              aria-expanded={filtOpen}
              onClick={() => setFiltOpen((v) => !v)}
            >
              <FilterIcon size={18} />{toolSlot === undefined && activeN > 0 && <small>{activeN}</small>}
            </button>
            <SearchToggle
              value={query}
              onChange={setQuery}
              placeholder="搜尋遊戲名稱"
            />
            {filtered && (
              <button
                type="button"
                className={toolSlot === undefined ? 'rbv-clear' : 'ui-iconbtn'}
                aria-label="清除篩選"
                onClick={() => {
                  setPdfFilter('all')
                  setLinkFilter('all')
                  setPendingOnly(false)
                  setQuery('')
                }}
              >
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
              </button>
            )}
          </>,
        )}
        {activeN > 0 && (
          <div className="rbv-tags">
            {pdfFilter !== 'all' && (
              <button type="button" className="rbv-tag" onClick={() => setPdfFilter('all')}>
                規則書：{pdfFilter === 'yes' ? '已上傳' : '未上傳'} ✕
              </button>
            )}
            {linkFilter !== 'all' && (
              <button type="button" className="rbv-tag" onClick={() => setLinkFilter('all')}>
                連結：{linkFilter === 'yes' ? '已連結' : '未連結'} ✕
              </button>
            )}
            {pendingOnly && (
              <button type="button" className="rbv-tag" onClick={() => setPendingOnly(false)}>
                索引：未完成 ✕
              </button>
            )}
          </div>
        )}
        <CountLine
          shown={shown.length}
          total={rows.length}
          note="「已上傳」不等於可搜尋，要有「索引 ✓」規則助手才搜得到。垃圾桶與「僅供參考」不列入。"
        />

        {!loaded ? (
          <p className="rb-hint">讀取中…</p>
        ) : shown.length === 0 ? (
          <p className="rb-hint">沒有符合的遊戲。</p>
        ) : (
          <ul className="rbv-rows">
            {shown.map((r) => {
              const id = r.game.bgg_name
              const open = openIds.includes(id)
              const pdfBadge =
                r.uploads === 0 ? { cls: 'bad', text: 'PDF ✕' } : { cls: 'ok', text: 'PDF ✓' }
              const idxBadge =
                r.uploads === 0
                  ? { cls: 'muted', text: '索引 —' }
                  : r.indexed > 0
                    ? { cls: 'ok', text: `索引 ✓${r.pages > 0 ? ` ${r.pages}頁` : ''}` }
                    : { cls: 'warn', text: '索引 未完成' }
              const linkBadge =
                r.links > 0
                  ? { cls: 'ok', text: `連結 ✓${r.links > 1 ? ` ${r.links}` : ''}` }
                  : { cls: 'muted', text: '連結 ✕' }
              return (
                <li key={id} className={`rbv-row ${open ? 'open' : ''}`}>
                  <button
                    type="button"
                    className="rbv-row-head"
                    aria-expanded={open}
                    onClick={() => onToggle(id)}
                  >
                    <span className="rbv-row-name">
                      {r.game.name || id}
                      {r.linkTitles.length > 0 && (
                        <small className="rbv-row-links">
                          ▶ {r.linkTitles[0]}
                          {r.linkTitles.length > 1 ? `　等 ${r.linkTitles.length} 筆` : ''}
                        </small>
                      )}
                    </span>
                    <span className="rbv-badges">
                      <span className={`rbv-badge ${pdfBadge.cls}`}>{pdfBadge.text}</span>
                      <span className={`rbv-badge ${linkBadge.cls}`}>{linkBadge.text}</span>
                      <span className={`rbv-badge ${idxBadge.cls}`}>{idxBadge.text}</span>
                    </span>
                    <span className="rbv-arrow" aria-hidden="true">
                      {open ? '▴' : '▾'}
                    </span>
                  </button>
                  {open && (
                    <div className="rbv-row-body">
                      <div className="rbv-row-actions">
                        <button type="button" className="rbv-mini" onClick={() => onAddLink(id)}>
                          ＋ 貼這款的連結
                        </button>
                        <span className="rbv-row-tip">
                          上傳 PDF 請用上方「＋ 上傳 PDF」，遊戲選這一款。
                        </span>
                      </div>
                      {r.uploads === 0 && r.links === 0 && (
                        <p className="rb-hint">這款還沒有任何規則書或連結。</p>
                      )}
                      <GameDocGroup
                        key={`${id}-${listTick}`}
                        bggName={id}
                        sizeByName={sizeByName}
                        filter={() => true}
                        onChanged={onChanged}
                        onDeleted={onDeleted}
                      />
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </>
    </section>
  )
}

// 上傳 PDF 的視窗：桌面置中、手機接近全螢幕；「全部上傳」鈕固定在底部（樣式見 rb-admin-v2.css）
// 上傳中（locked）不能關閉，避免中途關掉
type UploadTab = 'pdf' | 'link' | 'errata' | 'glossary'

export default function RulebookBatchUpload({
  pendingErrata = 0,
  toolSlot,
}: {
  pendingErrata?: number
  toolSlot?: HTMLElement | null
}) {
  const [mode, setMode] = useState<'pdf' | 'link' | 'errata' | 'glossary' | null>(null)
  const subs = useAdminSubmissions(true)
  const linkPending = subs.rows.filter((row) => row.kind === 'link').length
  const glossaryPending = subs.rows.filter((row) => row.kind === 'glossary').length
  const [linkFromSub, setLinkFromSub] = useState<string | null>(null)
  const [usage, setUsage] = useState<StorageUsage | null>(null)
  const [dbBytes, setDbBytes] = useState<number | null>(null)
  const [glossOpenTick, setGlossOpenTick] = useState(0)
  const [, setUsageError] = useState('')
  const [allDocs, setAllDocs] = useState<AllDoc[]>([])
  const [docsLoaded, setDocsLoaded] = useState(false)
  const [listSearch, setListSearch] = useState('')
  const [openGames, setOpenGames] = useState<string[]>([])
  const [listTick, setListTick] = useState(0)
  const [sortBySize, setSortBySize] = useState(false)
  const [pdfFiltOpen, setPdfFiltOpen] = useState(false)
  const [clearingGame, setClearingGame] = useState('')
  const [orphanMsg, setOrphanMsg] = useState('')
  const [errataCounts, setErrataCounts] = useState<Map<string, number>>(new Map())
  // 已上傳的 PDF 清單：依範圍／語言篩選
  const [scopeFilter, setScopeFilter] = useState<string>('all')
  const [docLangFilter, setDocLangFilter] = useState<string>('all')
  const [indexFilter, setIndexFilter] = useState<string>('all')
  // 規則書子分頁：遊戲（以遊戲為單位）｜PDF 檔案（以檔案為單位）
  const [tab, setTab] = useState<UploadTab>('pdf')
  // 舊程式用 sub 分「PDF 檔案」與「遊戲總覽」：pdf 分頁＝files，其餘＝games
  const sub = tab === 'pdf' ? 'files' : 'games'
  // 「缺少什麼」篩選：列出沒有某一類 PDF 的遊戲（none＝不啟用）
  const [missingFilter, setMissingFilter] = useState<string>('none')
  const [expansionGames, setExpansionGames] = useState<Set<string>>(new Set())
  useEffect(() => {
    let cancelled = false
    supabase
      .from('game_expansions')
      .select('bgg_name')
      .then(({ data }) => {
        if (cancelled) return
        setExpansionGames(new Set(((data ?? []) as { bgg_name: string }[]).map((r) => r.bgg_name)))
      })
    return () => {
      cancelled = true
    }
  }, [])

  const loadUsage = useCallback(async () => {
    const [usageResult, docsResult] = await Promise.all([
      supabase.rpc('admin_rulebook_storage_usage'),
      supabase
        .from('game_documents')
        .select('id, bgg_name, title, source_type, storage_path, doc_type, content_scope, language, ai_indexed, index_status, page_count')
        .order('created_at', { ascending: false }),
    ])
    if (usageResult.error) {
      setUsageError('讀取容量失敗：' + usageResult.error.message)
    } else {
      setUsageError('')
      setUsage(usageResult.data as StorageUsage)
    }
    if (!docsResult.error) {
      setAllDocs((docsResult.data ?? []) as AllDoc[])
      setDocsLoaded(true)
    }
    const dbResult = await supabase.rpc('admin_database_size')
    if (!dbResult.error && dbResult.data != null) setDbBytes(Number(dbResult.data))
    const errataResult = await supabase.rpc('admin_count_game_errata')
    if (!errataResult.error) {
      setErrataCounts(
        new Map(
          ((errataResult.data ?? []) as { bgg_name: string; n: number }[]).map(
            (r) => [r.bgg_name, Number(r.n)],
          ),
        ),
      )
    }
  }, [])

  useEffect(() => {
    void loadUsage()
  }, [loadUsage, mode])
  const [games, setGames] = useState<GameOption[]>([])
  const [gamesError, setGamesError] = useState('')
  const activeGames = games.filter((g) => !g.removed_at)
  const coverRows = useMemo(() => buildCoverRows(games, allDocs), [games, allDocs])
  const [pdfFilter, setPdfFilter] = useState<YesNo>('all')
  const [linkFilter, setLinkFilter] = useState<YesNo>('all')
  const [pendingOnly, setPendingOnly] = useState(false)
  const [ovQuery, setOvQuery] = useState('')
  const [ovOpen, setOvOpen] = useState<string[]>([])

  // 批次上傳 PDF
  const [rows, setRows] = useState<Row[]>([])
  const [running, setRunning] = useState(false)
  const [notice, setNotice] = useState('')
  const [pickerKey, setPickerKey] = useState(0)

  // 貼連結
  const [linkGame, setLinkGame] = useState('')
  const [linkTitle, setLinkTitle] = useState('')
  const [linkUrl, setLinkUrl] = useState('')
  const [linkBusy, setLinkBusy] = useState(false)
  const [linkError, setLinkError] = useState('')
  const [linkDone, setLinkDone] = useState('')
  const [titleLoading, setTitleLoading] = useState(false)
  // 記住「自動帶入」的標題：換貼別的連結時可以覆蓋，自己改過的標題則不動
  const autoTitleRef = useRef('')
  const docsApi = useGameDocuments(linkGame)

  const activeGamesRef = useRef<GameOption[]>([])
  activeGamesRef.current = activeGames
  const [titleHint, setTitleHint] = useState('')

  // 貼 YouTube／Bilibili 連結時，自動帶入影片名稱，並用名稱猜遊戲（猜得出唯一一款才自動選）
  // YouTube 走公開 oEmbed；Bilibili 走 Edge Function「video-title」（只有管理者能呼叫）
  useEffect(() => {
    const url = linkUrl.trim()
    const isYoutube = /^https?:\/\/(www\.|m\.)?(youtube\.com|youtu\.be)\//i.test(url)
    const isBilibili = /^https?:\/\/([a-z0-9-]+\.)*(bilibili\.com|b23\.tv)\//i.test(url)
    // Bilibili 會封鎖伺服器抓標題（-412），所以只提示自己填；YouTube 走公開 oEmbed 仍可自動帶入
    setTitleHint(isBilibili ? 'Bilibili 不開放自動抓標題，請自己填影片標題。' : '')
    if (!isYoutube) {
      setTitleLoading(false)
      return
    }
    // Bilibili 網址常帶一長串追蹤參數，只留分 P（?p=）
    let cleanUrl = url
    if (isBilibili && !/b23\.tv/i.test(url)) {
      try {
        const parsed = new URL(url)
        const part = parsed.searchParams.get('p')
        cleanUrl = parsed.origin + parsed.pathname + (part ? `?p=${part}` : '')
      } catch {
        cleanUrl = url
      }
    }
    let cancelled = false
    setTitleLoading(true)
    const timer = window.setTimeout(() => {
      const request: Promise<string> = isYoutube
        ? fetch('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent(url))
          .then((res) => (res.ok ? res.json() : null))
          .then((data) => (data && typeof data.title === 'string' ? data.title : ''))
        : supabase.functions
          .invoke('video-title', { body: { url: cleanUrl } })
          .then(({ data, error }) => {
            if (error) throw new Error(error.message || '呼叫失敗')
            return data && typeof data.title === 'string' ? data.title : ''
          })
      request
        .then((title) => {
          if (cancelled) return
          if (!title) {
            setTitleHint('抓不到影片名稱，請自己填標題。')
            return
          }
          setLinkTitle((current) =>
            !current || current === autoTitleRef.current ? title : current,
          )
          autoTitleRef.current = title
          const guess = guessGame(title, activeGamesRef.current)
          if (guess) setLinkGame((current) => current || guess)
        })
        .catch((err: unknown) => {
          if (cancelled) return
          setTitleHint(
            `抓不到影片名稱（${err instanceof Error ? err.message : '未知錯誤'}），請自己填標題。`,
          )
        })
        .finally(() => {
          if (!cancelled) setTitleLoading(false)
        })
    }, 250)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [linkUrl])

  useEffect(() => {
    let cancelled = false
    supabase
      .from('board_games')
      .select('bgg_name, name, removed_at, reference_only')
      .order('bgg_name', { ascending: true })
      .then(({ data, error }) => {
        if (cancelled) return
        if (error) {
          setGamesError('讀取遊戲清單失敗：' + error.message)
        } else {
          setGames((data ?? []) as GameOption[])
        }
      })
    return () => {
      cancelled = true
    }
  }, [])

  function updateRow(id: string, patch: Partial<Row>) {
    setRows((current) =>
      current.map((row) => (row.id === id ? { ...row, ...patch } : row)),
    )
  }

  function removeRow(id: string) {
    setRows((current) => current.filter((row) => row.id !== id))
  }

  // 讀 PDF 前幾頁的文字判斷語言；使用者手動改過的列不覆蓋
  async function detectLanguages(list: Row[]) {
    for (const item of list) {
      const result = await sniffPdfLanguage(item.file)
      setRows((current) =>
        current.map((row) => {
          if (row.id !== item.id) return row
          const byContent =
            !row.scopeManual && row.scope === 'main' && result.head
              ? guessScopeByContent(result.head, result.pages ?? 0)
              : null
          const scopePatch = byContent ? { scope: byContent } : {}
          if (row.langManual) return { ...row, ...scopePatch }
          return result.lang
            ? { ...row, ...scopePatch, language: result.lang, langStatus: 'detected' }
            : { ...row, ...scopePatch, langStatus: 'unknown' }
        }),
      )
    }
  }

  function addFiles(fileList: FileList | null) {
    if (!fileList) return
    setNotice('')

    const added: Row[] = []
    const skipped: string[] = []

    for (const file of Array.from(fileList)) {
      const isPdf = /\.pdf$/i.test(file.name) || file.type === 'application/pdf'
      const duplicate =
        rows.some((r) => r.file.name === file.name && r.file.size === file.size) ||
        added.some((r) => r.file.name === file.name && r.file.size === file.size)
      if (!isPdf || duplicate) {
        skipped.push(file.name)
        continue
      }

      const guess = guessGame(file.name, activeGames)
      added.push({
        id: crypto.randomUUID(),
        file,
        bggName: guess,
        docType: guessDocType(file.name),
        language: guessLanguage(file.name),
        langStatus: 'detecting',
        langManual: false,
        status: 'ready',
        message: '',
        guessed: guess !== '',
        scope: guessScope(file.name),
        scopeManual: false,
        expansionName: '',
      })
    }

    if (added.length > 0) {
      setRows((current) => [...added, ...current])
      void detectLanguages(added)
    }
    if (skipped.length > 0) {
      setNotice('已略過（不是 PDF 或已在清單中）：' + skipped.join('、'))
    }
    setPickerKey((current) => current + 1)
  }

  async function uploadAll() {
    if (running) return
    const targets = rows.filter((r) => r.status === 'ready' || r.status === 'error')
    if (targets.length === 0) return
    if (targets.some((r) => !r.bggName)) {
      setNotice('還有檔案沒有選遊戲，請先選好再上傳。')
      return
    }

    setNotice('')
    setRunning(true)

    for (const row of targets) {
      updateRow(row.id, { status: 'uploading', message: '準備中…' })

      try {
        // 同一款已有同名的上傳文件就不重複上傳
        const title = defaultDocTitle(row.file)
        const check = await supabase
          .from('game_documents')
          .select('id')
          .eq('bgg_name', row.bggName)
          .eq('title', title)
          .eq('source_type', 'upload')
          .limit(1)

        if (check.error) {
          updateRow(row.id, {
            status: 'error',
            message: '檢查重複失敗：' + check.error.message,
          })
          continue
        }
        if (check.data && check.data.length > 0) {
          updateRow(row.id, {
            status: 'error',
            message: '這款已有同名的上傳文件。要更新請先在下方文件列表刪除舊的。',
          })
          continue
        }

        takeEmptyPageNote()
        const message = await uploadPdfDocument(row.bggName, {
          file: row.file,
          docType: row.docType,
          language: row.language,
          title: '',
          edition: '',
          sourceNote: '',
          scope: row.scope,
          expansionName: row.expansionName,
          onProgress: (text) => updateRow(row.id, { message: text }),
        })

        if (message) {
          updateRow(row.id, { status: 'error', message })
        } else {
          const note = takeEmptyPageNote()
          // 沒手動指定語言的，上傳後再依索引內容校正一次（失敗不影響上傳結果）
          let detected = row.language as string
          if (!row.langManual) {
            try {
              const res = await supabase.rpc('admin_auto_doc_language', {
                p_bgg_name: row.bggName,
                p_title: defaultDocTitle(row.file),
              })
              if (!res.error && typeof res.data === 'string') detected = res.data
            } catch {
              /* ignore */
            }
          }
          const langNote = `語言：${langText(detected)}${row.langManual ? '（手動指定）' : ''}。`
          updateRow(row.id, {
            status: 'done',
            message: `已上傳並建立索引。${langNote}${note}`,
          })
        }
      } catch (error) {
        updateRow(row.id, {
          status: 'error',
          message:
            '發生錯誤：' + (error instanceof Error ? error.message : '未知錯誤'),
        })
      }
    }

    setRunning(false)
    void loadUsage()
    setListTick((n) => n + 1)
  }

  function clearDone() {
    setRows((current) => current.filter((r) => r.status !== 'done'))
  }

  async function submitLink(event: FormEvent) {
    event.preventDefault()
    setLinkError('')
    setLinkDone('')
    if (!linkGame) {
      setLinkError('請先選擇遊戲。')
      return
    }
    const linkType: DocType = isVideoUrl(linkUrl) ? 'video' : 'other'
    setLinkBusy(true)
    const message = await docsApi.addDoc({
      docType: linkType,
      language: guessLinkLanguage(linkType, linkTitle),
      title: linkTitle,
      url: linkUrl,
    })

    setLinkBusy(false)

    if (message) {
      setLinkError(message)
      return
    }
    autoTitleRef.current = ''
    setLinkTitle('')
    setLinkUrl('')
    setLinkDone('已新增連結，可在下方文件列表看到。')
    if (linkFromSub) {
      const reviewMessage = await reviewSubmission(linkFromSub, true)
      if (reviewMessage) setLinkError(`連結已新增，但標記核准失敗：${reviewMessage}`)
      setLinkFromSub(null)
      void subs.reload()
    }
    void loadUsage()
    setListTick((n) => n + 1)
  }

  const pending = rows.filter((r) => r.status === 'ready' || r.status === 'error')
  const doneCount = rows.filter((r) => r.status === 'done').length
  const errorCount = rows.filter((r) => r.status === 'error').length
  const missingGame = pending.filter((r) => !r.bggName).length
  const sizeByName = new Map((usage?.files ?? []).map((f) => [f.name, f.size]))
  const listQuery = compact(listSearch)
  function buildGroups(docs: AllDoc[]) {
    const byGame = new Map<string, AllDoc[]>()
    for (const doc of docs) {
      const list = byGame.get(doc.bgg_name) ?? []
      list.push(doc)
      byGame.set(doc.bgg_name, list)
    }
    return [...byGame.entries()]
      .map(([bggName, list]) => {
        const info = games.find((g) => g.bgg_name === bggName)
        const name = info?.name || bggName
        const bytes = list.reduce((sum, d) => {
          if (d.source_type !== 'upload') return sum
          return sum + (sizeByName.get(d.storage_path || `${d.id}.pdf`) ?? 0)
        }, 0)
        return { bggName, name, docs: list, bytes, trashed: Boolean(info?.removed_at) }
      })
      .filter((group) => {
        if (!listQuery) return true
        const text = compact(
          `${group.bggName} ${group.name} ${group.docs.map((d) => d.title ?? '').join(' ')}`,
        )
        return text.includes(listQuery)
      })
      .sort((x, y) =>
        sortBySize && x.bytes !== y.bytes
          ? y.bytes - x.bytes
          : x.name.localeCompare(y.name, 'zh-Hant'),
      )
  }
  // 一款遊戲底下各分類各有幾份，例如「主遊戲 1・擴充 1　中文 2」
  function groupTags(docs: AllDoc[]): string {
    const labels = SCOPE_LABELS as Record<string, string>
    const scopeParts = Object.keys(labels)
      .map((key) => ({ key, n: docs.filter((d) => (d.content_scope ?? 'main') === key).length }))
      .filter((x) => x.n > 0)
      .map((x) => `${labels[x.key]} ${x.n}`)
    const langParts = (['zh', 'en', 'other'] as const)
      .map((key) => ({ key, n: docs.filter((d) => d.language === key).length }))
      .filter((x) => x.n > 0)
      .map((x) => `${langText(x.key)} ${x.n}`)
    return [scopeParts.join('・'), langParts.join('・')].filter(Boolean).join('　')
  }
  const pdfDocs = allDocs.filter((d) => d.source_type === 'upload')
  const errataTotal = [...errataCounts.values()].reduce((sum, n) => sum + n, 0)

  // 清掉某款遊戲的所有文件（PDF 原檔＋索引＋連結）；遊戲本身不動
  async function clearGameDocs(group: { bggName: string; name: string; docs: AllDoc[]; bytes: number }) {
    const paths = group.docs
      .filter((d) => d.source_type === 'upload')
      .map((d) => d.storage_path || `${d.id}.pdf`)
    const ok = await askConfirm(
      `確定要清掉「${group.name}」的 ${group.docs.length} 份文件嗎？\n` +
      `PDF 原檔與搜尋索引都會刪除（約釋放 ${formatMb(group.bytes)}），無法復原。\n` +
      `遊戲本身不會被刪除。`,
    )
    if (!ok) return
    setClearingGame(group.bggName)
    if (paths.length > 0) {
      const removed = await supabase.storage.from('rulebooks').remove(paths)
      if (removed.error) {
        setClearingGame('')
        await askConfirm('刪除 PDF 失敗，沒有繼續：' + removed.error.message)
        return
      }
    }
    const { error } = await supabase
      .from('game_documents')
      .delete()
      .eq('bgg_name', group.bggName)
    setClearingGame('')
    if (error) {
      await askConfirm('PDF 已刪除，但文件列刪除失敗：' + error.message)
    }
    setOpenGames((current) => current.filter((n) => n !== group.bggName))
    void loadUsage()
    setListTick((n) => n + 1)
  }

  // 孤兒檔：Storage 裡有 PDF，但資料庫已經沒有對應的文件列
  const knownPdfNames = new Set(
    allDocs.filter((d) => d.source_type === 'upload').flatMap((d) => [`${d.id}.pdf`, d.storage_path ?? '']),
  )
  const orphanFiles = (usage?.files ?? []).filter(
    (f) => /\.pdf$/i.test(f.name) && !knownPdfNames.has(f.name),
  )
  const orphanBytes = orphanFiles.reduce((sum, f) => sum + f.size, 0)

  async function clearOrphans() {
    if (orphanFiles.length === 0 || running) return
    const ok = await askConfirm(
      `找到 ${orphanFiles.length} 個沒有對應文件列的 PDF，共 ${formatMb(orphanBytes)}。\n` +
      `這些檔案在網站上看不到、也搜不到，確定要刪除嗎？無法復原。`,
    )
    if (!ok) return
    const removed = await supabase.storage
      .from('rulebooks')
      .remove(orphanFiles.map((f) => f.name))
    if (removed.error) {
      setOrphanMsg('刪除失敗：' + removed.error.message)
      return
    }
    setOrphanMsg(`已刪除 ${orphanFiles.length} 個孤兒檔，釋放約 ${formatMb(orphanBytes)}。`)
    void loadUsage()
  }

  function renderDocList(
    label: string,
    docs: AllDoc[],
    filter: (doc: GameDocument) => boolean,
  ) {
    const isPdf = label === 'PDF'
    // 索引四態：尚未索引／索引中／索引成功／索引失敗（資料庫目前只有 none 與 completed）
    const indexKeyOf = (d: { ai_indexed?: boolean | null; index_status?: string | null }) =>
      d.index_status === 'completed' && d.ai_indexed
        ? 'completed'
        : d.index_status === 'failed'
          ? 'failed'
          : d.index_status === 'processing'
            ? 'processing'
            : 'none'
    const matchesFilter = (d: {
      content_scope?: string | null
      language?: string | null
      ai_indexed?: boolean | null
      index_status?: string | null
    }) =>
      !isPdf ||
      ((scopeFilter === 'all' || (d.content_scope ?? 'main') === scopeFilter) &&
        (docLangFilter === 'all' || d.language === docLangFilter) &&
        (indexFilter === 'all' || indexKeyOf(d) === indexFilter))
    const INDEX_CHIPS: { key: string; label: string }[] = [
      { key: 'completed', label: '索引成功' },
      { key: 'processing', label: '索引中' },
      { key: 'failed', label: '索引失敗' },
      { key: 'none', label: '尚未索引' },
    ]
    const indexCount = (key: string) => docs.filter((d) => indexKeyOf(d) === key).length
    const shownDocs = docs.filter(matchesFilter)
    const scopeKeys = Object.keys(SCOPE_LABELS) as DocScope[]
    const scopeCount = (key: string) => docs.filter((d) => (d.content_scope ?? 'main') === key).length
    const langCount = (key: string) => docs.filter((d) => d.language === key).length
    const groups = buildGroups(shownDocs)
    // 缺少什麼：以現有遊戲為單位（排除垃圾桶與僅供參考）；缺擴充只算有擴充資料的遊戲
    const scopesByGame = new Map<string, Set<string>>()
    for (const d of docs) {
      const set = scopesByGame.get(d.bgg_name) ?? new Set<string>()
      set.add(d.content_scope ?? 'main')
      scopesByGame.set(d.bgg_name, set)
    }
    const missingOf = (key: string) =>
      activeGames.filter(
        (g) =>
          !g.reference_only &&
          (key !== 'expansion' || expansionGames.has(g.bgg_name)) &&
          !scopesByGame.get(g.bgg_name)?.has(key),
      )
    const missingMode = isPdf && missingFilter !== 'none'
    const pdfFiltN =
      (scopeFilter !== 'all' ? 1 : 0) +
      (docLangFilter !== 'all' ? 1 : 0) +
      (indexFilter !== 'all' ? 1 : 0) +
      (missingMode ? 1 : 0)
    const missingRows = missingMode
      ? missingOf(missingFilter).filter(
        (g) => !listQuery || compact(`${g.bgg_name} ${g.name}`).includes(listQuery),
      )
      : []
    const trashedGroups = buildGroups(docs).filter((g) => g.trashed && g.bytes > 0)
    const trashedBytes = trashedGroups.reduce((sum, g) => sum + g.bytes, 0)
    const trashedGroupCount = trashedGroups.length
    return (
      <>
        {placeTools(
          toolSlot,
          <>
            {isPdf && (
              <button
                type="button"
                className={toolSlot === undefined ? 'rbv-add' : 'ui-iconbtn'}
                aria-label="上傳 PDF"
                disabled={running}
                onClick={() => setMode(mode === 'pdf' ? null : 'pdf')}
              >
                {toolSlot === undefined ? '＋' : <PlusSvg />}
              </button>
            )}
            {isPdf && docs.length > 0 && (
              <button
                type="button"
                className={toolSlot === undefined ? `rbv-filterbtn ${pdfFiltOpen || pdfFiltN > 0 ? 'on' : ''}` : `ui-iconbtn${pdfFiltOpen || pdfFiltN > 0 ? ' is-on' : ''}${pdfFiltN > 0 ? ' has-dot' : ''}`}
                aria-label="篩選"
                aria-expanded={pdfFiltOpen}
                onClick={() => setPdfFiltOpen((v) => !v)}
              >
                <FilterIcon size={18} />{toolSlot === undefined && pdfFiltN > 0 && <small>{pdfFiltN}</small>}
              </button>
            )}
            <SearchToggle
              value={listSearch}
              onChange={setListSearch}
              placeholder="搜尋遊戲名稱或文件名"
            />
          </>,
        )}
        {isPdf && (
          <div className="rbv-stats rbv-stats-plain rbv-quota">
            <span>
              PDF 檔案 <b>{docs.length}</b> 份
            </span>
            {usage ? (
              <QuotaLine
                label="檔案儲存"
                used={usage.buckets.reduce((sum, b) => sum + Number(b.total_bytes ?? 0), 0)}
                limit={FILE_LIMIT}
                limitText="1 GB"
              />
            ) : (
              <span className="rbv-stats-usage">讀取中…</span>
            )}
            {dbBytes !== null && (
              <QuotaLine label="資料庫" used={dbBytes} limit={DB_LIMIT} limitText="500 MB" />
            )}
          </div>
        )}
        {isPdf && docs.length > 0 && (
          <>
            {pdfFiltOpen && (
              <div className="rbv-filters">
                <div className="rbv-filter">
                  <span className="rbv-filter-label">範圍</span>
                  <div className="rbv-chips" role="group" aria-label="依範圍篩選">
                    {scopeKeys
                      .filter((key) => scopeCount(key) > 0 || scopeFilter === key)
                      .map((key) => (
                        <button
                          key={key}
                          type="button"
                          aria-pressed={scopeFilter === key}
                          className={`rbv-chip ${scopeFilter === key ? 'active' : ''}`}
                          onClick={() => setScopeFilter(scopeFilter === key ? 'all' : key)}
                        >
                          {SCOPE_LABELS[key]}
                          <small>{scopeCount(key)}</small>
                        </button>
                      ))}
                  </div>
                </div>
                <div className="rbv-filter">
                  <span className="rbv-filter-label">語言</span>
                  <div className="rbv-chips" role="group" aria-label="依語言篩選">
                    {(['zh', 'en', 'other'] as const)
                      .filter((key) => langCount(key) > 0 || docLangFilter === key)
                      .map((key) => (
                        <button
                          key={key}
                          type="button"
                          aria-pressed={docLangFilter === key}
                          className={`rbv-chip ${docLangFilter === key ? 'active' : ''}`}
                          onClick={() => setDocLangFilter(docLangFilter === key ? 'all' : key)}
                        >
                          {langText(key)}
                          <small>{langCount(key)}</small>
                        </button>
                      ))}
                  </div>
                </div>
                <div className="rbv-filter">
                  <span className="rbv-filter-label">索引</span>
                  <div className="rbv-chips" role="group" aria-label="依索引狀態篩選">
                    {INDEX_CHIPS.filter((item) => indexCount(item.key) > 0 || indexFilter === item.key).map(
                      (item) => (
                        <button
                          key={item.key}
                          type="button"
                          aria-pressed={indexFilter === item.key}
                          className={`rbv-chip ${indexFilter === item.key ? 'active' : ''}`}
                          onClick={() => setIndexFilter(indexFilter === item.key ? 'all' : item.key)}
                        >
                          {item.label}
                          <small>{indexCount(item.key)}</small>
                        </button>
                      ),
                    )}
                  </div>
                </div>
                <div className="rbv-filter">
                  <span className="rbv-filter-label">排序</span>
                  <div className="rbv-chips" role="group" aria-label="排序方式">
                    <button
                      type="button"
                      aria-pressed={!sortBySize}
                      className={`rbv-chip ${!sortBySize ? 'active' : ''}`}
                      onClick={() => setSortBySize(false)}
                    >
                      依名稱
                    </button>
                    <button
                      type="button"
                      aria-pressed={sortBySize}
                      className={`rbv-chip ${sortBySize ? 'active' : ''}`}
                      onClick={() => setSortBySize(true)}
                    >
                      依大小（大 → 小）
                    </button>
                  </div>
                </div>
                <div className="rbv-filter">
                  <span className="rbv-filter-label">缺少</span>
                  <div className="rbv-chips" role="group" aria-label="依缺少的文件篩選">
                    {scopeKeys.map((key) => (
                      <button
                        key={key}
                        type="button"
                        aria-pressed={missingFilter === key}
                        className={`rbv-chip ${missingFilter === key ? 'active' : ''}`}
                        onClick={() => setMissingFilter(missingFilter === key ? 'none' : key)}
                      >
                        {SCOPE_LABELS[key]}
                        <small>{missingOf(key).length}</small>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </>
        )}
        {label === 'PDF' && (
          <>
            {trashedBytes > 0 && (
              <p className="rb-warn">
                垃圾桶裡的遊戲還有 {trashedGroupCount} 款留著規則書，共 {formatMb(trashedBytes)}。
                在下方找到有「🗑 垃圾桶」標記的遊戲，可以清掉它們的規則書。
              </p>
            )}
            {orphanFiles.length > 0 && (
              <p className="rb-warn">
                有 {orphanFiles.length} 個沒有對應文件列的 PDF 孤兒檔（共 {formatMb(orphanBytes)}）。{' '}
                <button type="button" className="admin-link" onClick={() => void clearOrphans()}>
                  清掉孤兒檔
                </button>
              </p>
            )}
            {orphanMsg && <p className="rb-msg">{orphanMsg}</p>}
          </>
        )}
        {missingMode ? (
          missingRows.length === 0 ? (
            <p className="rb-hint">沒有缺少「{(SCOPE_LABELS as Record<string, string>)[missingFilter]}」的遊戲。</p>
          ) : (
            <>
              <p className="rb-hint">
                缺少「{(SCOPE_LABELS as Record<string, string>)[missingFilter]}」PDF 的遊戲，共 {missingRows.length} 款
                {missingFilter === 'expansion' ? '（只列有擴充資料的遊戲）' : ''}。再點一次上方「缺少」標籤可取消。
              </p>
              <ul className="rbd-list">
                {missingRows.map((g) => (
                  <li className="rbd-group" key={g.bgg_name}>
                    <div className="rbd-head">
                      <span className="rbd-name">{g.name || g.bgg_name}</span>
                      <span className="rbd-count">已有 {docs.filter((d) => d.bgg_name === g.bgg_name).length} 份</span>
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )
        ) : groups.length === 0 ? (
          <p className="rb-hint">
            {docs.length === 0 ? `還沒有任何${label}。` : '沒有符合的文件。'}
          </p>
        ) : (
          <ul className="rbd-list">
            {groups.map((group) => {
              const open = openGames.includes(group.bggName)
              return (
                <li className="rbd-group" key={group.bggName}>
                  <button
                    type="button"
                    className="rbd-head"
                    aria-expanded={open}
                    onClick={() => toggleGame(group.bggName)}
                  >
                    <span className="rbd-name">
                      {group.trashed ? '🗑 ' : ''}
                      {group.name}
                    </span>
                    <span className="rbd-count">
                      {group.docs.length} 份
                      {group.bytes > 0 ? `・${formatMb(group.bytes)}` : ''}
                    </span>
                    <span className="rbd-arrow" aria-hidden="true">
                      {open ? '▴' : '▾'}
                    </span>
                  </button>
                  {isPdf && (
                    <p style={{ margin: '0 0 6px', padding: '0 4px', fontSize: 12, color: '#6b6a5c' }}>
                      {groupTags(group.docs)}
                    </p>
                  )}
                  {open && group.trashed && (
                    <p className="rb-warn">
                      這款遊戲已在垃圾桶。{' '}
                      <button
                        type="button"
                        className="rbd-del"
                        disabled={clearingGame === group.bggName}
                        onClick={() => void clearGameDocs(group)}
                      >
                        {clearingGame === group.bggName
                          ? '清除中…'
                          : `清掉這款的規則書（釋放 ${formatMb(group.bytes)}）`}
                      </button>
                    </p>
                  )}
                  {open && (
                    <GameDocGroup
                      key={`${group.bggName}-${listTick}`}
                      bggName={group.bggName}
                      sizeByName={sizeByName}
                      filter={(d) => filter(d) && matchesFilter(d)}
                      onChanged={() => setListTick((n) => n + 1)}
                      onDeleted={() => void loadUsage()}
                    />
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </>
    )
  }
  function toggleGame(bggName: string) {
    setOpenGames((current) =>
      current.includes(bggName)
        ? current.filter((n) => n !== bggName)
        : [...current, bggName],
    )
  }

  // 切換分頁時，玩錯紀錄與詞庫直接顯示原表單；連結有待審投稿就自動展開
  function selectTab(next: UploadTab) {
    setTab(next)
    setMode(
      next === 'errata'
        ? 'errata'
        : next === 'glossary'
          ? 'glossary'
          : next === 'link' && linkPending > 0
            ? 'link'
            : null,
    )
  }

  return (
    <div className="rb">
      <div className="rbv-subtabs rbv-four" role="tablist" aria-label="上傳檔案分頁">
        {(
          [
            ['pdf', 'PDF', 0],
            ['link', '連結', linkPending],
            ['errata', '玩錯紀錄', Math.max(0, pendingErrata - subs.rows.length)],
            ['glossary', '詞庫', glossaryPending],
          ] as const
        ).map(([key, label, count]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            disabled={running}
            onClick={() => selectTab(key)}
          >
            {label}
            <PendingBadge count={count} />
          </button>
        ))}
      </div>
      {gamesError && <p className="admin-error">{gamesError}</p>}

      {mode === 'pdf' && (
        <UploadModal title="批次上傳規則書" locked={running} onClose={() => setMode(null)}>
          <p className="rb-hint">
            一次選多個 PDF（文字版，每個最大 50 MB）。用瀏覽器開啟能選取文字或按 Ctrl+F 搜尋，才算可用的文字版。系統會從檔名猜遊戲，猜不到的請自己選。
            檔名含 faq 或 errata／勘誤會自動歸類，其餘當規則書。確認後按「全部上傳」，
            會一份一份處理，失敗不影響其他檔。上傳的 PDF 只有管理者看得到。
          </p>

          <label className="rb-pick">
            <span>選擇 PDF（可多選）</span>
            <input
              key={pickerKey}
              type="file"
              accept="application/pdf,.pdf"
              multiple
              disabled={running || games.length === 0}
              onChange={(event) => addFiles(event.target.files)}
            />
          </label>

          {notice && <p className="admin-error">{notice}</p>}

          {rows.length > 0 && (
            <>
              <ul className="rb-list">
                {rows.map((row) => {
                  const locked =
                    running || row.status === 'uploading' || row.status === 'done'
                  return (
                    <li className={`rb-row rb-${row.status}`} key={row.id}>
                      <div className="rb-row-head">
                        <span className="rb-file">
                          {row.file.name}
                          <small>　{formatMb(row.file.size)}</small>
                        </span>
                        <span className="rb-chip">{STATUS_LABEL[row.status]}</span>
                        {!locked && (
                          <button
                            type="button"
                            className="rb-x"
                            aria-label="移除這個檔案"
                            onClick={() => removeRow(row.id)}
                          >
                            ✕
                          </button>
                        )}
                      </div>

                      {row.status !== 'done' && (
                        <div className="rb-fields">
                          <GamePicker
                            games={activeGames}
                            value={row.bggName}
                            disabled={locked}
                            onChange={(bggName) =>
                              updateRow(row.id, { bggName, guessed: false })
                            }
                          />
                          {row.guessed && row.bggName && (
                            <small className="rb-guess">遊戲是從檔名猜的，請確認</small>
                          )}
                          <select
                            value={row.language}
                            disabled={locked}
                            onChange={(event) =>
                              updateRow(row.id, {
                                language: event.target.value as Lang,
                                langStatus: 'manual',
                                langManual: true,
                              })
                            }
                          >
                            <option value="zh">語言：中文（繁體／簡體）</option>
                            <option value="en">語言：英文</option>
                            <option value="other">語言：其他（德文、波蘭文…）</option>
                          </select>
                          <small className="rb-guess">
                            {row.langStatus === 'detecting' && '正在讀 PDF 內容判斷語言…'}
                            {row.langStatus === 'detected' && '語言是依 PDF 內容判斷的，不對可以直接改'}
                            {row.langStatus === 'unknown' &&
                              '讀不到足夠的文字（可能是掃描檔），語言先依檔名猜，請自己確認'}
                            {row.langStatus === 'manual' && '語言已手動指定'}
                          </small>
                          <select
                            value={row.scope}
                            disabled={locked}
                            onChange={(event) =>
                              updateRow(row.id, {
                                scope: event.target.value as DocScope,
                                scopeManual: true,
                              })
                            }
                          >
                            {(Object.keys(SCOPE_LABELS) as DocScope[]).map((key) => (
                              <option key={key} value={key}>
                                範圍：{SCOPE_LABELS[key]}
                              </option>
                            ))}
                          </select>
                          {!row.scopeManual && (
                            <small className="rb-guess">範圍是系統猜的（依檔名與內容），不對請直接改</small>
                          )}
                          {row.scope === 'expansion' && (
                            <input
                              type="text"
                              maxLength={60}
                              disabled={locked}
                              placeholder="擴充名稱，例如：Kami Unbound"
                              value={row.expansionName}
                              onChange={(event) =>
                                updateRow(row.id, { expansionName: event.target.value })
                              }
                            />
                          )}
                        </div>
                      )}

                      {row.file.size > LARGE_FILE_BYTES &&
                        row.status !== 'done' && (
                          <p className="rb-warn">
                            檔案偏大（{formatMb(row.file.size)}）。仍可上傳，但若官方有
                            Lo-res／Compact 版，建議改用較小的檔案。
                          </p>
                        )}

                      {row.message && (
                        <p
                          className={
                            row.status === 'error' ? 'admin-error rb-msg' : 'rb-msg'
                          }
                        >
                          {row.message}
                        </p>
                      )}
                    </li>
                  )
                })}
              </ul>

              <div className="rb-actions">
                <button
                  type="button"
                  className="ma-btn"
                  disabled={
                    running ||
                    pending.length === 0 ||
                    missingGame > 0 ||
                    rows.some((r) => r.langStatus === 'detecting')
                  }
                  onClick={uploadAll}
                >
                  {running
                    ? '上傳中，請不要關閉視窗…'
                    : errorCount > 0 && pending.length === errorCount
                      ? `重試失敗的 ${errorCount} 份`
                      : `全部上傳（${pending.length} 份）`}
                </button>
                {doneCount > 0 && !running && (
                  <button type="button" className="admin-link" onClick={clearDone}>
                    清除已完成的 {doneCount} 筆
                  </button>
                )}
              </div>
              {missingGame > 0 && (
                <p className="rb-hint">還有 {missingGame} 份沒選遊戲。</p>
              )}
            </>
          )}
        </UploadModal>
      )}

      {mode === 'link' && (
        <UploadModal title="貼連結" locked={linkBusy} onClose={() => setMode(null)}>
          <form className="rb-fields rb-linkform" onSubmit={submitLink}>
            <label className="admin-field">
              <span>連結（YouTube 會自動帶入標題；bilibili 請自己填）</span>
              <input
                type="url"
                placeholder="貼上 https://…"
                value={linkUrl}
                autoFocus
                onChange={(event) => {
                  setLinkUrl(event.target.value)
                  setLinkError('')
                  setLinkDone('')
                }}
              />
            </label>
            <label className="admin-field">
              <span>
                標題（選填）
                {titleLoading && '　正在讀取影片名稱…'}
              </span>
              <input
                type="text"
                placeholder="例如：官方 FAQ"
                value={linkTitle}
                onChange={(event) => setLinkTitle(event.target.value)}
              />
            </label>
            <GamePicker
              games={activeGames}
              value={linkGame}
              onChange={(bggName) => {
                setLinkGame(bggName)
                setLinkError('')
                setLinkDone('')
              }}
            />
            {titleHint && <p className="rb-hint">{titleHint}</p>}
            {linkUrl.trim() !== '' && (
              <p className="rb-hint">
                將新增為：{isVideoUrl(linkUrl) ? '▶ 影片' : '🔗 網頁'}
                ｜遊戲：{activeGames.find((g) => g.bgg_name === linkGame)?.name || '（尚未選）'}
                ｜{isVideoUrl(linkUrl) ? '影片名稱' : '標題'}：{linkTitle.trim() || '（尚未填）'}
              </p>
            )}

            {linkError && <p className="admin-error">{linkError}</p>}
            {linkDone && <p className="rb-msg">{linkDone}</p>}

            <button className="ma-btn" type="submit" disabled={linkBusy || !linkGame}>
              {linkBusy ? '新增中…' : linkGame ? '新增連結' : '請先選遊戲'}
            </button>
          </form>
        </UploadModal>
      )}

      {mode === 'errata' && (
        <>
          <TermSuggestionsAdmin />
          <ErrataAdmin toolSlot={toolSlot} onChanged={() => void loadUsage()}
            renderPicker={(value, onChange) => (
              <GamePicker games={activeGames} value={value} onChange={onChange} />
            )}
          />
        </>
      )}

      {mode === 'glossary' && (
        <SubmissionsAdmin
          kind="glossary"
          rows={subs.rows}
          error={subs.error}
          onChanged={() => void subs.reload()}
          onUseLink={() => { }}
        />
      )}

      {mode === 'glossary' && <GlossaryMisses onCopied={() => setGlossOpenTick((n) => n + 1)} />}

      {mode === 'glossary' && (
        <GlossaryAdmin
          toolSlot={toolSlot}
          games={activeGames}
          openSignal={glossOpenTick}
          renderPicker={(value, onChange) => (
            <GamePicker games={activeGames} value={value} onChange={onChange} />
          )}
        />
      )}

      {tab === 'link' && (
        <SubmissionsAdmin
          kind="link"
          rows={subs.rows}
          error={subs.error}
          onChanged={() => void subs.reload()}
          onUseLink={(row: AdminSubmission) => {
            setLinkFromSub(row.id)
            setLinkGame(row.bgg_name)
            autoTitleRef.current = ''
            setLinkTitle(row.title)
            setLinkUrl(row.value)
            setLinkError('')
            setLinkDone('')
            setMode('link')
          }}
        />
      )}

      {tab === 'link' && (
        <RulebookOverviewList
          rows={coverRows}
          loaded={docsLoaded && games.length > 0}
          pdfFilter={pdfFilter}
          setPdfFilter={setPdfFilter}
          linkFilter={linkFilter}
          setLinkFilter={setLinkFilter}
          pendingOnly={pendingOnly}
          setPendingOnly={setPendingOnly}
          query={ovQuery}
          setQuery={setOvQuery}
          openIds={ovOpen}
          onToggle={(id) =>
            setOvOpen((cur) => (cur.includes(id) ? cur.filter((n) => n !== id) : [...cur, id]))
          }
          sizeByName={sizeByName}
          listTick={listTick}
          onChanged={() => setListTick((n) => n + 1)}
          onDeleted={() => void loadUsage()}
          toolSlot={toolSlot}
          leading={
            <button
              type="button"
              className={toolSlot === undefined ? 'rbv-add' : 'ui-iconbtn'}
              aria-label="貼連結"
              disabled={running}
              onClick={() => setMode(mode === 'link' ? null : 'link')}
            >
              {toolSlot === undefined ? '＋' : <PlusSvg />}
            </button>
          }
          onAddLink={(id) => {
            setLinkGame(id)
            setLinkDone('')
            setLinkError('')
            setMode('link')
          }}
        />
      )}

      {sub === 'files' &&
        renderDocList('PDF', pdfDocs, (d) => d.source_type === 'upload')}
      {mode === 'errata' && (
        <p className="rb-hint">
          玩錯紀錄共 {errataTotal} 份（{errataCounts.size} 款遊戲）。
        </p>
      )}
    </div>
  )
}
