import type {
  CategoryMode,
  DifficultyLevel,
  ExtraSort,
  MineGroup,
  NumericFilter,
  RatingFilter,
  SortKey,
} from './libraryTypes'

// 首頁圖示列可以個別隱藏的圖示（「屬性」固定顯示，不在這裡，否則關掉就找不到設定）
export const TOOL_ICON_KEYS = ['search', 'sort', 'filter', 'want', 'played', 'board', 'tools'] as const
export type ToolIconKey = (typeof TOOL_ICON_KEYS)[number]

// 首頁圖示列「想玩／已玩」按鈕目前的模式：only＝只看、hide＝隱藏（關掉按鈕後也保留，長按切換）
export type MineMode = 'only' | 'hide'
export type MineModes = { want: MineMode; played: MineMode }

// 主畫面篩選記憶：只存在這支瀏覽器的 localStorage，換裝置不同步
export const FILTERS_STORAGE_KEY = 'boardgame-filters'
const FILTERS_VERSION = 1

export type SavedFilters = {
  selectedCategories: string[]
  // 類型多選：or＝符合任一、and＝同時符合全部（預設 or）
  categoryMode: CategoryMode
  difficultyLevels: DifficultyLevel[]
  groupSize: NumericFilter
  groupSizeMax: NumericFilter
  bestPlayerCount: NumericFilter
  recommendPlayerCount: NumericFilter
  timeLimit: NumericFilter
  ratingFilter: RatingFilter
  groupByMine: boolean
  hiddenGroups: MineGroup[]
  // 只看（可複選）：有勾時只顯示勾到的分類；和「隱藏」勾到同一項會是空白
  onlyGroups: MineGroup[]
  mineModes: MineModes
  sortBy: SortKey
  sortDirection: 'asc' | 'desc'
  // 次要排序（最多 2 層）
  extraSorts: ExtraSort[]
  // 顯示設定（不算篩選條件，清除篩選不會重設）
  showCardInfo: boolean
  // 封面左下角的遊戲類型標籤要不要顯示
  showCategory: boolean
  // 顯示「新加入桌遊」那一排（預設打勾；舊的「只看新遊戲」值已不使用）
  showNew: boolean
  // 首頁圖示列常駐：true＝一直顯示；false＝收進右上角「⋯」按了才展開（沒存過時：電腦常駐、手機收縮）
  pinToolbar: boolean
  // 圖示列裡被隱藏的圖示（空陣列＝全部顯示）
  hiddenToolIcons: ToolIconKey[]
}

export const DEFAULT_FILTERS: SavedFilters = {
  selectedCategories: [],
  categoryMode: 'or',
  difficultyLevels: [],
  groupSize: '',
  groupSizeMax: '',
  bestPlayerCount: '',
  recommendPlayerCount: '',
  timeLimit: '',
  ratingFilter: 'all',
  groupByMine: false,
  hiddenGroups: [],
  onlyGroups: [],
  mineModes: { want: 'only', played: 'only' },
  sortBy: 'rankingEngine',
  sortDirection: 'asc',
  extraSorts: [],
  showCardInfo: true,
  showCategory: true,
  showNew: true,
  pinToolbar: true,
  hiddenToolIcons: [],
}

const SORT_KEYS: SortKey[] = [
  'name',
  'bggScore',
  'bggDifficulty',
  'bggTime',
  'rankingEngine',
  'classicGameRanking',
  'scoreRank',
  'bestPlayers',
  'recommendPlayers',
  'myOverall',
  'myComposite',
]
const MINE_GROUP_VALUES: MineGroup[] = ['want', 'untouched', 'played']
const RATING_VALUES: RatingFilter[] = ['all', 'rated', 'unrated']

function asNumeric(value: unknown): NumericFilter {
  return typeof value === 'number' && Number.isFinite(value) ? value : ''
}

function asBool(value: unknown): boolean {
  return value === true
}

function asStringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : []
}

function loadExtraSorts(value: unknown): ExtraSort[] {
  if (!Array.isArray(value)) return []
  const result: ExtraSort[] = []
  for (const item of value) {
    if (!item || typeof item !== 'object') continue
    const r = item as Record<string, unknown>
    const key = r.key as SortKey
    if (
      !SORT_KEYS.includes(key) ||
      key === 'bestPlayers' ||
      key === 'recommendPlayers' ||
      result.some((x) => x.key === key)
    ) {
      continue
    }
    result.push({ key, direction: r.direction === 'desc' ? 'desc' : 'asc' })
    if (result.length >= 2) break
  }
  return result
}

function defaultPinToolbar(): boolean {
  try {
    return window.matchMedia('(min-width: 761px)').matches
  } catch {
    return true
  }
}

// 讀取失敗、版本不對、欄位不合，都退回預設值，不影響使用
export function loadFilters(): SavedFilters {
  const fallback: SavedFilters = { ...DEFAULT_FILTERS, pinToolbar: defaultPinToolbar() }
  try {
    const text = localStorage.getItem(FILTERS_STORAGE_KEY)
    if (!text) return fallback
    const raw = JSON.parse(text) as Record<string, unknown> | null
    if (!raw || raw.version !== FILTERS_VERSION) return fallback
    const f = raw.filters as Record<string, unknown> | null
    if (!f || typeof f !== 'object') return fallback

    const isMineGroup = (v: string): v is MineGroup =>
      MINE_GROUP_VALUES.includes(v as MineGroup)
    const rawHidden = asStringArray(f.hiddenGroups).filter(isMineGroup)
    const rawOnly = asStringArray(f.onlyGroups).filter(isMineGroup)
    // 舊版的「只看想玩／已玩」是把其他分類都隱藏（含「還沒玩過」）：換算成新的「只看」
    const migrated = rawHidden.includes('untouched') && rawOnly.length === 0
    const onlyGroups: MineGroup[] = migrated
      ? MINE_GROUP_VALUES.filter((g) => !rawHidden.includes(g))
      : rawOnly
    const hiddenGroups: MineGroup[] = migrated
      ? []
      : rawHidden.filter((g) => g !== 'untouched')

    // 沒存過模式時，依目前的勾選推算（只有隱藏、沒有只看＝隱藏模式）
    const rawModes = (
      f.mineModes && typeof f.mineModes === 'object' ? f.mineModes : {}
    ) as Record<string, unknown>
    const modeOf = (value: unknown, group: MineGroup): MineMode =>
      value === 'hide' || value === 'only'
        ? value
        : hiddenGroups.includes(group) && !onlyGroups.includes(group)
          ? 'hide'
          : 'only'
    const mineModes: MineModes = {
      want: modeOf(rawModes.want, 'want'),
      played: modeOf(rawModes.played, 'played'),
    }

    return {
      selectedCategories: asStringArray(f.selectedCategories),
      // 舊資料沒有這個欄位：以前類型一律是「同時符合」，多於一個類型時維持 and，避免結果突然變多
      categoryMode:
        f.categoryMode === 'and' || f.categoryMode === 'or'
          ? f.categoryMode
          : asStringArray(f.selectedCategories).length > 1
            ? 'and'
            : 'or',
      difficultyLevels: (Array.isArray(f.difficultyLevels)
        ? f.difficultyLevels
        : []
      ).filter(
        (v): v is DifficultyLevel =>
          v === 1 || v === 2 || v === 3 || v === 4 || v === 5,
      ),
      groupSize: asNumeric(f.groupSize),
      groupSizeMax: asNumeric(f.groupSizeMax),
      bestPlayerCount: asNumeric(f.bestPlayerCount),
      recommendPlayerCount: asNumeric(f.recommendPlayerCount),
      timeLimit: asNumeric(f.timeLimit),
      ratingFilter: RATING_VALUES.includes(f.ratingFilter as RatingFilter)
        ? (f.ratingFilter as RatingFilter)
        : 'all',
      groupByMine: asBool(f.groupByMine),
      hiddenGroups,
      onlyGroups,
      mineModes,
      sortBy:
        SORT_KEYS.includes(f.sortBy as SortKey) &&
        f.sortBy !== 'bestPlayers' &&
        f.sortBy !== 'recommendPlayers'
          ? (f.sortBy as SortKey)
          : 'rankingEngine',
      sortDirection: f.sortDirection === 'desc' ? 'desc' : 'asc',
      extraSorts: loadExtraSorts(f.extraSorts),
      showCardInfo: f.showCardInfo !== false,
      showCategory: f.showCategory !== false,
      showNew: f.showNew !== false,
      pinToolbar:
        typeof f.pinToolbar === 'boolean' ? f.pinToolbar : fallback.pinToolbar,
      hiddenToolIcons: asStringArray(f.hiddenToolIcons).filter((v): v is ToolIconKey =>
        (TOOL_ICON_KEYS as readonly string[]).includes(v),
      ),
    }
  } catch {
    return fallback
  }
}

export function saveFilters(filters: SavedFilters) {
  try {
    localStorage.setItem(
      FILTERS_STORAGE_KEY,
      JSON.stringify({ version: FILTERS_VERSION, filters }),
    )
  } catch {
    // 儲存失敗也不影響使用
  }
}