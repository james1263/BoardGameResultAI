// 卓越的羅倫佐「行動」資料（規則 213 ④）：從快速上手（src\data\quickReview\lorenzo.ts）整理成一行一項。
// 中文是自譯摘要【待核對】，頁碼都是英文規則書（PDF 頁＝印刷頁）。使用者看過才算定案。
import type { ActionItem, ActionsSpec } from './gameActions'
import { LORENZO_LEADERS, LORENZO_LEADER_KIND_LABEL } from './lorenzoCards'

const BASIC: ActionItem[] = [
  {
    id: 'servants',
    name: '用僕人加點數',
    brief: '放家族成員之前，花僕人 1:1 → 增加那個家族成員的點數',
    lines: ['次數不限；只能在放置之前用。', '點數高的家族成員永遠可以做需求較低的行動。'],
    src: '英文規則書 第 4 頁',
  },
  {
    id: 'tower',
    name: '高塔：拿發展卡',
    brief: '放家族成員到某座塔的某一層 → 拿該層獎勵、付卡費、拿 1 張發展卡',
    lines: [
      '各層最低點數：第 1 層 1、第 2 層 3、第 3 層 5、第 4 層 7；第 4 層至少要花 1 個僕人或靠卡片效果。',
      '每個行動區只能放 1 個家族成員；同一座塔已有任何人，先付 3 元（不能用行動區本身的錢獎勵來付）。',
      '順序：放置 →（被佔據付 3 元）→ 拿獎勵 → 付卡費（領地要有足夠軍事點數）→ 卡放個人圖板 → 結算立即效果。',
      '同一輪從同一座塔拿 2 張，只有用無色家族成員或卡片效果才做得到；同種發展卡個人圖板上最多 6 張。',
    ],
    src: '英文規則書 第 7 頁',
  },
  {
    id: 'harvest',
    name: '收穫區',
    brief: '放家族成員 → 啟動個人獎勵板塊的收穫，加上啟動點數 ≤ 收穫點數的領地效果',
    lines: [
      '左邊小區只放 1 個；右邊大區可放任意數量，但行動點數 −3（2 人局不開放）。',
      '放進去的家族成員點數要 1 以上，且扣完後行動點數仍要 ≥ 1。',
      '要拿來交換的資源必須在啟動前就在手上，這次啟動剛拿到的不能換。',
    ],
    src: '英文規則書 第 8 頁',
  },
  {
    id: 'production',
    name: '生產區',
    brief: '放家族成員 → 啟動個人獎勵板塊的生產，加上啟動點數 ≤ 生產點數的建築效果',
    lines: ['區域規則和收穫區相同（左小區 1 個、右大區 −3 點）。', '個人獎勵板塊以行動點數 1 啟動，所以一定拿得到。'],
    src: '英文規則書 第 8 頁',
  },
  {
    id: 'market',
    name: '市場',
    brief: '放家族成員到 4 個區之一 → 5 元／5 僕人／3 軍事點數＋2 元／2 個不同的議會特權',
    lines: ['右邊 2 個區只在 4 人局開放。', '每區 1 個家族成員，但同色可放多個；點數要 1 以上。'],
    src: '英文規則書 第 9 頁',
  },
  {
    id: 'council',
    name: '議會宮殿',
    brief: '放家族成員（人數不限）→ 立刻拿 1 個議會特權＋1 元，並影響下輪回合順位',
    lines: [
      '由左而右放；同色可多個；點數要 1 以上。',
      '議會特權擇一：1 木＋1 石／2 僕人／2 元／2 軍事點數／1 信仰點數。',
      '一輪結束時，依議會宮殿裡的放置順序決定下輪回合順位。',
    ],
    src: '英文規則書 第 9、11 頁',
  },
  {
    id: 'leader-play',
    tag: '進階規則',
    name: '領袖卡：打出',
    brief: '從手牌打出一張領袖卡（滿足需求就行，不用付）→ 正面朝上放個人圖板旁',
    lines: ['需求只要在「打出當下」擁有就好，不扣資源；之後失去也沒關係。', '每回合可做多次，不用放家族成員。'],
    src: '英文規則書 第 12 頁',
  },
  {
    id: 'leader-discard',
    tag: '進階規則',
    name: '領袖卡：棄掉',
    brief: '從手牌棄掉 1 張領袖卡 → 立刻獲得 1 個議會特權',
    lines: ['每回合可做多次，不用放家族成員。'],
    src: '英文規則書 第 12 頁',
  },
  {
    id: 'leader-activate',
    tag: '進階規則',
    name: '領袖卡：啟動「每輪一次」',
    brief: '把領袖卡翻到背面 → 結算效果（每輪每張一次）',
    lines: ['輪到你時，放家族成員之前或之後都可以做；可同輪啟動多張。', '一輪結束時，把翻面的領袖卡翻回正面。'],
    src: '英文規則書 第 12 頁',
  },
  {
    id: 'special-marker',
    name: '捨棄特殊標記',
    brief: '捨棄任意數量特殊標記 → 立刻拿標記上的獎勵',
    lines: [
      '你的回合中，放家族成員之前或之後都可以；捨棄的面朝上放另一堆。',
      '特殊標記也是議會特權的選項之一。',
    ],
    src: '擴充 第 17 頁',
    needs: ['houses'],
  },
]

// 這位玩家持有的領袖卡裡，「每輪一次」與「行動區」類會給行動（永久與立即不算）
function extraFrom(held: Record<string, number> | undefined): ActionItem[] {
  if (!held) return []
  const out: ActionItem[] = []
  for (const l of LORENZO_LEADERS) {
    if ((held[l.id] ?? 0) <= 0) continue
    if (l.kind !== 'oncePerRound' && l.kind !== 'action') continue
    out.push({
      id: l.id,
      name: l.nameEn,
      brief: `${LORENZO_LEADER_KIND_LABEL[l.kind]}：${l.effectZh}`,
      lines: [`打出需求：${l.req}`, l.effectZh, l.note ?? ''].filter(Boolean),
      src: l.src,
    })
  }
  return out
}

export const LORENZO_ACTIONS: ActionsSpec = {
  bggName: 'Lorenzo il Magnifico: Big Box',
  draft: true,
  basic: BASIC,
  extraFrom,
}
