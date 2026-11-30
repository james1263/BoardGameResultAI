// 開桌前快速複習：化妝舞會（Mascarade）
// 版面比照 avalon.ts／risingSun.ts。
// 內容來源：mascarade_EN_game_aid.pdf（官方角色速查表，英文）。blank_mascarade_game_aid.pptx 是空白速查表範本，沒有規則內容。
// 這份資料只有「回合三選一」與 12 個角色能力，沒有設置、起始金幣、質疑流程、勝利條件、法院（Courthouse）規則。
// 這些缺口不從記憶補，請傳中文版規則書再補；中文角色名自譯，全部【待核對】。

import type { ReviewSection } from './risingSun'

const AID = 'Mascarade 官方速查表（英文）；中文角色名【待核對】'
const GAP = '速查表未寫【待核對，請傳規則書補】'

export const MASCARADE_REVIEW: { bggName: string; draftNote: string; sections: ReviewSection[] } = {
  bggName: 'Mascarade',
  draftNote: '',
  sections: [
    {
      title: '輪到你的回合（三選一）',
      items: [
        { label: '換牌 Swap', text: '交換你的角色牌（速查表只寫「Swap your card」，細節看規則書）。', src: AID },
        { label: '偷看 Look at', text: '秘密看自己的角色牌。', src: AID },
        { label: '宣告 Announce', text: '宣告一個角色並啟動他的能力。', src: AID },
        { text: '宣告時可能被別人質疑或同樣聲稱該角色，處理方式速查表沒寫。', src: GAP },
      ],
    },
    {
      title: '角色能力（12 種）',
      items: [
        { label: '間諜 Spy ♀', text: '看自己的牌和另一位玩家的牌，然後交換——或不交換。', src: AID },
        { label: '王后 Queen ♀', text: '拿 2 枚金幣。', src: AID },
        { label: '弄臣 Fool ♂', text: '拿 1 枚金幣，並交換（或不交換）兩張不是自己的牌。', src: AID },
        { label: '主教 Bishop ♂', text: '從其他玩家中最富有的人那裡拿 2 枚金幣。', src: AID },
        { label: '國王 King ♂', text: '拿 3 枚金幣。', src: AID },
        { label: '騙子 Cheat ♂', text: '如果你有 10 枚以上金幣，贏得遊戲。', src: AID },
        { label: '法官 Judge ♂', text: '拿走法院（courthouse）裡所有的金幣。法院怎麼累積金幣，速查表沒寫。', src: `${AID}；法院規則${GAP}` },
        { label: '女巫 Witch ♀', text: '與另一位你指定的玩家交換全部財產。', src: AID },
        { label: '寡婦 Widow ♀', text: '從銀行拿金幣，直到你總共有 10 枚。', src: AID },
        { label: '盜賊 Thief ♂', text: '從左右兩位相鄰玩家各拿 1 枚金幣。', src: AID },
        { label: '農民 Peasant ♂', text: '拿 1 枚金幣；如果翻出兩位農民，各拿 2 枚金幣。', src: AID },
        { label: '審判官 Inquisitor ♂', text: '指定另一位玩家，那人必須猜自己是什麼角色，猜不中就給審判官 4 枚金幣。', src: AID },
      ],
    },
    {
      title: '還缺的資料（請補規則書）',
      items: [
        {
          text: '人數與角色配置、起始金幣、質疑流程、遊戲結束與勝利條件（騙子之外）、法院的金幣來源。速查表的 ♀／♂ 符號用途也沒寫。',
          src: GAP,
        },
      ],
    },
  ],
}
