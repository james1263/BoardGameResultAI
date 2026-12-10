// 持有卡牌登記表（規則 162、167）：哪一款遊戲有「每位玩家各自持有的卡／板塊」，以及怎麼把它的卡表轉成共通格式。
// 放在 src\data\component\holdables.ts。聚會房間「玩家」分頁（GameTable.tsx）與 TableHoldings.tsx 都讀這一份；
// TableHoldings.tsx 不再 import 任何一款的卡表。
//
// 新增一款（每人持有型，例如克米特、Keyflower、Carnegie）：
//   ①寫一個 xxxSpec() 轉接，回傳 HoldSpec（項目 id 一旦存進資料庫就不要改）；
//   ②在下面 BUILDERS 加一行（key 要和資料庫 board_games.bggName 完全一致，和 officialTools.ts、tableRoles.ts 同一個字串）。
// 「本場清單型」（878 Vikings、Inis、War Chest：整桌共用一份，不是每人一份）這版沒做，之後另開型別，不要硬塞進 HoldSpec。
//
// 資料庫不用動：table.holdings＝{玩家格 id:{項目 id:張數}}，table.holdSets＝這桌勾選的組別 key（字串陣列）。
// 旭日已記過的資料 id 沒變，照常讀得到。

import {
  KAMI_CARDS,
  KIND_LABEL,
  SEASON_CARDS,
  SEASON_CARD_SETS,
  SEASON_LABEL,
  type SeasonCardKind,
} from './risingSunCards'
import {
  LORENZO_EXCOMMUNICATIONS,
  LORENZO_LEADERS,
  LORENZO_LEADER_KIND_LABEL,
  LORENZO_LEADER_SET_LABEL,
} from './lorenzoCards'
import {
  LORENZO_DEV_COLOR_LABEL,
  LORENZO_DEV_EFFECTS,
  LORENZO_DEV_PACK_LABEL,
  lorenzoDevColor,
  lorenzoDevPack,
} from './lorenzoDevCards'

export type HoldItem = {
  id: string
  name: string
  group: string // 對應 HoldSpec.groups 的 key（盒別／擴充）
  cat: string // 對應 HoldSpec.cats 的 key（卡的種類）
  tag?: string // 對應 HoldSpec.tags 的 key（第二個篩選：旭日＝季節、羅倫佐＝發展卡顏色或逐出教會時期）
  max: number // 同一位玩家最多持有幾張
  meta: string // 名字下方的小字（類型・季節・費用…）
  brief?: string // 一行效果簡介，清單裡顯示（太長自動省略）
  req?: string // 打出需求（選填；羅倫佐領袖卡有，之後可做「還差什麼」提示）
  lines: string[] // 點開看的詳細說明，一行一段
  draft: boolean // true＝中文是自譯摘要【待核對】
  search: string // 搜尋用的小寫字串
}

export type HoldSpec = {
  bggName: string
  groups: { key: string; label: string }[]
  requiredGroup: string // 一定包含、不能取消的組別（核心盒／基本盒）
  cats: { key: string; label: string }[]
  tags: { key: string; label: string }[]
  items: HoldItem[]
  byId: Map<string, HoldItem>
}

function mk(
  partial: Omit<HoldItem, 'search'>,
): HoldItem {
  const search = [partial.name, partial.meta, partial.req ?? '', ...partial.lines].join(' ').toLowerCase()
  return { ...partial, search }
}

function finish(spec: Omit<HoldSpec, 'byId'>): HoldSpec {
  return { ...spec, byId: new Map(spec.items.map((i) => [i.id, i])) }
}

// ───────────── 旭日戰魂 ─────────────
function risingSunSpec(): HoldSpec {
  const catOrder: (SeasonCardKind | 'kami')[] = ['virtue', 'enhancement', 'warUpgrade', 'winterUpgrade', 'monster', 'kami']
  const catLabel: Record<string, string> = { ...KIND_LABEL, kami: '神靈' }
  const items: HoldItem[] = [
    ...SEASON_CARDS.map((c) =>
      mk({
        id: c.id,
        name: c.nameZh || c.nameEn,
        group: c.set,
        cat: c.kind,
        tag: c.season,
        max: Math.max(1, c.copies),
        meta: [
          KIND_LABEL[c.kind],
          SEASON_LABEL[c.season],
          `費用 ${c.cost}`,
          c.set !== 'core' ? SEASON_CARD_SETS[c.set] : '',
        ]
          .filter(Boolean)
          .join('・'),
        brief: c.effectZh,
        lines: [c.timing ? `時機：${c.timing}` : '', c.effectZh].filter(Boolean),
        draft: true,
      }),
    ),
    ...KAMI_CARDS.map((k) =>
      mk({
        id: k.id,
        name: k.nameZh || k.nameEn,
        group: 'mountain',
        cat: 'kami',
        max: 1,
        meta: '神靈',
        brief: k.shrineZh,
        lines: [k.title, `神殿：${k.shrineZh}`, `神靈：${k.kamiZh}`],
        draft: false,
      }),
    ),
  ]
  return finish({
    bggName: 'Rising Sun',
    groups: Object.entries(SEASON_CARD_SETS).map(([key, label]) => ({ key, label })),
    requiredGroup: 'core',
    cats: catOrder.map((key) => ({ key, label: catLabel[key] })),
    tags: (['s', 'm', 'a'] as const).map((key) => ({ key, label: SEASON_LABEL[key] })),
    items,
  })
}

// ───────────── 卓越的羅倫佐 ─────────────
const LOR_COLOR_SHORT: Record<string, string> = { green: '綠', yellow: '黃', blue: '藍', purple: '紫' }

function lorenzoSpec(): HoldSpec {
  const items: HoldItem[] = []

  // 領袖卡 46 張（含兩張來源不明）
  for (const l of LORENZO_LEADERS) {
    const unknown = l.set === 'unknown'
    const kind = LORENZO_LEADER_KIND_LABEL[l.kind] + (l.actionMin ? `（最低 ${l.actionMin}）` : '')
    items.push(
      mk({
        id: l.id,
        name: l.nameEn,
        group: unknown ? 'base' : l.set,
        cat: 'leader',
        max: 1,
        meta: [kind, unknown ? '來源不明' : l.set === 'base' ? '' : LORENZO_LEADER_SET_LABEL[l.set]].filter(Boolean).join('・'),
        brief: l.effectZh,
        req: l.req,
        lines: [`打出需求：${l.req}`, `類型：${kind}`, l.effectZh, l.note ?? ''].filter(Boolean),
        draft: true,
      }),
    )
  }

  // 發展卡 168 張：卡名只有編號，顏色與盒別來自 lorenzoDevCards.ts
  for (let n = 1; n <= 168; n++) {
    const color = lorenzoDevColor(n)
    const pack = lorenzoDevPack(n)
    const eff = LORENZO_DEV_EFFECTS[n] ?? ''
    const id = `dev-${String(n).padStart(3, '0')}`
    items.push(
      mk({
        id,
        name: `#${String(n).padStart(3, '0')}${color ? ` ${LOR_COLOR_SHORT[color]}` : ''}`,
        group: pack ?? 'base',
        cat: 'dev',
        tag: color ?? undefined,
        max: 1,
        meta: [color ? LORENZO_DEV_COLOR_LABEL[color] : '', pack ? LORENZO_DEV_PACK_LABEL[pack] : ''].filter(Boolean).join('・'),
        brief: eff,
        lines: [eff || '（這張還沒有效果文字，請看實體卡）'],
        draft: true,
      }),
    )
  }

  // 逐出教會板塊：每位玩家最多 1 張，名字標明第幾時期
  for (const e of LORENZO_EXCOMMUNICATIONS) {
    const short = e.effectZh.split(/[（；。，]/)[0].slice(0, 18)
    const unverified = e.set === 'unverified'
    items.push(
      mk({
        id: e.id,
        name: `第 ${e.period} 時期・${short}`,
        group: e.set === 'houses' ? 'houses' : 'base',
        cat: 'excomm',
        tag: `p${e.period}`,
        max: 1,
        meta: [`第 ${e.period} 時期`, e.set === 'houses' ? LORENZO_LEADER_SET_LABEL.houses : '', unverified ? '只在英文速查表' : '']
          .filter(Boolean)
          .join('・'),
        brief: e.effectZh,
        lines: [e.effectZh, unverified ? '荷蘭文手冊沒有這張，來源只有英文速查表。' : ''].filter(Boolean),
        draft: true,
      }),
    )
  }

  return finish({
    bggName: 'Lorenzo il Magnifico: Big Box',
    groups: [
      { key: 'base', label: LORENZO_LEADER_SET_LABEL.base },
      { key: 'houses', label: LORENZO_LEADER_SET_LABEL.houses },
      { key: 'pazzi', label: LORENZO_LEADER_SET_LABEL.pazzi },
    ],
    requiredGroup: 'base',
    cats: [
      { key: 'leader', label: '領袖' },
      { key: 'dev', label: '發展卡' },
      { key: 'excomm', label: '逐出教會' },
    ],
    tags: [
      { key: 'green', label: LORENZO_DEV_COLOR_LABEL.green },
      { key: 'yellow', label: LORENZO_DEV_COLOR_LABEL.yellow },
      { key: 'blue', label: LORENZO_DEV_COLOR_LABEL.blue },
      { key: 'purple', label: LORENZO_DEV_COLOR_LABEL.purple },
      { key: 'p1', label: '第 1 時期' },
      { key: 'p2', label: '第 2 時期' },
      { key: 'p3', label: '第 3 時期' },
    ],
    items,
  })
}

// ───────────── 登記表 ─────────────
const BUILDERS: Record<string, () => HoldSpec> = {
  'Rising Sun': risingSunSpec,
  'Lorenzo il Magnifico: Big Box': lorenzoSpec,
}

const CACHE = new Map<string, HoldSpec>()

// 這款有沒有登記持有卡牌（管理中心「工具」分頁用；不會建立卡表，只看登記表的 key）
export function hasHoldables(bggName: string): boolean {
  return !!BUILDERS[bggName]
}

// 沒登記的遊戲回傳 null（房間就不顯示持有）
export function holdSpecOf(bggName: string | null | undefined): HoldSpec | null {
  if (!bggName || !BUILDERS[bggName]) return null
  let s = CACHE.get(bggName)
  if (!s) {
    s = BUILDERS[bggName]()
    CACHE.set(bggName, s)
  }
  return s
}

// 這桌實際用到的組別：資料庫存的 holdSets（只留認得的 key）＋一定要有的組別；沒存過就只有一定要有的那組
export function activeGroups(spec: HoldSpec, saved: string[]): string[] {
  const known = new Set(spec.groups.map((g) => g.key))
  const out = saved.filter((k) => known.has(k))
  return out.includes(spec.requiredGroup) ? out : [spec.requiredGroup, ...out]
}
