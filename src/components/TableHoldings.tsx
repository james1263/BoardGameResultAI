import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { activeGroups, classNote, clsOf, type ClassNote, type HoldClass, type HoldExtra, type HoldItem, type HoldSpec } from '../data/component/holdables'
import { loadCardNotes } from '../data/component/cardNotes'
import { type GameTableData } from '../lib/gameTable'
import { requirementMet } from '../data/component/officialTools'
import { getTermImageUrl } from '../lib/termImage'
import SectionHelp from './SectionHelp'
import '../styles/table-holdings.css'

// 持有卡牌（旭日、羅倫佐共用；哪款有什麼卡由 data/component/holdables.ts 登記，這裡不 import 任何一款的卡表）。
// 規則 205「圖為主」：有圖的卡（私有 bucket term-images，只有 VIP／管理者讀得到）顯示縮圖；沒圖、或看不到圖的人，退回「分類顏色色塊＋卡號或短名」。
// 資料存在資料庫（同桌即時看到）：table.holdings＝{玩家id:{項目id:張數}}、table.holdSets＝這桌用到的組別。
// 畫面併在聚會房間：小卡（HoldChips／holdSummary）、「玩家」分頁展開後的「我的卡片」（HoldingsEditor）、「卡片」分頁下方的 HoldingsTools。
// 誰能改：管理者改全部；玩家只能改自己綁定的那一格（editable 由外面決定）；組別只有管理者能改。

type Held = Record<string, number> | undefined

function heldTotal(h: Held): number {
  return Object.values(h ?? {}).reduce((s, n) => s + n, 0)
}

function classCount(spec: HoldSpec, held: Held, key: string): number {
  return Object.entries(held ?? {}).reduce((s, [id, n]) => s + (spec.byId.get(id)?.cls === key ? n : 0), 0)
}

// 純文字版，例如「領袖 2・綠 2・黃 1」；一張都沒有回空字串
export function holdSummary(spec: HoldSpec, held: Held): string {
  if (!held) return ''
  return spec.classes
    .map((c) => ({ c, n: classCount(spec, held, c.key) }))
    .filter((x) => x.n > 0)
    .map((x) => `${x.c.short} ${x.n}`)
    .join('・')
}

// 上方小卡用：各分類一顆色塊（羅倫佐發展卡四色即使 0 張也顯示）；一張都沒有不顯示
export function HoldChips({ spec, held }: { spec: HoldSpec; held: Held }) {
  if (heldTotal(held) === 0) return null
  const list = spec.classes.map((c) => ({ c, n: classCount(spec, held, c.key) })).filter((x) => x.n > 0 || x.c.showZero)
  return (
    <span className="gth-chips">
      {list.map(({ c, n }) => (
        <span key={c.key} className={`gth-chip${n === 0 ? ' zero' : ''}`} style={{ background: c.color, color: c.fg }}>
          {c.short} {n}
        </span>
      ))}
    </span>
  )
}

// 看不到圖（非 VIP、檔案不存在、網路錯）的路徑記下來，不再重複向 Storage 要簽名網址
const FAILED = new Set<string>()

type ThumbMode = 'strip' | 'tile' | 'big'

function Thumb({ item, cls, mode, count }: { item: HoldItem; cls: HoldClass; mode: ThumbMode; count?: number }) {
  const path = item.img && !FAILED.has(item.img) ? item.img : undefined
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    setUrl(null)
    if (!path) return
    let alive = true
    void getTermImageUrl(path).then((u) => {
      if (!alive) return
      if (u) setUrl(u)
      else FAILED.add(path)
    })
    return () => {
      alive = false
    }
  }, [path])
  const size: CSSProperties = mode === 'tile' ? { width: '100%' } : { height: mode === 'big' ? 132 : 76 }
  return (
    <span className={`gth-thumb ${mode}`} style={{ ...size, aspectRatio: String(cls.aspect), background: cls.color, color: cls.fg }}>
      {url ? (
        <img
          src={url}
          alt={item.name}
          loading="lazy"
          onError={() => {
            if (path) FAILED.add(path)
            setUrl(null)
          }}
        />
      ) : (
        <span className="gth-cap">{item.short}</span>
      )}
      {count !== undefined && count > 0 && <i className="gth-x">{count > 1 ? `×${count}` : '✓'}</i>}
    </span>
  )
}

function Stepper({ item, n, editable, onSet }: { item: HoldItem; n: number; editable: boolean; onSet: (v: number) => void }) {
  return (
    <span className="gth-step">
      <button type="button" className="gtb-sq" aria-label={`${item.name} 減 1`} disabled={!editable || n <= 0} onClick={() => onSet(n - 1)}>
        －
      </button>
      <span className="gth-n">{n}</span>
      <button type="button" className="gtb-sq" aria-label={`${item.name} 加 1`} disabled={!editable || n >= item.max} onClick={() => onSet(n + 1)}>
        ＋
      </button>
    </span>
  )
}

// 這張卡的補充（規則 205⑦）：手動精選（item.extras）在前，後面接 cardNotes.ts 用卡名自動比對的官方 FAQ／BGG 討論。
// 自動的部分在面板打開時才載入（FAQ 檔不放進房間主 bundle），載入前或這款沒登記就只有手動的。
function useExtras(spec: HoldSpec, item: HoldItem): HoldExtra[] {
  const [auto, setAuto] = useState<HoldExtra[]>([])
  useEffect(() => {
    let alive = true
    setAuto([])
    void loadCardNotes(spec.bggName, item.id).then((ns) => {
      if (alive) setAuto(ns)
    })
    return () => {
      alive = false
    }
  }, [spec.bggName, item.id])
  return useMemo(() => [...(item.extras ?? []), ...auto], [item.extras, auto])
}

// 點縮圖展開的詳細面板：大一點的圖、效果全文、補充（官方 FAQ／BGG 討論）、張數加減
function DetailPanel({
  spec,
  item,
  n,
  onSet,
  onClose,
  sticky,
}: {
  spec: HoldSpec
  item: HoldItem
  n: number
  onSet?: (v: number) => void
  onClose: () => void
  sticky?: boolean
}) {
  const cls = clsOf(spec, item)
  const extras = useExtras(spec, item)
  const nFaq = extras.filter((x) => x.src === 'faq').length
  return (
    <div className={`gth-sel${sticky ? ' sticky' : ''}`}>
      <div className="gth-sel-top">
        <Thumb item={item} cls={cls} mode="big" />
        <div className="gth-sel-info">
          <b>{item.name}</b>
          <small>{item.meta}</small>
          {onSet && <Stepper item={item} n={n} editable onSet={onSet} />}
        </div>
        <button type="button" className="gth-close" aria-label="收起" onClick={onClose}>
          ✕
        </button>
      </div>
      <div className="gth-detail">
        {item.lines.map((l, i) => (
          <p key={i}>{l}</p>
        ))}
        {extras.length > 0 && (
          <details className="gth-extra">
            <summary>
              相關條目 {extras.length} 則
              {nFaq > 0 && nFaq < extras.length ? `（官方 ${nFaq}・討論 ${extras.length - nFaq}）` : nFaq > 0 ? '（官方 FAQ）' : '（BGG 討論）'}
            </summary>
            <div className="gth-extra-list">
              {extras.map((x, i) => (
                <p key={i} className="gth-extra-it">
                  <span className={`gth-extra-src ${x.src}`}>{x.src === 'faq' ? '官方 FAQ' : 'BGG 討論'}</span>
                  {x.title && <b>{x.title}</b>}
                  {x.text}
                </p>
              ))}
            </div>
          </details>
        )}
        {item.draft && <small>中文效果是自譯摘要，【待核對】，請以實體卡為準。</small>}
      </div>
    </div>
  )
}

// 每一列縮圖下面的一行註解：能加總的永久效果加總，條件式的收在「條文」裡原文列出
function NoteLine({ note }: { note: ClassNote }) {
  if (!note.sums && note.clauses.length === 0) return null
  return (
    <div className="gth-note">
      {note.sums && (
        <p>
          永久合計：{note.sums}
          {note.imm ? '（立即效果不計入）' : ''}
        </p>
      )}
      {note.clauses.length > 0 && (
        <details>
          <summary>條文 {note.clauses.length} 條（不能直接加總）</summary>
          <ul>
            {note.clauses.map((c, i) => (
              <li key={i}>
                <b>{c.name}</b> {c.text}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  )
}

const PICK_LIMIT = 60

type Sel = { from: 'mine' | 'pick'; id: string } | null

// 玩家展開後的「我的卡片」：已持有的依分類各排一列縮圖（每列下方有總效果註解）；按「＋ 選卡」才開縮圖格狀清單（搜尋、種類、第二個篩選）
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
  const [sel, setSel] = useState<Sel>(null)

  const held = table.holdings[playerId]
  const groups = useMemo(() => activeGroups(spec, table.holdSets, table.expansions), [spec, table.holdSets, table.expansions])

  const mine = useMemo(
    () =>
      Object.entries(held ?? {})
        .map(([id, n]) => ({ item: spec.byId.get(id), n }))
        .filter((x): x is { item: HoldItem; n: number } => !!x.item && x.n > 0)
        .sort((a, b) => a.item.id.localeCompare(b.item.id)),
    [held, spec],
  )

  // 選卡清單：只有這桌勾選的組別；先套種類，再看第二個篩選有哪些選項
  const inCat = useMemo(
    () => spec.items.filter((i) => groups.includes(i.group) && requirementMet(i.needs, table.expansions) && (catF === 'all' || i.cat === catF)),
    [spec, groups, catF, table.expansions],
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
  const toggle = (from: 'mine' | 'pick', id: string) => setSel(sel && sel.from === from && sel.id === id ? null : { from, id })
  const selItem = sel ? spec.byId.get(sel.id) : undefined

  return (
    <div className="gth">
      <p className="gtb-sub">
        {title}
        {mine.length > 0 ? `（${heldTotal(held)}）` : ''}
      </p>
      {mine.length === 0 && <p className="gtb-muted">還沒有記錄任何卡。</p>}

      {spec.classes.map((c) => {
        const entries = mine.filter((x) => x.item.cls === c.key)
        if (entries.length === 0) return null
        const total = entries.reduce((s, x) => s + x.n, 0)
        return (
          <div key={c.key} className="gth-grp">
            <p className="gth-grp-h">
              <span className="gth-dot" style={{ background: c.color }} />
              {c.label}（{total}）
            </p>
            <div className="gth-strip">
              {entries.map(({ item, n }) => (
                <button
                  key={item.id}
                  type="button"
                  className={`gth-pick${sel?.from === 'mine' && sel.id === item.id ? ' on' : ''}`}
                  aria-label={`${item.name}，持有 ${n} 張`}
                  onClick={() => toggle('mine', item.id)}
                >
                  <Thumb item={item} cls={c} mode="strip" count={n} />
                </button>
              ))}
            </div>
            <NoteLine note={classNote(entries)} />
          </div>
        )
      })}

      {sel?.from === 'mine' && selItem && (
        <DetailPanel
          spec={spec}
          item={selItem}
          n={countOf(selItem.id)}
          onSet={editable ? (v) => setCount(selItem, v) : undefined}
          onClose={() => setSel(null)}
        />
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
          {matches.length === 0 && <p className="gtb-muted">這個篩選沒有卡。</p>}
          <div className="gth-grid">
            {matches.slice(0, PICK_LIMIT).map((item) => (
              <button
                key={item.id}
                type="button"
                className={`gth-pick${sel?.from === 'pick' && sel.id === item.id ? ' on' : ''}`}
                aria-label={`${item.name}${countOf(item.id) > 0 ? `，持有 ${countOf(item.id)} 張` : ''}`}
                onClick={() => toggle('pick', item.id)}
              >
                <Thumb item={item} cls={clsOf(spec, item)} mode="tile" count={countOf(item.id)} />
                <small className="gth-tilecap">{item.short}</small>
              </button>
            ))}
          </div>
          {matches.length > PICK_LIMIT && (
            <p className="gtb-muted">還有 {matches.length - PICK_LIMIT} 張沒列出，請用搜尋或篩選縮小範圍。</p>
          )}
          {sel?.from === 'pick' && selItem && (
            <DetailPanel spec={spec} item={selItem} n={countOf(selItem.id)} onSet={(v) => setCount(selItem, v)} onClose={() => setSel(null)} sticky />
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
  const groups = activeGroups(spec, table.holdSets, table.expansions)
  // 規則 210：這桌問過擴充且這款的組別由擴充決定時，不顯示「這局用的組別」手動勾選
  const autoGroups = !!spec.groupNeeds && table.expansions != null
  const holdings = table.holdings
  const countOf = (pid: string, id: string) => holdings[pid]?.[id] ?? 0

  function toggleGroup(key: string) {
    if (key === spec.requiredGroup || !isAdmin) return
    onSets(groups.includes(key) ? groups.filter((x) => x !== key) : [...groups, key])
  }

  const heldItems = spec.items.filter((i) => table.players.some((p) => countOf(p.id, i.id) > 0))
  const openItem = openId ? spec.byId.get(openId) : undefined

  return (
    <div className="gth gth-tools">
      <div className="gtb-chips">
        {spec.groups.length > 1 && !autoGroups && (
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
          <SectionHelp tag="h4" className="gtb-sub" noteClass="gtb-muted" title="每位玩家持有" help="點縮圖看效果。" />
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
                    <HoldChips spec={spec} held={holdings[p.id]} />
                    <div className="gth-strip">
                      {mine.map(({ item, n }) => (
                        <button
                          key={item.id}
                          type="button"
                          className={`gth-pick${openId === item.id ? ' on' : ''}`}
                          aria-label={`${item.name}${n > 1 ? `，${n} 張` : ''}`}
                          onClick={() => setOpenId(openId === item.id ? null : item.id)}
                        >
                          <Thumb item={item} cls={clsOf(spec, item)} mode="strip" count={n} />
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )
          })}
          {openItem && <DetailPanel spec={spec} item={openItem} n={0} onClose={() => setOpenId(null)} />}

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
