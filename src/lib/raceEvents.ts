// 賽馬與電視轉播共用的「特效事件」判斷。只根據真實分數，不加隨機道具。
// 輸入：揭曉前、揭曉後每位玩家的淨分（同一個順序）。
export const LAP = 50 // 每 50 分跑一圈
export const OBSTACLE_GAP = 3 // 香蕉皮／跳台出現在馬前方約 3 分的距離

export type StepEvt = {
  banana: boolean // 被扣分（淨分往下掉）：馬踩到香蕉皮，滑回扣分後的位置
  jump: boolean // 3 人以上，唯一最後一名變成唯一第一名：跳台
  boost: boolean // 這一步全場唯一最高進帳：加速噴射
  lap: number // 這一步剛跑完的圈數（0＝沒有跨圈）
  via: number // 障礙物所在的分數位置（banana／jump 用）
}

const NONE: StepEvt = { banana: false, jump: false, boost: false, lap: 0, via: 0 }

function uniqueIdx(v: number[], pick: 'max' | 'min'): number {
  const t = pick === 'max' ? Math.max(...v) : Math.min(...v)
  const hit = v.map((x, i) => (x === t ? i : -1)).filter((i) => i >= 0)
  return hit.length === 1 ? hit[0] : -1
}

export function stepEvents(from: number[], to: number[]): StepEvt[] {
  const n = Math.min(from.length, to.length)
  if (n === 0) return []
  const f = from.slice(0, n)
  const t = to.slice(0, n)
  const delta = t.map((x, i) => x - f[i])
  const out: StepEvt[] = f.map(() => ({ ...NONE }))
  if (delta.every((d) => d === 0)) return out
  const lastBefore = n >= 3 ? uniqueIdx(f, 'min') : -1
  const firstAfter = n >= 3 ? uniqueIdx(t, 'max') : -1
  const boostIdx = uniqueIdx(delta, 'max')
  for (let i = 0; i < n; i++) {
    const e = out[i]
    if (delta[i] < 0) {
      e.banana = true
      e.via = f[i] + OBSTACLE_GAP
    }
    if (lastBefore === i && firstAfter === i && delta[i] > 0) {
      e.jump = true
      e.via = f[i] + Math.min(OBSTACLE_GAP, delta[i] * 0.4)
    }
    if (boostIdx === i && delta[i] > 0) e.boost = true
    if (t[i] >= LAP && Math.floor(t[i] / LAP) > Math.floor(Math.max(0, f[i]) / LAP)) e.lap = Math.floor(t[i] / LAP)
  }
  return out
}

// 終點：第一名與第二名只差 1 分以內（含同分）＝貼身肉搏，照片判定
export function photoFinish(nets: number[]): boolean {
  if (nets.length < 2) return false
  const s = [...nets].sort((a, b) => b - a)
  return s[0] - s[1] <= 1
}

// 字幕台詞：同一類事件準備幾句輪流用（依項目序號挑，不隨機，重播時才會一樣）
const LINES = {
  banana: ['😵 {n} 踩到香蕉皮，被扣 {d} 分', '🍌 {n} 滑了一跤，退了 {d} 分', '🙈 {n} 沒看路，被扣 {d} 分'],
  jump: ['🚀 {n} 踩上跳台，從最後一名飛躍到第一！', '🤸 {n} 一躍而起，逆轉成第一名！', '✨ {n} 空中飛人，最後一名變第一！'],
  boost: ['🔥 {n} 這一項拿了 {d} 分，加速衝刺', '💨 {n} 火力全開，這一項 {d} 分', '⚡ {n} 噴射前進，這一項 {d} 分'],
  lead: ['🏁 {n} 衝到第一！', '🥇 {n} 搶下領先！', '👑 {n} 坐上第一名！'],
  lap: ['🎆 {n} 跑完第 {l} 圈', '🎉 {n} 跨過起跑線，第 {l} 圈完成'],
  none: ['這一項大家都沒分', '這一項沒有人得分'],
}
export function pickLine(kind: keyof typeof LINES, seed: number, vars: { n?: string; d?: string; l?: string | number }): string {
  const list = LINES[kind]
  const s = list[Math.abs(seed) % list.length]
  return s.replace('{n}', vars.n ?? '').replace('{d}', vars.d ?? '').replace('{l}', String(vars.l ?? ''))
}
