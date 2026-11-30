// 開桌前快速複習：Lost Legacy
// 版面比照 avalon.ts／risingSun.ts。
// 內容來源：Dave's Lost Legacy: The Starship & Flying Garden Rules Summary & Reference v1.0（BGG Landry，玩家整理，英文，非官方）。
// 資料只列通用流程與「Starship／Flying Garden 這套牌」裡幾張牌的 FAQ，沒有列各張牌的效果文字；不從記憶補。
// 這份摘要的標題是 Starship & Flying Garden 版，哪一張是 Lost Legacy 牌沒有明寫（看起來是 Starship）【待核對】。

import type { ReviewSection } from './risingSun'

const SUM = "Dave's Lost Legacy: The Starship & Flying Garden 規則摘要 v1.0（玩家整理，英文，非官方）；中文用詞【待核對】"

export const LOST_LEGACY_REVIEW: { bggName: string; draftNote: string; sections: ReviewSection[] } = {
  bggName: 'Lost Legacy',
  draftNote: '',
  sections: [
    {
      title: '目標與設置',
      items: [
        { label: '目標', text: '你在調查，要找出 Lost Legacy（失落遺產）。', src: SUM },
        {
          label: '設置（2～4 人）',
          text: '洗牌，牌頂 1 張蓋著、橫放在牌庫旁，形成「廢墟 Ruins」。每位玩家發 1 張手牌（可選：再拿 1 張速查卡）。',
          src: SUM,
        },
        { label: '哪張是 Lost Legacy', text: '資料沒明寫；此版看來是 Starship，以實際牌組說明為準。', src: `${SUM}【待核對】` },
      ],
    },
    {
      title: '輪到你的回合',
      items: [
        { label: '1', text: '抽 1 張牌，手上有 2 張。', src: SUM },
        { label: '2', text: '選 1 張面朝上打在自己面前，並執行它的效果。', src: SUM },
        { label: '3', text: '換左手邊的玩家。', src: SUM },
        { label: '棄牌', text: '棄牌留在打出者面前，錯開疊放讓別人看得到。', src: SUM },
        {
          label: '被淘汰',
          text: '被牌效果淘汰時，把手牌面朝上丟棄，但不執行它的效果。',
          src: SUM,
        },
        { label: '放進廢墟', text: '把牌放進廢墟時，放在現有牌的右邊。', src: SUM },
      ],
    },
    {
      title: '遊戲結束與調查階段',
      items: [
        {
          label: '兩種結束條件',
          text: '只剩 1 位玩家沒淘汰，他獲勝；或牌庫抽完，所有剩下的玩家進入調查階段。',
          src: SUM,
        },
        {
          label: '手牌是 X 的人',
          text: '手牌上不是數字而是 X 的人，不能調查（X 不是數字）。',
          src: SUM,
        },
        {
          label: '調查順序',
          text: '從數字最小的人開始。不亮牌，改喊「有 1 嗎？沒有？有 2 嗎？」依此類推。',
          src: SUM,
        },
        {
          label: '同數字',
          text: '數字相同的玩家都淘汰。',
          src: SUM,
        },
        {
          label: '怎麼調查',
          text: '剩下有資格的玩家，翻開 (a) 任一玩家手牌（含自己）1 張，或 (b) 廢墟 1 張。翻到 Lost Legacy，該調查者獲勝。',
          src: SUM,
        },
        {
          label: '只查一次',
          text: '每人只調查一次，沒人找到 Lost Legacy 則全員落敗。被淘汰的玩家不參加調查階段。',
          src: SUM,
        },
      ],
    },
    {
      title: '這套牌的特殊牌 FAQ（Starship & Flying Garden）',
      items: [
        { label: 'Starship', text: '不能打出。可因其他牌效果與別人的手牌或廢墟交換。', src: SUM },
        {
          label: 'Flying Garden',
          text: '可以打出，但打出後必須洗進廢墟。若因任何原因進了玩家的棄牌（例如該玩家被淘汰），也要洗進廢墟。',
          src: SUM,
        },
        {
          label: 'Necromancer',
          text: '不能指定沒有棄牌的玩家；被淘汰玩家的棄牌可以被指定。',
          src: SUM,
        },
        {
          label: 'Saint',
          text: '打出時沒有效果，在你即將被淘汰時才觸發；牌庫沒牌時不能使用 Saint。',
          src: SUM,
        },
        {
          label: 'Sister of Fate／Sneak Attack',
          text: '打出時沒有效果，在對手看你的手牌時觸發。Sneak Attack 不會在調查階段觸發。',
          src: SUM,
        },
        {
          label: 'Storyteller',
          text: '打出時沒有效果，在調查階段你調查完一張牌後立刻觸發（要有調查資格）；它帶來的額外調查，數字與第一次調查相同。',
          src: SUM,
        },
        {
          label: 'Wound',
          text: 'Saint 可能讓你躲過淘汰，但如果又有另一張 Wound 加進棄牌，你還是淘汰。',
          src: SUM,
        },
        {
          label: '交換手牌',
          text: '交換是可選的。可以在桌下進行，不讓別人看出你沒有換。',
          src: SUM,
        },
        {
          label: '選不到目標',
          text: '效果要你指定一位玩家但沒人可指定，這張牌打出後沒有效果。這是從情書沿用的說法，要看你的牌組是否適用。',
          src: `${SUM}（原文註明可能不適用）`,
        },
      ],
    },
    {
      title: '選用規則',
      fold: true,
      items: [
        { label: 'Megamix（2～6 人）', text: '合併 2 套 Lost Legacy 牌組，並移除 1 張 Lost Legacy 牌。', src: SUM },
        {
          label: '戰役 Campaign',
          text: '贏一場拿 1 個代幣，上一場贏家先手。2 人 7 個、3 人 5 個、4 人 4 個、5 人以上 2 個。',
          src: SUM,
        },
        {
          label: '自訂牌組 Custom Set',
          text: '從多套牌組挑 16 張組成：數字 1～5 各 1 張、6 取 2 張、7、8 與 X 各取 3 張；6～8 和 X 不要混用不同套牌（兩張 6 要來自同一套）。',
          src: SUM,
        },
      ],
    },
  ],
}
