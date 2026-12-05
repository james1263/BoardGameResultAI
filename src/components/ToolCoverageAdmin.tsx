import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { supabase } from '../lib/supabase'
import { FilterIcon } from './ToolIcons'
import SearchToggle from './SearchToggle'

type Game = { bggName: string; name: string; referenceOnly?: boolean }
type Tpl = { bgg: string; tool: string; official: boolean; shared: boolean }
type Cell = { off: number; shared: number }
type Row = { game: Game; resource: Cell; score: Cell; dice: Cell; hasOfficial: boolean; hasAny: boolean }

const EMPTY: Cell = { off: 0, shared: 0 }

function cellText(c: Cell): string {
    if (c.off > 0) return c.shared > 0 ? `官方＋${c.shared}` : '官方'
    if (c.shared > 0) return `分享 ${c.shared}`
    return '—'
}

// 管理中心「集點聚會 → 工具」：每款遊戲目前有沒有「官方」或「已分享」的專屬工具（資源／計分／骰子）。
// 只算官方與已分享的；自己沒分享的不算。專屬卡表目前不存在資料庫，這裡還看不到。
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
    const [onlyMissing, setOnlyMissing] = useState(true)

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
        const map = new Map<string, { resource: Cell; score: Cell; dice: Cell }>()
        for (const t of tpls ?? []) {
            const cur = map.get(t.bgg) ?? { resource: { ...EMPTY }, score: { ...EMPTY }, dice: { ...EMPTY } }
            const key = t.tool === 'resource' ? 'resource' : t.tool === 'dice' ? 'dice' : 'score'
            if (t.official) cur[key].off += 1
            else cur[key].shared += 1
            map.set(t.bgg, cur)
        }
        return games
            .filter((g) => !g.referenceOnly)
            .map((game) => {
                const c = map.get(game.bggName) ?? { resource: EMPTY, score: EMPTY, dice: EMPTY }
                const hasOfficial = c.resource.off + c.score.off + c.dice.off > 0
                const hasAny = hasOfficial || c.resource.shared + c.score.shared + c.dice.shared > 0
                return { game, ...c, hasOfficial, hasAny }
            })
    }, [games, tpls])

    const keyword = search.trim().toLowerCase()
    const shown = rows
        .filter((r) => (onlyMissing ? !r.hasOfficial : true))
        .filter((r) => !keyword || r.game.name.toLowerCase().includes(keyword) || r.game.bggName.toLowerCase().includes(keyword))
        .sort((a, b) => a.game.name.localeCompare(b.game.name, 'zh-Hant'))

    const total = rows.length
    const withOfficial = rows.filter((r) => r.hasOfficial).length
    const withAny = rows.filter((r) => r.hasAny).length

    const tools = (
        <>
            <button
                type="button"
                className={`ui-iconbtn${onlyMissing ? ' is-on has-dot' : ''}`}
                aria-label="只顯示還沒有官方專屬工具的遊戲"
                aria-pressed={onlyMissing}
                onClick={() => setOnlyMissing((v) => !v)}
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
                    <p style={{ margin: '4px 0 10px', opacity: 0.85 }}>
                        共 {total} 款｜有官方專屬 {withOfficial}｜有官方或分享 {withAny}｜完全沒有 {total - withAny}
                        {onlyMissing ? '（目前只列還沒有官方的）' : ''}
                    </p>
                    <table style={{ width: '100%', tableLayout: 'fixed', borderCollapse: 'collapse', fontSize: 14 }}>
                        <colgroup>
                            <col style={{ width: '40%' }} />
                            <col style={{ width: '20%' }} />
                            <col style={{ width: '20%' }} />
                            <col style={{ width: '20%' }} />
                        </colgroup>
                        <thead>
                            <tr>
                                <th style={th}>遊戲</th>
                                <th style={th}>資源</th>
                                <th style={th}>計分</th>
                                <th style={th}>骰子</th>
                            </tr>
                        </thead>
                        <tbody>
                            {shown.map((r) => (
                                <tr key={r.game.bggName}>
                                    <td style={{ ...td, overflowWrap: 'anywhere' }}>{r.game.name}</td>
                                    <td style={td}>{cellText(r.resource)}</td>
                                    <td style={td}>{cellText(r.score)}</td>
                                    <td style={td}>{cellText(r.dice)}</td>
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
