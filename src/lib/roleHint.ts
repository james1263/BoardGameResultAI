// 記住上一次查到的身分（管理者／VIP），讓重新整理後第一個畫面就先照上次的樣子畫導覽列，
// 不會先少了「規則助手」、先顯示「聚會」再換成「管理」而一直閃。
// 只是畫面用的提示：真正的權限一律由資料庫判斷，查回來後會校正並覆寫這份提示。
// localStorage 鍵：boardgame-role-hint

const KEY = 'boardgame-role-hint'

export type RoleHint = { userId: string; isAdmin: boolean; isVip: boolean }

export function readRoleHint(): RoleHint | null {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return null
    const value = JSON.parse(raw) as Partial<RoleHint>
    if (typeof value.userId !== 'string') return null
    return { userId: value.userId, isAdmin: value.isAdmin === true, isVip: value.isVip === true }
  } catch {
    return null
  }
}

export function writeRoleHint(userId: string, patch: Partial<Pick<RoleHint, 'isAdmin' | 'isVip'>>) {
  try {
    const old = readRoleHint()
    const base = old && old.userId === userId ? old : { userId, isAdmin: false, isVip: false }
    localStorage.setItem(KEY, JSON.stringify({ ...base, ...patch }))
  } catch {
    // 沒有 localStorage（隱私模式）就算了，只是少了防閃爍
  }
}

export function clearRoleHint() {
  try {
    localStorage.removeItem(KEY)
  } catch {
    // 同上
  }
}
