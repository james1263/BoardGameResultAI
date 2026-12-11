// 遊戲桌「角色／家族」選擇：只有這裡登記過的遊戲，進桌才會出現這一步。
// 新增一款＝在 TABLE_ROLES 加一筆（key 用小寫英數與 -，同一款內不可重複；資料庫只存 key）。
import { LORENZO_FAMILIES } from './lorenzoCards'
import { RISING_SUN_CLANS, clanHint } from './risingSunClans'

export type TableRole = { key: string; name: string; hint: string; needs?: string[] }
export type TableRoleSet = { title: string; roles: TableRole[] }

export const TABLE_ROLES: Record<string, TableRoleSet> = {
  'Lorenzo il Magnifico: Big Box': {
    title: '家族',
    roles: LORENZO_FAMILIES.map((f) => ({
      key: f.id.replace(/^family-/, ''),
      name: f.nameEn,
      hint: f.effectZh,
    })),
  },
  'Rising Sun': {
    title: '氏族',
    roles: RISING_SUN_CLANS.map((c) => ({ key: c.key, name: `${c.nameZh} ${c.nameEn}`, hint: clanHint(c), needs: c.needs })),
  },
}

export function rolesOf(bggName: string | null | undefined): TableRoleSet | null {
  if (!bggName) return null
  const set = TABLE_ROLES[bggName]
  return set && set.roles.length > 0 ? set : null
}

// 規則 210：這桌可選的角色。expansions 是 null（舊桌子、還沒問過擴充）＝全部都能選；問過了就只留基本版與有勾到的擴充。
export function availableRoles(bggName: string | null | undefined, expansions: string[] | null | undefined): TableRole[] {
  const set = rolesOf(bggName)
  if (!set) return []
  if (expansions == null) return set.roles
  return set.roles.filter((r) => !r.needs || r.needs.length === 0 || r.needs.some((k) => expansions.includes(k)))
}

// 玩家顯示名：有角色就是「角色（暱稱）」，沒有就是暱稱
export function playerLabel(
  bggName: string | null | undefined,
  p: { name: string; roleKey?: string | null },
): string {
  const set = rolesOf(bggName)
  const role = set && p.roleKey ? set.roles.find((r) => r.key === p.roleKey) : undefined
  return role ? `${role.name}（${p.name}）` : p.name
}
