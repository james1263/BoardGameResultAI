// 卡片補充的自動比對（規則 205⑦）：用卡名（英文＋有中文的用中文）去找官方 FAQ 與 BGG 討論裡提到這張卡的條目，
// 在卡片詳情的「補充（N）」摺疊區顯示。不用人工逐張標；FAQ 與討論更新後，補充會跟著變。
//
// 載入：打開卡片詳情時才動態 import FAQ 檔（旭日的 BGG 討論檔 130 KB 以上，不放進房間主 bundle），整款只比對一次，之後從快取讀。
// 新增一款：在下面 SOURCES 加一行（key＝bggName，和 holdables.ts 同一個字串）：names＝這款所有卡的 id／英文名／中文名；
//   official＝官方 FAQ（沒有就不寫）；unofficial 一律從 unofficialRegistry.ts 的 getUnofficialFaq(bggName) 讀。
// 比對規則（寫在 matchNotes，改規則只改那裡）：
//   ①英文卡名要「整個詞」吻合、不分大小寫；中文卡名（有填 nameZh 才有）用子字串吻合。
//   ②被更長的卡名包住的短名不算：例如「Form of the Kitsune」不會算成怪物 Kitsune 的補充。
//   ③卡名出現在問題或主題名稱裡的條目排前面；官方 FAQ 在 BGG 討論之前。
//   ④同名卡（不同擴充的 Oni of Blood 等）會看到同樣的補充，因為牌面文字相同。
// 比對只看卡名，所以「這則其實在講別的東西、剛好提到卡名」的條目也會出現；這是程式比對的極限，要精準請在 holdables.ts 的 extras 手動補（手動的顯示在自動的前面）。

import type { GameFaqData } from '../faq/types'
import { SEASON_CARDS, KAMI_CARDS } from './risingSunCards'

export type CardNote = { src: 'faq' | 'bgg'; title: string; text: string }
export type CardName = { id: string; en: string; zh?: string }

type Entry = { src: 'faq' | 'bgg'; title: string; head: string; body: string; order: number }

// 把兩種 FAQ 資料攤平：官方 FAQ 沒有 q，用「主題名稱」當標題
function flatten(docs: { src: 'faq' | 'bgg'; data: GameFaqData }[]): Entry[] {
  const out: Entry[] = []
  for (const { src, data } of docs) {
    for (const g of data.groups) {
      for (const t of g.topics) {
        for (const it of t.items as { q?: string; a: string }[]) {
          const title = it.q ?? t.name
          out.push({ src, title, head: `${t.name} ${it.q ?? ''}`, body: it.a, order: out.length })
        }
      }
    }
  }
  return out
}

const escRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// 純函式（可單獨測）：回傳 卡 id → 補充清單。沒有任何條目的卡不在結果裡。
export function matchNotes(names: CardName[], docs: { src: 'faq' | 'bgg'; data: GameFaqData }[]): Map<string, CardNote[]> {
  const entries = flatten(docs)
  // 所有「卡名字串」（小寫英文、中文），用來找出「包住」某個短名的更長卡名
  const all = new Set<string>()
  for (const n of names) {
    if (n.en) all.add(n.en.toLowerCase())
    if (n.zh && n.zh.length >= 2) all.add(n.zh)
  }
  const longerThan = (s: string) => [...all].filter((o) => o.length > s.length && o.includes(s)).sort((a, b) => b.length - a.length)

  type Needle = { en?: RegExp; zh?: string; maskEn: RegExp[]; maskZh: string[] }
  const needleOf = (n: CardName): Needle => {
    const enLow = n.en.toLowerCase()
    const zh = n.zh && n.zh.length >= 2 ? n.zh : undefined
    const longerEn = longerThan(enLow).filter((o) => /[a-z]/.test(o))
    const longerZh = zh ? longerThan(zh).filter((o) => !/[a-z]/.test(o)) : []
    return {
      en: n.en ? new RegExp(`(?<![A-Za-z])${escRe(n.en)}(?![A-Za-z])`, 'i') : undefined,
      zh,
      maskEn: longerEn.map((o) => new RegExp(`(?<![A-Za-z])${escRe(o)}(?![A-Za-z])`, 'gi')),
      maskZh: longerZh,
    }
  }

  const test = (nd: Needle, text: string): boolean => {
    let t = text
    if (nd.en) {
      let e = t
      for (const m of nd.maskEn) e = e.replace(m, ' ')
      if (nd.en.test(e)) return true
    }
    if (nd.zh) {
      let z = t
      for (const m of nd.maskZh) z = z.split(m).join(' ')
      if (z.includes(nd.zh)) return true
    }
    return false
  }

  const result = new Map<string, CardNote[]>()
  for (const n of names) {
    const nd = needleOf(n)
    const hits: { e: Entry; score: number }[] = []
    for (const e of entries) {
      const inHead = test(nd, e.head)
      if (inHead || test(nd, e.body)) hits.push({ e, score: inHead ? 2 : 1 })
    }
    if (hits.length === 0) continue
    hits.sort((a, b) => (a.e.src === b.e.src ? 0 : a.e.src === 'faq' ? -1 : 1) || b.score - a.score || a.e.order - b.e.order)
    result.set(n.id, hits.map(({ e }) => ({ src: e.src, title: e.title, text: e.body })))
  }
  return result
}

// ───────────── 每一款怎麼取資料 ─────────────
type Source = {
  names: () => CardName[]
  official?: () => Promise<GameFaqData>
}

const SOURCES: Record<string, Source> = {
  'Rising Sun': {
    names: () => [
      ...SEASON_CARDS.map((c) => ({ id: c.id, en: c.nameEn, zh: c.nameZh })),
      ...KAMI_CARDS.map((k) => ({ id: k.id, en: k.nameEn, zh: k.nameZh })),
    ],
    official: () => import('../faq/risingSunFaq').then((m) => m.RISING_SUN_FAQ),
  },
}

const CACHE = new Map<string, Promise<Map<string, CardNote[]>>>()

function loadAll(bggName: string): Promise<Map<string, CardNote[]>> {
  const src = SOURCES[bggName]
  if (!src) return Promise.resolve(new Map())
  let p = CACHE.get(bggName)
  if (!p) {
    p = (async () => {
      const docs: { src: 'faq' | 'bgg'; data: GameFaqData }[] = []
      const [off, reg] = await Promise.all([src.official?.(), import('../faq/unofficialRegistry')])
      if (off) docs.push({ src: 'faq', data: off })
      const un = reg.getUnofficialFaq(bggName)
      if (un) docs.push({ src: 'bgg', data: un })
      return matchNotes(src.names(), docs)
    })().catch((err) => {
      console.error(`[cardNotes] ${bggName} 比對失敗`, err)
      CACHE.delete(bggName) // 下次打開卡片再試
      return new Map<string, CardNote[]>()
    })
    CACHE.set(bggName, p)
  }
  return p
}

// 這張卡的補充；這款沒登記或沒有命中回空陣列
export async function loadCardNotes(bggName: string, cardId: string): Promise<CardNote[]> {
  return (await loadAll(bggName)).get(cardId) ?? []
}
