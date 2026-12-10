import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { supabase } from '../lib/supabase'
import { PREFIX_TO_BGG, SUFFIX_KIND } from '../data/component/toolCoverage'
import { hasHoldables } from '../data/component/holdables'
import { FilterIcon } from './ToolIcons'
import SearchToggle from './SearchToggle'
import '../styles/tool-coverage.css'

type Game = { bggName: string; name: string; referenceOnly?: boolean }
type Tpl = { bgg: string; tool: string; official: boolean; shared: boolean }
type Cell = { off: number; shared: number; file: boolean }
type Kind = 'cards' | 'resources' | 'scoring' | 'gallery'
type Row = {
    game: Game
    cards: Cell
    resource: Cell
    score: Cell
    dice: Cell
    hold: Cell
    gallery: Cell
    hasOfficial: boolean
    hasAny: boolean
}

const blank = (): Cell => ({ off: 0, shared: 0, file: false })

// 篩選面板：每一列一種專屬資料，三個選項「全部／有／沒有」，後面帶款數
type FKey = 'cards' | 'resource' | 'score' | 'dice' | 'hold' | 'gallery'
type Mode = 'all' | 'has' | 'none'
const FILTER_KINDS: { key: FKey; label: string }[] = [
    { key: 'cards', label: '卡表' },
    { key: 'resource', label: '資源' },
    { key: 'score', label: '計分' },
    { key: 'dice', label: '骰子' },
    { key: 'hold', label: '持有' },
    { key: 'gallery', label: '圖鑑' },
]
// 有＝官方專屬或資料檔；只有人分享的算「沒有」（這個分頁的目的是找出還缺官方專屬的遊戲）
const hasCell = (c: Cell) => c.off > 0 || c.file

// 只看檔名、不載入內容：src\data\component\ 底下的 .ts 檔（lazy，不會被執行）
const COMPONENT_FILES = Object.keys(import.meta.glob('../data/component/*.ts'))

function fileKinds(): Map<string, Set<Kind>> {
    const map = new Map<string, Set<Kind>>()
    for (const path of COMPONENT_FILES) {
        const base = (path.split('/').pop() ?? '').replace(/\.ts$/, '')
        const m = /^(.*?)(DevCards|Cards|Resources|Scoring|Terms|Monsters)$/.exec(base)
        if (!m) continue
        const bgg = PREFIX_TO_BGG[m[1]]
        if (!bgg) continue
        const set = map.get(bgg) ?? new Set<Kind>()
        set.add(SUFFIX_KIND[m[2]])
        map.set(bgg, set)
    }
    return map
}

// 官＝官方專屬（資料庫）、享＝已分享（資料庫）、檔＝資料檔（src\data\component）
function cellText(c: Cell): string {
    const parts: string[] = []
    if (c.off > 0) parts.push('官')
    if (c.shared > 0) parts.push(`享${c.shared}`)
    if (c.file) parts.push('檔')
    return parts.length ? parts.join(' ') : '—'
}

// 管理中心「集點聚會 → 工具」：每款遊戲目前有哪些專屬資料。
// 資源／計分／骰子＝資料庫裡官方或已分享的歷史設定；卡表、圖鑑＝資料檔；資源、計分也看資料檔。
export default function ToolCoverageAdmin({
    games,
    toolSlot,
}: {
    games: Game[]
    toolSlot?: HTMLElement | null
}) {
    const [tpls, setTpls] = useState<Tpl[] | null>(null)
    const [error, setError] = useState('')
    const [search, setSearch] = useState('')
    const [panel, setPanel] = useState(false)
    const [filters, setFilters] = useState<Record<FKey, Mode>>({ cards: 'all', resource: 'all', score: 'all', dice: 'all', hold: 'all', gallery: 'all' })
    const activeCount = FILTER_KINDS.filter((k) => filters[k.key] !== 'all').length

    useEffect(() => {
        let alive = true
        void (async () => {
            const { data, error: err } = await supabase.rpc('get_score_templates', { p_bgg_name: null })
            if (!alive) return
            if (err) {
                setError('讀取失敗：' + err.message)
                setTpls([])
                return
            }
            setTpls(
                ((data ?? []) as {
                    out_bgg_name: string | null
                    out_tool: string | null
                    out_is_official: boolean
                    out_is_shared: boolean
                }[])
                    .filter((r) => r.out_bgg_name && (r.out_is_official || r.out_is_shared))
                    .map((r) => ({
                        bgg: r.out_bgg_name as string,
                        tool: r.out_tool ?? 'score',
                        official: r.out_is_official,
                        shared: r.out_is_shared,
                    })),
            )
        })()
        return () => {
            alive = false
        }
    }, [])

    const rows = useMemo<Row[]>(() => {
        const db = new Map<string, { resource: Cell; score: Cell; dice: Cell }>()
        for (const t of tpls ?? []) {
            const cur = db.get(t.bgg) ?? { resource: blank(), score: blank(), dice: blank() }
            const key = t.tool === 'resource' ? 'resource' : t.tool === 'dice' ? 'dice' : 'score'
            if (t.official) cur[key].off += 1
            else cur[key].shared += 1
            db.set(t.bgg, cur)
        }
        const files = fileKinds()
        return games
            .filter((g) => !g.referenceOnly)
            .map((game) => {
                const d = db.get(game.bggName)
                const f = files.get(game.bggName)
                const cards = { ...blank(), file: !!f?.has('cards') }
                const resource = { ...(d?.resource ?? blank()), file: !!f?.has('resources') }
                const score = { ...(d?.score ?? blank()), file: !!f?.has('scoring') }
                const dice = d?.dice ?? blank()
                // 持有卡牌：看 data/component/holdables.ts 有沒有登記這款（聚會房間「玩家」分頁的「我的卡片」）
                const hold = { ...blank(), file: hasHoldables(game.bggName) }
                const gallery = { ...blank(), file: !!f?.has('gallery') }
                const toolCells = [cards, resource, score, dice, hold]
                const hasOfficial = toolCells.some((c) => c.off > 0 || c.file)
                const hasAny = hasOfficial || toolCells.some((c) => c.shared > 0) || gallery.file
                return { game, cards, resource, score, dice, hold, gallery, hasOfficial, hasAny }
            })
    }, [games, tpls])

    const keyword = search.trim().toLowerCase()
    const shown = rows
        .filter((r) => FILTER_KINDS.every((k) => filters[k.key] === 'all' || (filters[k.key] === 'has') === hasCell(r[k.key])))
        .filter((r) => !keyword || r.game.name.toLowerCase().includes(keyword) || r.game.bggName.toLowerCase().includes(keyword))
        .sort((a, b) => a.game.name.localeCompare(b.game.name, 'zh-Hant'))

    const total = rows.length
    const withOfficial = rows.filter((r) => r.hasOfficial).length
    const withAny = rows.filter((r) => r.hasAny).length

    const tools = (
        <>
            <button
                type="button"
                className={`ui-iconbtn${panel || activeCount > 0 ? ' is-on' : ''}${activeCount > 0 ? ' has-dot' : ''}`}
                aria-label="篩選"
                aria-expanded={panel}
                onClick={() => setPanel((v) => !v)}
            >
                <FilterIcon />
            </button>
            <SearchToggle value={search} onChange={setSearch} placeholder="搜尋遊戲名稱" />
        </>
    )

    const th = { textAlign: 'left' as const, padding: '6px 4px', fontWeight: 600, opacity: 0.8 }
    const td = { padding: '8px 4px', borderTop: '1px solid rgba(128,128,128,.25)' }

    return (
        <div className="lga-tool-cover">
            {toolSlot ? createPortal(tools, toolSlot) : null}
            {error && <p className="loy-admin-message">{error}</p>}
            {tpls === null ? (
                <p>讀取中…</p>
            ) : (
                <>
                    <p style={{ margin: '4px 0 4px', opacity: 0.85 }}>
                        共 {total} 款｜有專屬工具資料 {withOfficial}｜完全沒有 {total - withAny}
                        {activeCount > 0 ? `（已套用 ${activeCount} 項篩選，列出 ${shown.length} 款）` : ''}
                    </p>
                    {panel && (
                        <div className="tc-panel">
                            {FILTER_KINDS.map((k) => {
                                const n = rows.filter((r) => hasCell(r[k.key])).length
                                const opts: [Mode, string, number][] = [
                                    ['all', '全部', total],
                                    ['has', '有', n],
                                    ['none', '沒有', total - n],
                                ]
                                return (
                                    <div className="tc-row" key={k.key}>
                                        <span className="tc-label">{k.label}</span>
                                        <div className="tc-chips">
                                            {opts.map(([m, label, count]) => (
                                                <button
                                                    key={m}
                                                    type="button"
                                                    className={`tc-chip${filters[k.key] === m ? ' on' : ''}`}
                                                    aria-pressed={filters[k.key] === m}
                                                    onClick={() => setFilters((f) => ({ ...f, [k.key]: m }))}
                                                >
                                                    {label} <b>{count}</b>
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                )
                            })}
                            <p className="tc-note">有＝官方專屬或資料檔；只有人分享的算「沒有」。</p>
                        </div>
                    )}
                    <p style={{ margin: '0 0 10px', opacity: 0.65, fontSize: 12 }}>
                        官＝官方專屬、享＝已分享、檔＝資料檔（卡表、資源、計分預設、圖鑑）；骰子只看資料庫；持有的「檔」＝已在 holdables.ts 登記
                    </p>
                    <table style={{ width: '100%', tableLayout: 'fixed', borderCollapse: 'collapse', fontSize: 14 }}>
                        <colgroup>
                            <col style={{ width: '30%' }} />
                            <col style={{ width: '14%' }} />
                            <col style={{ width: '14%' }} />
                            <col style={{ width: '14%' }} />
                            <col style={{ width: '14%' }} />
                            <col style={{ width: '14%' }} />
                        </colgroup>
                        <thead>
                            <tr>
                                <th style={th}>遊戲</th>
                                <th style={th}>卡表</th>
                                <th style={th}>資源</th>
                                <th style={th}>計分</th>
                                <th style={th}>骰子</th>
                                <th style={th}>持有</th>
                            </tr>
                        </thead>
                        <tbody>
                            {shown.map((r) => (
                                <tr key={r.game.bggName}>
                                    <td style={{ ...td, overflowWrap: 'anywhere' }}>
                                        {r.game.name}
                                        {r.gallery.file && <span style={{ opacity: 0.6, fontSize: 12 }}> ・圖鑑</span>}
                                    </td>
                                    <td style={td}>{cellText(r.cards)}</td>
                                    <td style={td}>{cellText(r.resource)}</td>
                                    <td style={td}>{cellText(r.score)}</td>
                                    <td style={td}>{cellText(r.dice)}</td>
                                    <td style={td}>{cellText(r.hold)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                    {shown.length === 0 && <p style={{ opacity: 0.7 }}>沒有符合的遊戲。</p>}
                </>
            )}
        </div>
    )
}
