// 旭日戰魂（Rising Sun）氏族資料：聚會遊戲桌「進桌選氏族」與快速複習「氏族圖鑑」共用。
// 來源：官方 Clan Selection 圖（使用者 2026-12-07 提供，8 張氏族橫幅）；能力內容是中文自譯，全部【待核對】。
// 圖示對照：六角形人形＝浪人（Ronin，見 risingSun.ts「Koi 氏族：戰爭階段開始時浪人換成錢幣」）；紅色旭日＝勝利點 VP（見 risingSun.ts 日氏族條）；金幣＝錢幣。
// 榮譽與起始金幣：圖上每個氏族下方有「扇形圖示＋數字」與「金幣＋數字」；扇形數字照圖寫成「榮譽」，其意義〔未驗證〕，請對照規則書。
// 中文氏族名：錦鯉、烈日、青蓮、石龜、蜻蜓、天狐、蒼松、偃月（使用者 2026-12-07 提供；官方中文版用詞〔未驗證〕）。
// 日（Sun，烈日）、月（Moon，偃月）屬於「王朝入侵」擴充氏族；天狐（Fox）屬於「大名秘盒」〔未驗證：使用者貼的網路說明寫「部分套組會額外包含天狐」，沒有官方出處〕。
// 圖片（縮圖＝徽章裁切，256×256 webp）放私有 bucket term-images/rising-sun/，zip 不進 repo；path 欄位是 bucket 內相對路徑。

import { RISING_SUN_EXPANSION_NAMES } from './risingSunCards'

export type RisingSunClan = {
  key: string // 小寫英數與 -，資料庫 game_table_players.role_key 存這個
  nameEn: string
  nameZh: string
  abilityEn: string // 能力名稱
  abilityZh: string // 能力內容（自譯，【待核對】）
  motto: string // 圖上的英文格言
  honor: number // 圖上扇形圖示旁的數字
  coins: number // 圖上金幣旁的數字（起始金幣）
  expansion?: boolean // 擴充氏族（舊欄位，圖鑑仍可能用；有 needs 就是 true）
  needs?: string[] // 規則 210：需要這桌勾了哪個擴充（key 見 RISING_SUN_EXPANSION_NAMES）；沒寫＝基本版氏族
  path: string
}

export const RISING_SUN_CLANS: RisingSunClan[] = [
  { key: 'koi', nameEn: 'Koi', nameZh: '錦鯉', abilityEn: 'Eddies in the Stream', abilityZh: '你可以把金幣當作浪人使用。戰爭階段開始時，把你所有的浪人換成金幣。', motto: 'Flow. Like Water', honor: 1, coins: 5, path: 'rising-sun/clan-koi.webp' },
  { key: 'sun', nameEn: 'Sun', nameZh: '烈日', abilityEn: 'Enlightenment', abilityZh: '每次你靠榮譽贏得平手，獲得 1 金幣與 1 VP；被打平的對手各失去 1 金幣與 1 VP。', motto: 'Deeds, not Words', honor: 2, coins: 7, expansion: true, needs: ['dynasty'], path: 'rising-sun/clan-sun.webp' },
  { key: 'lotus', nameEn: 'Lotus', nameZh: '青蓮', abilityEn: 'Dictate the Flow', abilityZh: '選擇政治令（Political Mandate）時蓋著放置，可以是你想要的任何一種政治令。', motto: 'Patient is the Key', honor: 3, coins: 7, path: 'rising-sun/clan-lotus.webp' },
  { key: 'turtle', nameEn: 'Turtle', nameZh: '石龜', abilityEn: 'Shell of the Eternal', abilityZh: '你的堡壘算 1 戰力，並可以像人物一樣移動。', motto: 'Hard as the mind; delicate as steel', honor: 4, coins: 6, path: 'rising-sun/clan-turtle.webp' },
  { key: 'dragonfly', nameEn: 'Dragonfly', nameZh: '蜻蜓', abilityEn: 'Gossamer Wings', abilityZh: '你的人物可以移動到地圖上任何地方，也可以在任何省份召喚。', motto: 'Wings, Wind and Spirit', honor: 5, coins: 6, path: 'rising-sun/clan-dragonfly.webp' },
  { key: 'fox', nameEn: 'Fox', nameZh: '天狐', abilityEn: 'Wily Presence', abilityZh: '戰爭階段開始時，你可以在每個你沒有戰力的省份放 1 名武士（Bushi）。', motto: 'True Honor lies in Wit', honor: 6, coins: 5, expansion: true, needs: ['daimyo'], path: 'rising-sun/clan-fox.webp' },
  { key: 'bonsai', nameEn: 'Bonsai', nameZh: '蒼松', abilityEn: 'Sacred Bounty', abilityZh: '你用金幣購買的每樣東西，最多只付 1 金幣（折扣之前）。', motto: 'Humility, Earth and Root', honor: 7, coins: 4, path: 'rising-sun/clan-bonsai.webp' },
  { key: 'moon', nameEn: 'Moon', nameZh: '偃月', abilityEn: 'Brutality', abilityZh: '你所有人物至少算 2 戰力。每個省份、以及所有神社合計，你的人物都不能超過 2 個。', motto: 'Swords, not words', honor: 8, coins: 4, expansion: true, needs: ['dynasty'], path: 'rising-sun/clan-moon.webp' },
]

// 氏族所屬擴充的中文名（沒有 needs 回空字串）
export function clanPackLabel(c: RisingSunClan): string {
  return (c.needs ?? []).map((k) => RISING_SUN_EXPANSION_NAMES[k] ?? k).join('、')
}

export function clanHint(c: RisingSunClan): string {
  return `【待核對】${c.abilityEn}：${c.abilityZh}（榮譽 ${c.honor}、起始金幣 ${c.coins}${c.needs ? `、${clanPackLabel(c)}擴充` : ''}）`
}

// 圖鑑點開後顯示的說明（galleries.ts 使用）
export function clanText(c: RisingSunClan): string {
  return [
    `${c.nameZh} ${c.nameEn}${c.needs ? `（${clanPackLabel(c)}擴充）` : ''}`,
    `氏族能力「${c.abilityEn}」：${c.abilityZh}`,
    `榮譽 ${c.honor}｜起始金幣 ${c.coins}`,
    `格言：${c.motto}`,
  ].join('\n')
}
