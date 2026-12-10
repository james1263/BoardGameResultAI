// 快速複習底下的「圖鑑」區塊（已登記：羅倫佐、瘋狂詭宅、旭日）（只有 VIP／管理者看得到，圖片放私有 bucket term-images）。
// 點縮圖會放大並顯示效果說明（文字都是自譯摘要，待核對）。
// 領袖卡與家族板塊的名稱與效果取自 lorenzoCards.ts，圖片路徑取自 lorenzoTerms.ts（領袖卡沒有圖的也列出，只是沒有圖片）。
// 發展卡效果取自 lorenzoDevCards.ts（dev-001～dev-168 = #001～#168，編號是否與卡面一致〔未驗證〕）；顏色與盒別也取自該檔（依手冊邊框顏色，使用者已確認）。
import {
  LORENZO_LEADERS,
  LORENZO_FAMILIES,
  LORENZO_LEADER_KIND_LABEL,
  LORENZO_LEADER_SET_LABEL,
  LORENZO_EXCOMMUNICATIONS,
  type LorenzoLeader,
  type LorenzoFamily,
} from '../component/lorenzoCards'
import { LORENZO_TERM_IMAGES } from '../component/lorenzoTerms'
import {
  LORENZO_DEV_EFFECTS,
  LORENZO_DEV_COLOR_LABEL,
  LORENZO_DEV_PACK_LABEL,
  lorenzoDevColor,
  lorenzoDevPack,
  lorenzoDevSource,
} from '../component/lorenzoDevCards'
import { MONSTERS, MONSTER_ABILITY, MONSTER_SET_LABEL, type MonsterSet } from '../component/mansionsOfMadnessMonsters'
import { MANSIONS_TERM_IMAGES } from '../component/mansionsOfMadnessTerms'
import { RISING_SUN_CLANS, clanText } from '../component/risingSunClans'
import {
  KAMI_ASPECT,
  KAMI_CARDS,
  KAMI_RULE_ZH,
  KIND_LABEL,
  SEASON_CARD_ASPECT,
  SEASON_CARD_SETS,
  SEASON_CARDS,
  SEASON_LABEL,
  kamiImage,
  seasonCardImage,
  type SeasonKey,
} from '../component/risingSunCards'

export type GalleryItem = {
  id: string
  label: string
  // 私有 bucket 裡的路徑；沒有圖的給空字串（只顯示名字與效果）
  path: string
  // 點開後顯示的效果說明（可換行）
  text?: string
  // 出處
  src?: string
}
export type Gallery = {
  key: string
  title: string
  // 圖片寬 / 高（先留好位置，圖載入時畫面不會跳動）
  aspect: number
  // 放在說明最下面的小字
  note: string
  items: GalleryItem[]
}

const LORENZO_BGG = 'Lorenzo il Magnifico: Big Box'
const MANSIONS_BGG = 'Mansions of Madness: Second Edition'
const RISING_SUN_BGG = 'Rising Sun'

function leaderText(l: LorenzoLeader): string {
  const kind = LORENZO_LEADER_KIND_LABEL[l.kind]
  const min = l.actionMin !== undefined ? `（最低點數 ${l.actionMin}）` : ''
  const lines = [`需求：${l.req}`, `${kind}${min}：${l.effectZh}`]
  // 「見檔頭」只在資料檔裡看得懂，圖鑑裡改成直接寫
  if (l.set === 'unknown') lines.push('補充：只出現在 46 張領袖總表，盒別與是否附在盒內不明【待核對】')
  else if (l.note) lines.push(`補充：${l.note}`)
  return lines.join('\n')
}

function leaderItems(): GalleryItem[] {
  const out: GalleryItem[] = []
  for (const l of LORENZO_LEADERS) {
    const img = LORENZO_TERM_IMAGES[l.id]
    // 沒有圖的（Beato Angelico、Vitellozzo Vitelli）也列出來，只有名字與效果，點開沒有圖
    out.push({
      id: l.id,
      label: l.nameEn,
      path: img ? img.file : '',
      text: leaderText(l),
      src: LORENZO_LEADER_SET_LABEL[l.set],
    })
  }
  return out
}

function familyItems(): GalleryItem[] {
  const out: GalleryItem[] = []
  for (const f of LORENZO_FAMILIES as LorenzoFamily[]) {
    const img = LORENZO_TERM_IMAGES[f.id]
    if (!img) continue
    out.push({
      id: f.id,
      label: f.nameEn,
      path: img.file,
      text: f.effectZh,
      src: f.set === 'pazzi' ? '擴充 The Pazzi Conspiracy' : '擴充 Houses of Renaissance',
    })
  }
  return out
}

// 逐出教會板塊：卡片只有編號，這裡補一個短名字給縮圖用（Ⅰ Ⅱ Ⅲ＝時期）
const EXCOMM_NAME: Record<string, string> = {
  'ex1-military': '少軍事',
  'ex1-coin': '少元',
  'ex1-servant': '少僕人',
  'ex1-wood-stone': '少木石',
  'ex1-harvest': '收穫 −3',
  'ex1-production': '生產 −3',
  'ex1-colored': '成員 −1',
  'ex1-token': '少特殊標記',
  'ex1-leader-cost': '領袖加費',
  'ex2-territory': '領地 −4',
  'ex2-building': '建築 −4',
  'ex2-character': '角色 −4',
  'ex2-venture': '投資 −4',
  'ex2-market': '禁放市場',
  'ex2-servants': '僕人貶值',
  'ex2-skip-turn': '跳過首回合',
  'ex2-no-special-tower': '禁特殊塔',
  'ex2-remove-leader': '移除領袖',
  'ex3-no-character': '角色不計分',
  'ex3-no-venture': '投資不計分',
  'ex3-no-territory': '領地不計分',
  'ex3-vp-fifth': '每5分扣1',
  'ex3-military': '軍事扣分',
  'ex3-building-cost': '建築費扣分',
  'ex3-resources': '資源扣分',
  'ex3-over-four': '超過4張扣分',
  'ex3-leader': '領袖扣分',
}
const ROMAN = ['', 'Ⅰ', 'Ⅱ', 'Ⅲ']

function excommItems(): GalleryItem[] {
  const out: GalleryItem[] = []
  for (const e of LORENZO_EXCOMMUNICATIONS) {
    const img = LORENZO_TERM_IMAGES[e.id]
    const box = e.set === 'base' ? '基本盒' : e.set === 'houses' ? '擴充 Houses of Renaissance' : '來源不明'
    out.push({
      id: e.id,
      label: `${ROMAN[e.period]} ${EXCOMM_NAME[e.id] ?? e.id}`,
      path: img ? img.file : '',
      text: `第 ${e.period} 時期（${box}）\n${e.effectZh}`,
      src: e.set === 'unverified' ? e.src : box,
    })
  }
  return out
}

const COLOR_SHORT = { green: '綠', yellow: '黃', blue: '藍', purple: '紫' } as const

const DEV_ITEMS: GalleryItem[] = Array.from({ length: 168 }, (_, i) => {
  const n = i + 1
  const id = String(n).padStart(3, '0')
  const color = lorenzoDevColor(n)
  const pack = lorenzoDevPack(n)
  return {
    id: `dev-${id}`,
    label: color ? `#${id} ${COLOR_SHORT[color]}` : `#${id}`,
    path: `lorenzo/dev-${id}.webp`,
    text: color ? `${LORENZO_DEV_COLOR_LABEL[color]}・${LORENZO_DEV_PACK_LABEL[pack!]}\n${LORENZO_DEV_EFFECTS[n]}` : LORENZO_DEV_EFFECTS[n],
    src: lorenzoDevSource(n),
  }
})

const LORENZO_GALLERIES: Gallery[] = [
  {
    key: 'dev',
    title: '發展卡圖鑑',
    aspect: 289 / 317,
    note: '效果文字是自譯摘要，【待核對】；以卡面圖示為準。「點數」＝家族成員點數。',
    items: DEV_ITEMS,
  },
  {
    key: 'leader',
    title: '領袖卡圖鑑',
    aspect: 300 / 425,
    note: '效果文字是自譯摘要，【待核對】；圖片是荷蘭文版卡面。',
    items: leaderItems(),
  },
  {
    key: 'family',
    title: '家族板塊圖鑑',
    aspect: 283 / 311,
    note: '效果文字是自譯摘要，【待核對】；圖片是荷蘭文版板塊。',
    items: familyItems(),
  },
  {
    key: 'excomm',
    title: '逐出教會板塊圖鑑',
    aspect: 153 / 253,
    note: '效果文字是自譯摘要，【待核對】。「少拿」類：好幾張卡給同一種資源時，每張卡算一個來源，所以每張都會少 1。標「來源不明」的 3 塊（領袖加費、移除領袖、領袖扣分）只出現在英文速查表，荷蘭文手冊沒有，所以沒有圖；是否為促銷版或較新版加入不明【待核對】。',
    items: excommItems(),
  },
]

// 擴充的中文名（2026-11-29 使用者提供）；沒有的盒別沿用英文標籤
const MANSIONS_SET_ZH: Partial<Record<MonsterSet, string>> = {
  btt: '超越界線 Beyond the Threshold',
  soa: '詭鎮街道 Streets of Arkham',
  sot: '暮光聖堂 Sanctum of Twilight',
  hj: '驚魂之旅 Horrific Journeys',
  pots: '長蛇之路 Path of the Serpent',
}

// ---- 瘋狂詭宅：怪物圖鑑（名字以中文為主，沒有中文的先用英文；之後在 mansionsOfMadnessMonsters.ts 補 nameZh 就會自動換成中文）----
function monsterItems(): GalleryItem[] {
  const list = MONSTERS.filter((m) => MANSIONS_TERM_IMAGES[m.id])
  // 有中文名的排前面，其餘照英文字母
  list.sort((a, b) => {
    const az = a.nameZh ? 0 : 1
    const bz = b.nameZh ? 0 : 1
    if (az !== bz) return az - bz
    return a.nameEn.localeCompare(b.nameEn)
  })
  return list.map((m) => {
    const abilities = m.abilities.length
      ? m.abilities
          .map((k) => `${MONSTER_ABILITY[k].nameZh}（${MONSTER_ABILITY[k].nameEn}）：${MONSTER_ABILITY[k].effectZh}`)
          .join('\n')
      : '無'
    const lines = [
      `英文名：${m.nameEn}`,
      `警覺度 ${m.alert}｜恐怖等級 ${m.horror}｜力量值 ${m.might}`,
      `移動能力：${abilities}`,
    ]
    if (m.health !== undefined) lines.push(`生命值：${m.health}（APP 怪物選單）`)
    return {
      id: m.id,
      label: m.nameZh ?? m.nameEn,
      path: MANSIONS_TERM_IMAGES[m.id].file,
      text: lines.join('\n'),
      src: `${MANSIONS_SET_ZH[m.set] ?? MONSTER_SET_LABEL[m.set]}（依卡面圖示判讀，未驗證）`,
    }
  })
}

const MANSIONS_GALLERIES: Gallery[] = [
  {
    key: 'monster',
    title: '怪物圖鑑',
    aspect: 300 / 464,
    note: '中文名目前只有「深潛者」「追獵恐魔」，其餘暫用英文；之後補上中文名就會自動換掉。數值（警覺度、恐怖等級、力量值）依怪物卡逐張對照；盒別依卡面左下角圖示肉眼判讀，未驗證；能力的中文名稱【待核對】。圖片是英文卡面。',
    items: monsterItems(),
  },
]

// ---- 旭日：氏族圖鑑（有圖，徽章裁切）、神靈圖鑑與福神圖鑑（只有文字，沒有圖片）----
// 氏族資料取自 risingSunClans.ts；神靈取自 risingSunCards.ts 的 KAMI_CARDS；福神取自同檔 SEASON_CARDS（set: 'lucky'）。
function riseClanItems(): GalleryItem[] {
  return RISING_SUN_CLANS.map((c) => ({
    id: `clan-${c.key}`,
    label: `${c.nameZh} ${c.nameEn}`,
    path: c.path,
    text: clanText(c),
    src: c.expansion ? '旭日官方 Clan Selection 圖（王朝入侵擴充氏族）' : '旭日官方 Clan Selection 圖',
  }))
}

function riseKamiItems(): GalleryItem[] {
  return KAMI_CARDS.map((k) => ({
    id: k.id,
    label: `${k.nameZh} ${k.nameEn}`,
    path: kamiImage(k.id),
    text: [k.title, `神殿效果：${k.shrineZh}`, `神靈效果：${k.kamiZh}`, k.note ? `補充：${k.note}` : ''].filter(Boolean).join('\n'),
    src: '擴充 神靈降世（Kami Unbound）',
  }))
}

function riseLuckyItems(): GalleryItem[] {
  return SEASON_CARDS.filter((c) => c.set === 'lucky').map((c) => ({
    id: c.id,
    label: c.nameZh ? `${c.nameZh} ${c.nameEn}` : c.nameEn,
    path: '',
    text: [`${SEASON_LABEL[c.season]}季｜費用 ${c.cost} 錢幣`, c.effectZh, c.note ? `補充：${c.note}` : ''].filter(Boolean).join('\n'),
    src: '七福神（王朝入侵；只有日／月氏族能買，視同怪物）',
  }))
}

// 季節卡：同名卡（不同組別）合併成一格，組別列在說明裡；福神另有自己的圖鑑
function riseSeasonItems(season: SeasonKey): GalleryItem[] {
  const list = SEASON_CARDS.filter((c) => c.season === season && c.set !== 'lucky')
  const names = [...new Set(list.map((c) => c.nameEn))]
  return names.map((name) => {
    const same = list.filter((c) => c.nameEn === name)
    const c = same[0]
    return {
      id: c.id,
      label: c.nameZh ? `${c.nameZh} ${c.nameEn}` : c.nameEn,
      path: seasonCardImage(name) ?? '',
      text: [
        `${KIND_LABEL[c.kind]}｜費用 ${c.cost} 錢幣`,
        c.timing ? `時機：${c.timing}` : '',
        c.effectZh,
        `組別：${same.map((x) => SEASON_CARD_SETS[x.set]).join('、')}`,
        c.note ? `補充：${c.note}` : '',
      ]
        .filter(Boolean)
        .join('\n'),
    }
  })
}

const SEASON_GALLERIES: Gallery[] = (['s', 'm', 'a'] as const).map((s) => ({
  key: `season-${s}`,
  title: `${SEASON_LABEL[s]}季卡圖鑑`,
  aspect: SEASON_CARD_ASPECT,
  note: '中文效果是自譯摘要，【待核對】。',
  items: riseSeasonItems(s),
}))

const RISING_SUN_GALLERIES: Gallery[] = [
  {
    key: 'clan',
    title: '氏族圖鑑',
    aspect: 1,
    note: '圖片是官方 Clan Selection 圖的徽章裁切。能力內容是中文自譯，【待核對】；榮譽數字的意義〔未驗證〕。',
    items: riseClanItems(),
  },
  ...SEASON_GALLERIES,
  {
    key: 'kami',
    title: '神靈圖鑑',
    aspect: KAMI_ASPECT,
    note: `${KAMI_RULE_ZH} 效果文字是自譯摘要，【待核對】。`,
    items: riseKamiItems(),
  },
  {
    key: 'lucky',
    title: '七福神圖鑑',
    aspect: 2.2,
    note: '效果文字是自譯摘要，【待核對】；沒有圖片。中文名中的大黑天、毗沙門天、惠比壽是通用譯名，未對照官方中文版。',
    items: riseLuckyItems(),
  },
]

export function getQuickReviewGalleries(bggName: string): Gallery[] {
  if (bggName === LORENZO_BGG) return LORENZO_GALLERIES
  if (bggName === MANSIONS_BGG) return MANSIONS_GALLERIES
  if (bggName === RISING_SUN_BGG) return RISING_SUN_GALLERIES
  return []
}
