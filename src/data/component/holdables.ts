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
  KAMI_ASPECT,
  SEASON_CARD_ASPECT,
  kamiImage,
  seasonCardImage,
  SEASON_CARDS,
  SEASON_CARD_SETS,
  SEASON_SET_NEEDS,
  SEASON_LABEL,
  type SeasonCardKind,
} from './risingSunCards'
import { LORENZO_TERM_IMAGES } from './lorenzoTerms'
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

// 分類（規則 205②）：每張卡一定屬於一個分類。分類決定縮圖底色與比例、小卡的各色張數、「我的卡片」的橫列分組。
// 新登記的卡表一定要填 classes 與每個項目的 cls；沒填的會被歸到「未分類」並在 console 報錯。
export type HoldClass = {
  key: string
  label: string // 完整名稱（列標題）
  short: string // 短名（小卡：「綠 2」）
  color: string // 色塊底色（沒有圖時就是整張縮圖）
  fg: string // 色塊上的字色
  aspect: number // 卡面寬 / 高，縮圖先留好位置
  showZero?: boolean // true＝持有 0 張也在小卡顯示（羅倫佐發展卡四色）
}

// 規則 205⑦：針對這張卡的官方 FAQ／BGG 討論補充。
// 自動的部分不在這裡填：卡片詳情打開時由 cardNotes.ts 用卡名比對 FAQ 與討論（旭日已接）；這個欄位留給「手動精選」，顯示在自動的前面。
// title＝這則的標題（問題或主題名稱），沒寫就只顯示 text。
export type HoldExtra = { src: 'faq' | 'bgg'; text: string; title?: string }

export type HoldItem = {
  id: string
  name: string
  short: string // 縮圖上的字（卡號或短名）
  cls: string // 對應 HoldSpec.classes 的 key（分類，必填）
  img?: string // 私有 bucket term-images 內的路徑；沒有圖就用色塊加 short
  perm?: Record<string, number> // 永久效果裡能直接加總的數字（資源名 → 數量）
  clauses?: string[] // 不能加總的條文（條件式），原文列出
  imm?: boolean // 有「立即」效果（不計入加總）
  extras?: HoldExtra[]
  needs?: string[] // 規則 210：需要這桌勾了哪個擴充或模組（模組要寫 'module:xxx'）才出現在選卡清單；沒寫＝基本版一律要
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
  classes: HoldClass[]
  groups: { key: string; label: string }[]
  requiredGroup: string // 一定包含、不能取消的組別（核心盒／基本盒）
  // 規則 210：組別需要這桌勾了哪個擴充；沒列的組別＝基本版，一律用。有這個欄位且這桌問過擴充（expansions 不是 null）時，組別完全由擴充決定，不用另外勾組別
  groupNeeds?: Record<string, string[]>
  cats: { key: string; label: string }[]
  tags: { key: string; label: string }[]
  items: HoldItem[]
  byId: Map<string, HoldItem>
  byCls: Map<string, HoldClass>
}

function mk(
  partial: Omit<HoldItem, 'search'>,
): HoldItem {
  const search = [partial.name, partial.meta, partial.req ?? '', ...partial.lines].join(' ').toLowerCase()
  return { ...partial, search }
}

const FALLBACK_CLASS: HoldClass = { key: 'unclassified', label: '未分類', short: '？', color: '#8a8f80', fg: '#ffffff', aspect: 0.72 }

function finish(spec: Omit<HoldSpec, 'byId' | 'byCls'>): HoldSpec {
  let classes = spec.classes
  let items = spec.items
  const known = new Set(classes.map((c) => c.key))
  const bad = items.filter((i) => !known.has(i.cls))
  if (bad.length) {
    console.error(`[holdables] ${spec.bggName} 有 ${bad.length} 張卡沒有分類（cls 不在 classes 裡），例：${bad[0].id}`)
    classes = [...classes, FALLBACK_CLASS]
    items = items.map((i) => (known.has(i.cls) ? i : { ...i, cls: FALLBACK_CLASS.key }))
  }
  return { ...spec, classes, items, byId: new Map(items.map((i) => [i.id, i])), byCls: new Map(classes.map((c) => [c.key, c])) }
}

export function clsOf(spec: HoldSpec, item: HoldItem): HoldClass {
  return spec.byCls.get(item.cls) ?? FALLBACK_CLASS
}

// ───────────── 總效果（規則 205⑤，方案 A）─────────────
// 「永久：2 元、1 木」這種純數字的自動加總；條件式（收穫時 +2、從打出起不再…）原文列出，不硬算。
// 「立即」效果是一次性的，不計入加總（note 裡會提醒）。
const RES_ORDER = ['元', '木', '石', '僕人', '軍事點數', '信仰點數', '分', '議會特權']
const RES_RE = new RegExp(`^(\\d+)\\s*(${RES_ORDER.join('|')})$`)

export function parseEffect(eff: string): { perm?: Record<string, number>; clauses: string[]; imm: boolean } {
  const perm: Record<string, number> = {}
  const clauses: string[] = []
  let hasPerm = false
  let imm = false
  for (const raw of eff.split('。')) {
    const seg = raw.trim()
    if (!seg) continue
    if (seg.startsWith('立即：')) {
      imm = true
      continue
    }
    const isPerm = seg.startsWith('永久：')
    const parts = (isPerm ? seg.slice(3) : seg).split('、').map((x) => x.trim())
    const ms = parts.map((x) => RES_RE.exec(x))
    if (isPerm && ms.every((m) => m)) {
      for (const m of ms) perm[m![2]] = (perm[m![2]] ?? 0) + Number(m![1])
      hasPerm = true
    } else {
      clauses.push(seg)
    }
  }
  return { perm: hasPerm ? perm : undefined, clauses, imm }
}

export type ClassNote = {
  sums: string // 例「元 3、木 5」；沒有可加總的回空字串
  clauses: { name: string; text: string }[] // 不能加總、原文列出
  imm: boolean // 這列有卡帶「立即」效果（不計入）
}

// 一個分類橫列裡這幾張卡（含張數）合計的總效果
export function classNote(entries: { item: HoldItem; n: number }[]): ClassNote {
  const sum: Record<string, number> = {}
  const clauses: { name: string; text: string }[] = []
  let imm = false
  for (const { item, n } of entries) {
    if (item.imm) imm = true
    for (const [k, v] of Object.entries(item.perm ?? {})) sum[k] = (sum[k] ?? 0) + v * n
    for (const c of item.clauses ?? []) clauses.push({ name: item.short, text: c })
  }
  const sums = RES_ORDER.filter((k) => sum[k]).map((k) => `${k} ${sum[k]}`).join('、')
  return { sums, clauses, imm }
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
        short: c.nameZh || c.nameEn,
        cls: c.kind,
        img: seasonCardImage(c.nameEn),
        clauses: [c.effectZh],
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
        short: k.nameZh || k.nameEn,
        cls: 'kami',
        img: kamiImage(k.id),
        clauses: [`神殿：${k.shrineZh}`, `神靈：${k.kamiZh}`],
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
    classes: [
      { key: 'virtue', label: catLabel.virtue, short: catLabel.virtue, color: '#2f5f9e', fg: '#ffffff', aspect: SEASON_CARD_ASPECT },
      { key: 'enhancement', label: catLabel.enhancement, short: catLabel.enhancement, color: '#3f7a45', fg: '#ffffff', aspect: SEASON_CARD_ASPECT },
      { key: 'warUpgrade', label: catLabel.warUpgrade, short: catLabel.warUpgrade, color: '#a8402f', fg: '#ffffff', aspect: SEASON_CARD_ASPECT },
      { key: 'winterUpgrade', label: catLabel.winterUpgrade, short: catLabel.winterUpgrade, color: '#9fd0e8', fg: '#12303f', aspect: SEASON_CARD_ASPECT },
      { key: 'monster', label: catLabel.monster, short: catLabel.monster, color: '#7a5230', fg: '#ffffff', aspect: SEASON_CARD_ASPECT },
      { key: 'kami', label: catLabel.kami, short: catLabel.kami, color: '#d1782a', fg: '#ffffff', aspect: KAMI_ASPECT },
    ],
    groups: Object.entries(SEASON_CARD_SETS).map(([key, label]) => ({ key, label })),
    requiredGroup: 'core',
    groupNeeds: SEASON_SET_NEEDS,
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
        short: l.nameEn,
        cls: 'leader',
        img: LORENZO_TERM_IMAGES[l.id]?.file,
        clauses: [l.effectZh],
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
    const num = String(n).padStart(3, '0')
    const pe = parseEffect(eff)
    items.push(
      mk({
        id,
        short: `#${num}`,
        cls: color ? `dev-${color}` : 'dev-green',
        img: `lorenzo/dev-${num}.webp`,
        perm: pe.perm,
        clauses: pe.clauses,
        imm: pe.imm,
        name: `#${num}${color ? ` ${LOR_COLOR_SHORT[color]}` : ''}`,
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
    const exShort = `${e.period === 1 ? 'Ⅰ' : e.period === 2 ? 'Ⅱ' : 'Ⅲ'} ${short}`
    const unverified = e.set === 'unverified'
    items.push(
      mk({
        id: e.id,
        short: exShort,
        cls: 'excomm',
        img: LORENZO_TERM_IMAGES[e.id]?.file,
        clauses: [e.effectZh],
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
    classes: [
      { key: 'leader', label: '領袖', short: '領袖', color: '#a84f3a', fg: '#ffffff', aspect: 300 / 425 },
      { key: 'dev-green', label: LORENZO_DEV_COLOR_LABEL.green, short: '綠', color: '#4f8a43', fg: '#ffffff', aspect: 289 / 317, showZero: true },
      { key: 'dev-yellow', label: LORENZO_DEV_COLOR_LABEL.yellow, short: '黃', color: '#d9b43a', fg: '#3a2e00', aspect: 289 / 317, showZero: true },
      { key: 'dev-blue', label: LORENZO_DEV_COLOR_LABEL.blue, short: '藍', color: '#3f73b3', fg: '#ffffff', aspect: 289 / 317, showZero: true },
      { key: 'dev-purple', label: LORENZO_DEV_COLOR_LABEL.purple, short: '紫', color: '#7e4fa3', fg: '#ffffff', aspect: 289 / 317, showZero: true },
      { key: 'excomm', label: '逐出教會', short: '逐出', color: '#5d4a3f', fg: '#ffffff', aspect: 153 / 253 },
    ],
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
// 規則 210：有 groupNeeds 且這桌問過擴充（expansions 不是 null）時，由擴充決定；其他情況照舊用 holdSets
export function activeGroups(spec: HoldSpec, saved: string[], expansions?: string[] | null): string[] {
  if (expansions != null && spec.groupNeeds) {
    const needs = spec.groupNeeds
    return spec.groups.map((g) => g.key).filter((k) => !needs[k] || needs[k].some((n) => expansions.includes(n)))
  }
  const known = new Set(spec.groups.map((g) => g.key))
  const out = saved.filter((k) => known.has(k))
  return out.includes(spec.requiredGroup) ? out : [spec.requiredGroup, ...out]
}
