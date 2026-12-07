// 管理中心「集點聚會 → 工具」分頁用：哪個檔名前綴對應哪一款遊戲（bggName 要和資料庫完全一致）。
// 新增一款的專屬資料時：檔名照「前綴＋Cards／DevCards／Resources／Scoring／Terms／Monsters.ts」命名，
// 放進 src\data\component\，再在下面加一行「前綴: 'bggName'」，分頁就會自動打勾。
export const PREFIX_TO_BGG: Record<string, string> = {
    gaiaProject: 'Gaia Project',
    kemet: 'Kemet: Blood and Sand',
    lorenzo: 'Lorenzo il Magnifico: Big Box',
    mansionsOfMadness: 'Mansions of Madness: Second Edition',
    mindMgmt: 'Mind MGMT: The Psychic Espionage “Game”',
    risingSun: 'Rising Sun',
    siderealConfluence: 'Sidereal Confluence',
}

// 檔名結尾 → 分頁欄位：cards＝卡表、resources＝資源預設、scoring＝計分預設、gallery＝圖鑑（名詞、怪物）
export const SUFFIX_KIND: Record<string, 'cards' | 'resources' | 'scoring' | 'gallery'> = {
    Cards: 'cards',
    DevCards: 'cards',
    Resources: 'resources',
    Scoring: 'scoring',
    Terms: 'gallery',
    Monsters: 'gallery',
    Clans: 'gallery',
}
