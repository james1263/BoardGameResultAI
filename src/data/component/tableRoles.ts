// 遊戲桌「角色／家族」選擇：只有這裡登記過的遊戲，進桌才會出現這一步。
// 新增一款＝在 TABLE_ROLES 加一筆（key 用小寫英數與 -，同一款內不可重複；資料庫只存 key）。
import { LORENZO_FAMILIES } from './lorenzoCards'
import { GAIA_FACTIONS } from './gaiaProjectCards'
import { RISING_SUN_CLANS, clanHint } from './risingSunClans'

export type TableRole = { key: string; name: string; hint: string; needs?: string[] }
export type TableRoleSet = { title: string; roles: TableRole[] }

// 星河交匯的物種：key 與 siderealConfluenceCards.ts 的 SIDEREAL_SPECIES 一致。卡表檔約 109 KB，不在這裡 import（避免進首頁 bundle），所以名稱與提示手寫。
// 提示是自譯規則書第 3 頁的物種簡介【待核對】；擴充派系（Bifurcation）要勾開桌步驟的「Bifurcation」模組才能選（存進資料庫的 key 是 'module:bifurcation'，預設不勾）。
const SIDEREAL_ROLES: TableRole[] = [
  { key: 'kt', name: 'Kt’Zr’Kt’Rtl', hint: '只缺綠色方塊，手上有大量便宜殖民地可賣（最容易上手）' },
  { key: 'caylion', name: 'Caylion', hint: '幾乎不缺資源、只缺飛船；沒有明確方向，要自己選路線' },
  { key: 'kjas', name: 'Kjasjavikalimm', hint: '經濟可以在遊戲中打造，可以做到較不依賴別人；適合愛分析的人（殖民地出價軌道要用多 1 人的那條）' },
  { key: 'faderan', name: 'Faderan', hint: '有遺跡世界（隨機牌）與認可標記；新手好玩但不容易贏' },
  { key: 'imdril', name: 'Im’dril', hint: '經濟很強但脆弱，需要八角塊、黑色與棕色；需求幾乎無底' },
  { key: 'eniet', name: 'Eni Et', hint: '資源少，但能讓別人變得很富有；要會讀別人的局面' },
  { key: 'unity', name: 'Unity', hint: '產出萬用資源；要用質換量，交易要有明顯賺頭' },
  { key: 'yengii', name: 'Yengii', hint: '要比別人更清楚大家想要什麼；適合很有經驗的玩家' },
  { key: 'zeth', name: 'Zeth', hint: '經營保護費；偏「兇」，同桌有新手時不建議' },
  { key: 'bif-caylion-collaborative', name: 'Caylion（Caylion Collaborative）', hint: '擴充：計畫卡要靠票啟動，你只有 1 票、別人有 2 票', needs: ['module:bifurcation'] },
  { key: 'bif-eni-et-engineers', name: 'Eni Et（Eni Et Engineers）', hint: '擴充派系', needs: ['module:bifurcation'] },
  { key: 'bif-society-of-falling-light', name: 'Faderan（Society of Falling Light）', hint: '擴充派系', needs: ['module:bifurcation'] },
  { key: 'bif-grand-fleet', name: 'Im’dril（Grand Fleet）', hint: '擴充派系', needs: ['module:bifurcation'] },
  { key: 'bif-kjasjavikalimm-independent-nations', name: 'Kjasjavikalimm（Independent Nations）', hint: '擴充派系', needs: ['module:bifurcation'] },
  { key: 'bif-kt-zr-kt-rtl-technophiles', name: 'Kt’Zr’Kt’Rtl（Technophiles）', hint: '擴充派系', needs: ['module:bifurcation'] },
  { key: 'bif-deep-unity', name: 'Unity（Deep Unity）', hint: '擴充派系', needs: ['module:bifurcation'] },
  { key: 'bif-yengii-jii', name: 'Yengii（Yengii Jii）', hint: '擴充派系', needs: ['module:bifurcation'] },
  { key: 'bif-charity-syndicate', name: 'Zeth（Charity Syndicate）', hint: '擴充派系', needs: ['module:bifurcation'] },
]

export const TABLE_ROLES: Record<string, TableRoleSet> = {
  'Lorenzo il Magnifico: Big Box': {
    title: '家族',
    roles: LORENZO_FAMILIES.map((f) => ({
      key: f.id.replace(/^family-/, ''),
      name: f.nameEn,
      hint: f.effectZh,
    })),
  },
  // 規則 208、210：蓋亞計畫 18 個種族，4 個遺失艦隊新種族要勾「遺失艦隊」才能選（key 'lostfleet'）
  'Gaia Project': {
    title: '種族',
    roles: GAIA_FACTIONS.map((f) => ({
      key: f.id,
      name: f.nameZh ? `${f.nameZh} ${f.nameEn}` : f.nameEn,
      hint: f.ability,
      needs: f.set === 'lostFleet' ? ['lostfleet'] : undefined,
    })),
  },
  'Sidereal Confluence': { title: '物種', roles: SIDEREAL_ROLES },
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
