import { useEffect, useState } from 'react'
import { PRESET_GROUPS, type PresetItem } from '../lib/scoreSheet'
import IconView from './IconView'
import SectionHelp from './SectionHelp'
import '../styles/icon-picker.css'

// 共用面板：圖示選擇與「常用資源」合併成同一個地方（計分表編輯、遊戲桌編輯都用它）
// 兩種用法：
//   選圖示（改某一列）：顯示常用資源（有給 onPreset 才顯示）＋ 圖示格 ＋ 自己輸入。
//     點常用資源 → onPreset（呼叫端把名稱與圖示一起填進這一列）；點圖示 → onIcon。
//   加資源（新增列）：只顯示常用資源，附「整組加入」（onGroup）。
// 常用資源每一組平常收起來，點組名才展開（省空間）。

// 最近用過的圖示（存在這支裝置的瀏覽器）：剛用的排最前面，舊的往後退
const RECENT_KEY = 'boardgame-recent-icons'
const MAX_ICONS = 32 // 四排 × 8 個

function loadRecent(): string[] {
  try {
    const data: unknown = JSON.parse(window.localStorage.getItem(RECENT_KEY) ?? '[]')
    return Array.isArray(data) ? data.filter((x): x is string => typeof x === 'string' && x !== '').slice(0, MAX_ICONS) : []
  } catch {
    return []
  }
}

function saveRecent(icon: string): void {
  try {
    const next = [icon, ...loadRecent().filter((x) => x !== icon)].slice(0, MAX_ICONS)
    window.localStorage.setItem(RECENT_KEY, JSON.stringify(next))
  } catch {
    // 瀏覽器擋住儲存：這次不記，不影響選圖示
  }
}

// 圖示搜尋：離線資料（emojibase-data 繁體中文），打開「換其他圖示」才載入；只留 Emoji 14（2021）以前
type EmojiRow = { emoji: string; label: string; tags: string[] }
let emojiCache: EmojiRow[] | null = null

// 套件沒收的口語詞：搜尋這些字時，順便找對應的關鍵字
const EXTRA: Record<string, string[]> = {
  錢: ['金錢', '硬幣', '鈔票'],
  金幣: ['硬幣', '金錢'],
  木頭: ['木', '樹'],
  石頭: ['岩石'],
  勝利: ['獎盃', '獎牌'],
  分數: ['星星', '獎盃'],
  血: ['血', '紅'],
  愛心: ['心'],
  扣分: ['禁止', '叉'],
}

async function loadEmoji(): Promise<EmojiRow[]> {
  if (emojiCache) return emojiCache
  const mod = (await import('emojibase-data/zh-hant/data.json')) as unknown as {
    default: { emoji: string; label: string; tags?: string[]; version: number }[]
  }
  emojiCache = mod.default
    .filter((e) => e.version <= 14)
    .map((e) => ({ emoji: e.emoji, label: e.label, tags: e.tags ?? [] }))
  return emojiCache
}

function searchEmoji(rows: EmojiRow[], q: string): string[] {
  const words = [q, ...(EXTRA[q] ?? [])].map((w) => w.toLowerCase())
  const out: string[] = []
  for (const r of rows) {
    const hay = [r.label, ...r.tags].join(' ').toLowerCase()
    if (words.some((w) => hay.includes(w))) out.push(r.emoji)
    if (out.length >= 40) break
  }
  return out
}

export default function IconPresetPicker({
  onIcon,
  onPreset,
  onGroup,
  isUsed,
  showIcons = true,
}: {
  onIcon?: (icon: string) => void
  onPreset?: (item: PresetItem) => void
  onGroup?: (items: PresetItem[]) => void
  isUsed?: (name: string) => boolean
  showIcons?: boolean
}) {
  const [open, setOpen] = useState<Record<string, boolean>>({})
  const [iconsOpen, setIconsOpen] = useState(false)

  const [recent] = useState(loadRecent)

  const hasPresets = onPreset !== undefined
  const [query, setQuery] = useState('')
  const [rows, setRows] = useState<EmojiRow[] | null>(emojiCache)
  const [failed, setFailed] = useState(false)
  const iconsVisible = !hasPresets || iconsOpen
  const q = query.trim()

  // 展開（或沒有常用資源時一打開）才載入搜尋資料
  useEffect(() => {
    if (!iconsVisible || rows !== null || failed) return
    let alive = true
    loadEmoji()
      .then((r) => alive && setRows(r))
      .catch(() => alive && setFailed(true))
    return () => {
      alive = false
    }
  }, [iconsVisible, rows, failed])

  const results = q === '' ? recent : rows ? searchEmoji(rows, q) : []

  function choose(icon: string) {
    // 只記表情符號與色球，打字打到的一般文字不留在清單裡
    if (icon.startsWith('dot:') || /\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(icon)) saveRecent(icon)
    onIcon?.(icon)
  }

  return (
    <div className="ipk-root ipk-root">
      {onPreset && (
        <div className="ipk-block">
          <SectionHelp
            tag="h4"
            className="ipk-title"
            noteClass="ipk-note"
            title="常用資源"
            help={
              onGroup
                ? '點組名展開，點一個＝這一列改成它；「整組加入」會把這一組全部加成新的列。之後都可以再改名稱與圖示。'
                : '點組名展開，點一個常用資源，會自動填好名稱與圖示。'
            }
          />
          {PRESET_GROUPS.map((g) => {
            const isOpen = open[g.label] === true
            return (
              <div key={g.label} className="ipk-group">
                <div className="ipk-group-head">
                  <button
                    type="button"
                    className="ipk-fold"
                    aria-expanded={isOpen}
                    onClick={() => setOpen((cur) => ({ ...cur, [g.label]: !isOpen }))}
                  >
                    <span className="ipk-arrow" aria-hidden="true">
                      {isOpen ? '▾' : '▸'}
                    </span>
                    {g.label}
                    <span className="ipk-count">{g.items.length}</span>
                  </button>
                  {onGroup && (
                    <button type="button" className="ipk-link" onClick={() => onGroup(g.items)}>
                      整組加入
                    </button>
                  )}
                </div>
                {isOpen && (
                  <div className="ipk-chips">
                    {g.items.map((it) => (
                      <button
                        key={it.name}
                        type="button"
                        className="ipk-chip"
                        disabled={isUsed?.(it.name) ?? false}
                        onClick={() => onPreset(it)}
                      >
                        <IconView icon={it.icon} /> {it.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      {showIcons && onIcon && (
        <div className="ipk-block">
          {hasPresets ? (
            <button
              type="button"
              className="ipk-fold"
              aria-expanded={iconsOpen}
              onClick={() => setIconsOpen((v) => !v)}
            >
              <span className="ipk-arrow" aria-hidden="true">
                {iconsOpen ? '▾' : '▸'}
              </span>
              換其他圖示
            </button>
          ) : (
            <p className="ipk-title">選圖示</p>
          )}
          {iconsVisible && (
            <>
              <input
                className="ipk-input"
                value={query}
                aria-label="搜尋圖示"
                placeholder="搜尋圖示，例如：錢、劍、木頭"
                onChange={(event) => setQuery(event.target.value)}
              />
              {failed && <p className="ipk-empty">搜尋資料載入失敗，仍可貼上自己的符號。</p>}
              {!failed && q !== '' && rows === null && <p className="ipk-empty">載入中…</p>}
              {!failed && q !== '' && rows !== null && results.length === 0 && <p className="ipk-empty">找不到，換個字試試。</p>}
              {results.length > 0 && (
                <div className="ipk-grid">
                  {results.map((icon) => (
                    <button key={icon} type="button" className="ipk-icon" onClick={() => choose(icon)}>
                      <IconView icon={icon} />
                    </button>
                  ))}
                </div>
              )}
              <div className="ipk-custom">
                <SectionHelp
                  tag="h4"
                  className="ipk-title"
                  noteClass="ipk-note"
                  title="貼上自己的符號"
                  help="貼上的符號如果太新，舊電腦會顯示成方框。"
                />
                <input
                  className="ipk-input"
                  value=""
                  aria-label="自己輸入表情符號"
                  placeholder="貼上表情符號"
                  onChange={(event) => {
                    const v = Array.from(event.target.value).slice(0, 2).join('')
                    if (v) choose(v)
                  }}
                />
              </div>
            </>
          )}
        </div>
      )}
    </div>
  )
}
