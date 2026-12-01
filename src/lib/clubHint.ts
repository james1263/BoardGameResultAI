// 導覽列「俱樂部」數字的上次值：只當畫面提示，真正的數字仍由資料決定，查回來就覆寫。
// localStorage 鍵 boardgame-club-hint，存 { userId, count, points }（跟 roleHint、boardgame-nick-hint 同一套做法）。

const KEY = 'boardgame-club-hint'

export type ClubHint = {
  userId: string
  count: number | null // 想玩＋已玩的款數
  points: number | null // VIP：本月點數＋2×免費券
}

function num(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

export function readClubHint(): ClubHint | null {
  try {
    if (typeof window === 'undefined') return null
    const raw = window.localStorage.getItem(KEY)
    if (!raw) return null
    const value = JSON.parse(raw)
    if (!value || typeof value.userId !== 'string') return null
    return { userId: value.userId, count: num(value.count), points: num(value.points) }
  } catch {
    return null
  }
}

export function writeClubHint(hint: ClubHint): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(hint))
  } catch {
    // 無痕模式或空間滿了：沒有提示而已，不影響功能
  }
}

export function clearClubHint(): void {
  try {
    window.localStorage.removeItem(KEY)
  } catch {
    // 同上
  }
}
