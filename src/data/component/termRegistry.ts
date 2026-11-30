// 名詞長按：名詞編號 → 顯示名稱、圖片、出處。階段①只有羅倫佐（領袖 46 張＋家族 12 塊，其中 56 個有圖）。
// 名稱取自 lorenzoCards.ts（別的聊天室維護，這裡只讀 id 與 nameEn），圖片資料取自 lorenzoTerms.ts。
// 階段②：getTerm 先查「管理者在畫面上改的覆蓋表」（src/lib/termOverrides.ts，資料庫 game_terms），沒有才用下面的預設。

import { LORENZO_LEADERS, LORENZO_FAMILIES } from './lorenzoCards'
import { LORENZO_TERM_IMAGES } from './lorenzoTerms'
import { getOverride } from '../../lib/termOverrides'

export type TermInfo = {
  id: string
  name: string // 畫面顯示的名稱（有覆蓋值就是覆蓋值）
  defaultName: string // 靜態預設名稱
  bggName: string // 這個名詞屬於哪一款遊戲
  overridden: boolean // 是否有管理者改過的名稱或備註
  note?: string // 管理者寫的備註
  imagePath?: string // 私有 bucket 裡的路徑，例：lorenzo/leader-bramante.webp
  source?: string // 出處說明
}

export const TERM_BUCKET = 'term-images'

const LORENZO_BGG = 'Lorenzo il Magnifico: Big Box'
const REGISTRY = new Map<string, TermInfo>()

for (const item of [...LORENZO_LEADERS, ...LORENZO_FAMILIES]) {
  const img = LORENZO_TERM_IMAGES[item.id]
  REGISTRY.set(item.id, {
    id: item.id,
    name: item.nameEn,
    defaultName: item.nameEn,
    bggName: LORENZO_BGG,
    overridden: false,
    imagePath: img?.file,
    source: img ? `荷蘭文參考手冊 第 ${img.nlPage} 頁（圖片是荷蘭文版卡面，效果請看快速複習文字）` : undefined,
  })
}

export function getTerm(id: string): TermInfo | undefined {
  const base = REGISTRY.get(id)
  if (!base) return undefined
  const ov = getOverride(id)
  if (!ov || (!ov.nameZh && !ov.note)) return base
  return {
    ...base,
    name: ov.nameZh || base.name,
    note: ov.note || undefined,
    overridden: true,
  }
}
