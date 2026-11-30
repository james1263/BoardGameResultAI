// 開桌前快速複習：情書（Love Letter）
// 版面比照 avalon.ts／risingSun.ts：先看主要區塊，較少用的預設收起。
// 內容來源：Dave's Love Letter (AEG edition) Rules Summary & Reference v1.0（BGG Landry，玩家整理，英文，非官方規則）。
// 這份摘要只有流程與勝負，沒有列各張卡牌效果；卡牌效果區塊是 AI 依記憶補的，全標【未驗證】，請對照中文版規則書。
// 中文用詞（情書、親愛代幣、公主等）自譯，全部【待核對】。

import type { ReviewSection } from './risingSun'

const SUM = "Dave's Love Letter (AEG edition) 規則摘要 v1.0（玩家整理，英文，非官方）；中文用詞【待核對】"
const MEM = 'AI 依記憶補充，資料未提供【未驗證，與中文規則書核對】'

export const LOVE_LETTER_REVIEW: { bggName: string; draftNote: string; sections: ReviewSection[] } = {
  bggName: 'Love Letter',
  draftNote: '',
  sections: [
    {
      title: '遊戲目標與勝負',
      items: [
        { label: '目標', text: '你是追求者，要把情書送到公主手上。', src: SUM },
        {
          label: '一輪怎麼結束',
          text: '只剩 1 位玩家沒被淘汰，他就贏這一輪；或牌庫抽完，剩下的玩家亮出手牌，數字最大者贏。',
          src: SUM,
        },
        {
          label: '平手',
          text: '牌庫抽完時數字平手，就把各自面前棄牌堆的數字加總，總和高者贏；還是平手，兩人都算贏這一輪。',
          src: SUM,
        },
        {
          label: '贏的人',
          text: '贏得一輪的人拿 1 個親愛代幣，下一輪由他先手。',
          src: `${SUM}（Token of Affection）`,
        },
        {
          label: '整場遊戲',
          text: '先拿到足夠代幣的人獲勝。2 人 7 個、3 人 5 個、4～8 人 4 個。同時達標平手時，平手的人再打一輪分勝負。',
          src: SUM,
        },
      ],
    },
    {
      title: '設置',
      items: [
        {
          text: '標準版 2～4 人，用 16 張牌；豪華版（PR）5～8 人，用 32 張牌。洗牌後，從牌頂拿 1 張蓋著移出遊戲。',
          src: SUM,
        },
        { label: '2 人遊戲', text: '再多移出 3 張牌，這 3 張面朝上。', src: SUM },
        { text: '每位玩家發 1 張手牌（可選：再拿 1 張速查卡）。', src: SUM },
      ],
    },
    {
      title: '輪到你的回合',
      items: [
        { label: '1', text: '從牌庫抽 1 張，現在手上有 2 張。', src: SUM },
        {
          label: '2',
          text: '選其中 1 張面朝上打在自己面前，並執行這張牌的效果。',
          src: SUM,
        },
        { label: '3', text: '換左手邊的玩家。', src: SUM },
        {
          label: '棄牌堆',
          text: '打出的牌留在打出者面前，疊牌時要讓別人看得到（攤開或錯開疊放）。',
          src: SUM,
        },
        { label: '誠實', text: '需要誠實回答，不然玩起來沒有意義。', src: SUM },
      ],
    },
    {
      title: '淘汰與特殊情況',
      items: [
        {
          label: '被淘汰',
          text: '卡牌效果可以讓玩家被淘汰。被淘汰時把手牌面朝上丟棄，但不執行那張牌的效果。',
          src: SUM,
        },
        {
          label: '選不到目標',
          text: '效果要你指定一位玩家，但沒有人能被指定（例如都被保護了），這張牌打出後沒有效果。',
          src: SUM,
        },
      ],
    },
    {
      title: '卡牌效果（AI 補充，未驗證）',
      fold: true,
      items: [
        { label: '1 衛兵 Guard（5 張）', text: '指定一位玩家並猜一個非 1 的數字；猜中則該玩家淘汰。', src: MEM },
        { label: '2 神父 Priest（2 張）', text: '偷看另一位玩家的手牌。', src: MEM },
        { label: '3 男爵 Baron（2 張）', text: '與另一位玩家秘密比手牌，數字較小者淘汰；平手無事。', src: MEM },
        { label: '4 侍女 Handmaid（2 張）', text: '直到你的下個回合開始前，你不會被其他玩家的效果指定。', src: MEM },
        { label: '5 王子 Prince（2 張）', text: '指定一位玩家（可指定自己）棄掉手牌並重抽；若棄掉的是公主，該玩家淘汰。', src: MEM },
        { label: '6 國王 King（1 張）', text: '與另一位玩家交換手牌。', src: MEM },
        { label: '7 伯爵夫人 Countess（1 張）', text: '手上同時有國王或王子時，必須打出伯爵夫人。', src: MEM },
        { label: '8 公主 Princess（1 張）', text: '只要把公主打出或丟棄，你就淘汰。', src: MEM },
      ],
    },
  ],
}
