import { useMemo, useState } from 'react'
import { activeGroups, type HoldItem, type HoldSpec } from '../data/component/holdables'
import { type GameTableData } from '../lib/gameTable'
import SectionHelp from './SectionHelp'
import '../styles/table-holdings.css'

// 持有卡牌（旭日、羅倫佐共用；哪款有什麼卡由 data/component/holdables.ts 登記，這裡不 import 任何一款的卡表）。
// 資料存在資料庫（同桌即時看到）：table.holdings＝{玩家id:{項目id:張數}}、table.holdSets＝這桌用到的組別。
// 畫面併在聚會房間「玩家」分頁：小卡顯示摘要（holdSummary）、玩家展開後是「我的卡片」（HoldingsEditor）、
// 清單下方是「這局用的組別」與「全桌統計」（HoldingsTools）。
// 誰能改：管理者改全部；玩家只能改自己綁定的那一格（editable 由外面決定）；組別只有管理者能改。

type Held = Record<string, number> | undefined

function heldTotal(h: Held): number {
  return Object.values(h ?? {}).reduce((s, n) => s + n, 0)
}

// 例如「領袖 2・發展卡 5」；一張都沒有回空字串
export function holdSummary(spec: HoldSpec, held: Held): string {
  if (!held) return ''
  return spec.cats
    .map((c) => ({
      label: c.label,
      n: Object.entries(held).reduce((s, [id, n]) => s + (spec.byId.get(id)?.cat === c.key ? n : 0), 0),
    }))
    .filter((x) => x.n > 0)
    .map((x) => `${x.label} ${x.n}`)
    .join('・')
}

function Detail({ item }: { item: HoldItem }) {
  return (
    <div className="gth-detail">
      {item.lines.map((l, i) => (
        <p key={i}>{l}</p>
      ))}
      {item.draft && <small>中文效果是自譯摘要，【待核對】，請以實體卡為準。</small>}
    </div>
  )
}

function Stepper({
  item,
  n,
  editable,
  onSet,
}: {
  item: HoldItem
  n: number
  editable: boolean
  onSet: (v: number) => void
}) {
  return (
    <>
      <button type="button" className="gtb-sq" aria-label={`${item.name} 減 1`} disabled={!editable || n <= 0} onClick={() => onSet(n - 1)}>
        －
      </button>
      <span className="gth-n">{n}</span>
      <button type="button" className="gtb-sq" aria-label={`${item.name} 加 1`} disabled={!editable || n >= item.max} onClick={() => onSet(n + 1)}>
        ＋
      </button>
    </>
  )
}

function ItemRow({
  item,
  n,
  editable,
  open,
  onToggle,
  onSet,
}: {
  item: HoldItem
  n: number
  editable: boolean
  open: boolean
  onToggle: () => void
  onSet: (v: number) => void
}) {
  return (
    <li className={n > 0 ? 'has' : ''}>
      <div className="gth-row">
        <button type="button" className="gth-name" aria-expanded={open} onClick={onToggle}>
          <b>{item.name}</b>
          <small>{item.meta}</small>
          {item.brief && <small className="gth-brief">{item.brief}</small>}
        </button>
        <Stepper item={item} n={n} editable={editable} onSet={onSet} />
      </div>
      {open && <Detail item={item} />}
    </li>
  )
}

const PICK_LIMIT = 60

// 玩家展開後的「我的卡片」：先列已持有的，按「＋ 選卡」才開完整清單（搜尋、種類、第二個篩選）
export function HoldingsEditor({
  spec,
  table,
  playerId,
  title,
  editable,
  onCount,
}: {
  spec: HoldSpec
  table: GameTableData
  playerId: string
  title: string
  editable: boolean
  onCount: (playerId: string, itemId: string, count: number) => void
}) {
  const [picking, setPicking] = useState(false)
  const [q, setQ] = useState('')
  const [catF, setCatF] = useState<string>('all')
  const [tagF, setTagF] = useState<string>('all')
  const [openId, setOpenId] = useState<string | null>(null)

  const held = table.holdings[playerId]
  const groups = useMemo(() => activeGroups(spec, table.holdSets), [spec, table.holdSets])

  const mine = useMemo(
    () =>
      Object.entries(held ?? {})
        .map(([id, n]) => ({ item: spec.byId.get(id), n }))
        .filter((x): x is { item: HoldItem; n: number } => !!x.item && x.n > 0)
        .sort(
          (a, b) =>
            spec.cats.findIndex((c) => c.key === a.item.cat) - spec.cats.findIndex((c) => c.key === b.item.cat) ||
            a.item.id.localeCompare(b.item.id),
        ),
    [held, spec],
  )

  // 選卡清單：只有這桌勾選的組別；先套種類，再看第二個篩選有哪些選項
  const inCat = useMemo(
    () => spec.items.filter((i) => groups.includes(i.group) && (catF === 'all' || i.cat === catF)),
    [spec, groups, catF],
  )
  const tagsPresent = spec.tags.filter((t) => inCat.some((i) => i.tag === t.key))
  const needle = q.trim().toLowerCase()
  const matches = useMemo(
    () => inCat.filter((i) => (tagF === 'all' || i.tag === tagF) && (!needle || i.search.includes(needle))),
    [inCat, tagF, needle],
  )

  function setCount(item: HoldItem, v: number) {
    onCount(playerId, item.id, Math.max(0, Math.min(item.max, Math.round(v))))
  }
  const countOf = (id: string) => held?.[id] ?? 0

  return (
    <div className="gth">
      <p className="gtb-sub">
        {title}
        {mine.length > 0 ? `（${heldTotal(held)}）` : ''}
      </p>
      {mine.length === 0 && <p className="gtb-muted">還沒有記錄任何卡。</p>}
      {mine.length > 0 && (
        <ul className="gth-list">
          {mine.map(({ item, n }) => (
            <ItemRow
              key={item.id}
              item={item}
              n={n}
              editable={editable}
              open={openId === item.id}
              onToggle={() => setOpenId(openId === item.id ? null : item.id)}
              onSet={(v) => setCount(item, v)}
            />
          ))}
        </ul>
      )}

      {editable && (
        <div className="gtb-chips">
          <button type="button" className={picking ? 'on' : ''} onClick={() => setPicking((v) => !v)}>
            {picking ? '收起選卡' : '＋ 選卡'}
          </button>
        </div>
      )}

      {editable && picking && (
        <>
          <input
            className="gtb-in gth-search"
            type="search"
            value={q}
            placeholder="搜尋卡名或效果"
            aria-label="搜尋卡片"
            onChange={(e) => setQ(e.target.value)}
          />
          <div className="gtb-chips">
            <button
              type="button"
              className={catF === 'all' ? 'on' : ''}
              onClick={() => {
                setCatF('all')
                setTagF('all')
              }}
            >
              全部種類
            </button>
            {spec.cats.map((c) => (
              <button
                key={c.key}
                type="button"
                className={catF === c.key ? 'on' : ''}
                onClick={() => {
                  setCatF(c.key)
                  setTagF('all')
                }}
              >
                {c.label}
              </button>
            ))}
          </div>
          {tagsPresent.length > 1 && (
            <div className="gtb-chips">
              <button type="button" className={tagF === 'all' ? 'on' : ''} onClick={() => setTagF('all')}>
                全部
              </button>
              {tagsPresent.map((t) => (
                <button key={t.key} type="button" className={tagF === t.key ? 'on' : ''} onClick={() => setTagF(t.key)}>
                  {t.label}
                </button>
              ))}
            </div>
          )}
          <ul className="gth-list">
            {matches.length === 0 && <li className="gtb-muted">這個篩選沒有卡。</li>}
            {matches.slice(0, PICK_LIMIT).map((item) => (
              <ItemRow
                key={item.id}
                item={item}
                n={countOf(item.id)}
                editable={editable}
                open={openId === item.id}
                onToggle={() => setOpenId(openId === item.id ? null : item.id)}
                onSet={(v) => setCount(item, v)}
              />
            ))}
          </ul>
          {matches.length > PICK_LIMIT && (
            <p className="gtb-muted">還有 {matches.length - PICK_LIMIT} 張沒列出，請用搜尋或篩選縮小範圍。</p>
          )}
        </>
      )}
    </div>
  )
}

// 玩家清單下方：這局用的組別（管理者可改）、全桌統計
export function HoldingsTools({
  spec,
  table,
  isAdmin,
  nameOf,
  onSets,
}: {
  spec: HoldSpec
  table: GameTableData
  isAdmin: boolean
  nameOf: (p: GameTableData['players'][number]) => string
  onSets: (sets: string[]) => void
}) {
  const [panel, setPanel] = useState<'sets' | 'stats' | null>(null)
  const [openId, setOpenId] = useState<string | null>(null)
  const groups = activeGroups(spec, table.holdSets)
  const holdings = table.holdings
  const countOf = (pid: string, id: string) => holdings[pid]?.[id] ?? 0

  function toggleGroup(key: string) {
    if (key === spec.requiredGroup || !isAdmin) return
    onSets(groups.includes(key) ? groups.filter((x) => x !== key) : [...groups, key])
  }

  const heldItems = spec.items.filter((i) => table.players.some((p) => countOf(p.id, i.id) > 0))

  return (
    <div className="gth gth-tools">
      <div className="gtb-chips">
        {spec.groups.length > 1 && (
          <button type="button" className={panel === 'sets' ? 'on' : ''} onClick={() => setPanel(panel === 'sets' ? null : 'sets')}>
            這局用的組別
          </button>
        )}
        <button type="button" className={panel === 'stats' ? 'on' : ''} onClick={() => setPanel(panel === 'stats' ? null : 'stats')}>
          全桌持有統計
        </button>
      </div>

      {panel === 'sets' && (
        <div className="gtb-card">
          <SectionHelp
            tag="h4"
            className="gtb-sub"
            noteClass="gtb-muted"
            title="這局用的牌組"
            help={isAdmin ? '勾選這局有用到的盒別或擴充（第一個是基本盒，不能取消）。' : '這局用到的盒別或擴充，只有管理者能改。'}
          />
          <div className="gtb-chips">
            {spec.groups.map((g) => (
              <button
                key={g.key}
                type="button"
                className={groups.includes(g.key) ? 'on' : ''}
                disabled={g.key === spec.requiredGroup || !isAdmin}
                onClick={() => toggleGroup(g.key)}
              >
                {groups.includes(g.key) ? '✓ ' : ''}
                {g.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {panel === 'stats' && (
        <>
          <SectionHelp tag="h4" className="gtb-sub" noteClass="gtb-muted" title="每位玩家持有" help="點卡名看效果。" />
          {table.players.map((p) => {
            const mine = Object.entries(holdings[p.id] ?? {})
              .map(([id, n]) => ({ item: spec.byId.get(id), n }))
              .filter((x): x is { item: HoldItem; n: number } => !!x.item && x.n > 0)
            return (
              <div key={p.id} className="gtb-card">
                <b>{nameOf(p)}</b>
                {mine.length === 0 ? (
                  <p className="gtb-muted">還沒有記錄任何卡。</p>
                ) : (
                  <>
                    <p className="gth-sum">{holdSummary(spec, holdings[p.id])}</p>
                    <div className="gtb-chips">
                      {mine.map(({ item, n }) => (
                        <button key={item.id} type="button" className={openId === item.id ? 'on' : ''} onClick={() => setOpenId(openId === item.id ? null : item.id)}>
                          {item.name}
                          {n > 1 ? `×${n}` : ''}
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )
          })}
          {openId && spec.byId.get(openId) && (
            <div className="gtb-card">
              <b>{spec.byId.get(openId)!.name}</b>
              <Detail item={spec.byId.get(openId)!} />
            </div>
          )}

          {heldItems.length > 0 && (
            <>
              <p className="gtb-sub">每張卡由誰持有</p>
              <ul className="gth-list">
                {heldItems.map((item) => (
                  <li key={item.id} className="has">
                    <div className="gth-row">
                      <div className="gth-name">
                        <b>{item.name}</b>
                        <small>
                          {table.players
                            .filter((p) => countOf(p.id, item.id) > 0)
                            .map((p) => `${nameOf(p)}${countOf(p.id, item.id) > 1 ? `×${countOf(p.id, item.id)}` : ''}`)
                            .join('、')}
                        </small>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
    </div>
  )
}
