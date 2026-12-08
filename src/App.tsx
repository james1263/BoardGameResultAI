import HomeToolbar from './components/HomeToolbar'
import NewArrivals from './components/NewArrivals'
import './styles/board-entry.css'
import {
  lazy,
  startTransition,
  Suspense,
  useCallback,
  useRef,
  useEffect,
  useMemo,
  useState,
  type ChangeEvent,
  type CSSProperties,
} from 'react'
import './App.css'
import {
  boardGames as fallbackGames,
} from './data/boardGames.generated'
import type { MyListMode } from './MyList'
import { useAdminCheck, useIsAdmin } from './lib/useIsAdmin'
import { uploadCover } from './lib/uploadCover'
import { usePersonalCollection } from './lib/usePersonalCollection'
import { useGamePlaySessions, PLAYED_SYNC_EVENT } from './lib/useGamePlaySessions'
import { useGameRatings } from './lib/useGameRatings'
import { useCommunityStats } from './lib/useCommunityStats'
import { useInviteLink } from './lib/useInviteLink'
import { useCheckinLink } from './lib/useCheckinLink'
import { useTodayTask } from './lib/useTodayTask'
import { useSession, useSessionReady } from './lib/useSession'
import { readClubHint, writeClubHint, clearClubHint } from './lib/clubHint'
import { VIP_CHANGED_EVENT, useVip } from './lib/useVip'
import { useGamePeople, useAdminRatings } from './lib/useGamePeople'
import InAppBrowserNotice from './components/InAppBrowserNotice'
import CheckInDialog from './components/CheckInDialog'
import { fetchBoardGames } from './lib/fetchBoardGames'
import { matchesGameSearch } from './lib/gameSearch'
import { getMyOverall, getMyComposite } from './lib/myScores'
import {
  type LibraryGame,
  type SortKey,
  type NumericFilter,
  type ViewMode,
  type MineGroup,
  type DisplayItem,
  type DifficultyLevel,
  type RatingFilter,
  getDifficultyLevel,
  getGroupRange,
  fitsGroupRange,
  VIEW_MODE_STORAGE_KEY,
  loadViewMode,
  NEW_GAME_DAYS,
  MINE_GROUPS,
  MINE_GROUP_LABELS,
  DIFFICULTY_LEVEL_INFO,
  RATING_FILTER_LABELS,
  getMineGroup,
  computeAdminScores,
  isNewUntilActive,
} from './lib/libraryTypes'
import { getPlayerSortValue, compareNullableNumbers } from './lib/gameFormat'
import CoverImage from './components/CoverImage'
import TopBar, { type NavPage } from './components/TopBar'
import { useBackClose } from './lib/useBackClose'
import {
  loadFilters,
  saveFilters,
  type MineModes,
  type ToolIconKey,
} from './lib/filterStorage'
import {
  isSortKeyAllowed,
  matchesCategories,
  type CategoryMode,
  type ExtraSort,
} from './lib/libraryTypes'
import FilterDrawer from './components/FilterDrawer'
import {
  LIST_COLUMN_LABELS,
  LIST_COLUMN_WIDTHS,
  LIST_COLUMN_KEYS,
  type ListColumnKey,
} from './lib/listColumns'
import FilterTags, { type FilterTag } from './components/FilterTags'
import GameCard from './components/GameCard'
import MergeDialog from './components/MergeDialog'
import PersonalToast from './components/PersonalToast'
import TrashSection from './components/TrashSection'
import BackToTop from './components/BackToTop'
import { useTrashActions } from './lib/useTrashActions'
import { updateDescription } from './lib/saveDescription'
import PostGatheringNotes from './components/PostGatheringNotes'
import ThemeHint from './components/ThemeHint'
import GameTools, { ToolsButton, type ToolChoice, type ToolView } from './components/GameTools'
import ToolRoomJoin from './components/ToolRoomJoin'
import NewTagAdmin from './components/NewTagAdmin'
import { usePlannedUnseen } from './lib/usePlannedUnseen'
import { useLoyaltyAlerts } from './lib/useLoyaltyAlerts'
import { useGameInvites } from './lib/useGameInvites'
import { useTodayJoined } from './lib/useTodayJoined'
import { useUpcomingGatherings } from './lib/usePlannedGatherings'
import GameInviteDialog from './components/GameInviteDialog'
import { useNotesUnseen } from './lib/useNotesUnseen'
import './styles/ui-kit.css'
import './styles/dark-theme-all.css'
import './styles/fonts.css'

// 新遊戲置頂：上架 15 天內，而且還沒有排名（Ranking engine 空白或不是整數，例如 .5 結尾）
// 兩個條件任一個先結束，就不再置頂
const PIN_DAYS = 15

const SEEN_NEW_KEY = 'boardgame-seen-new'

function loadSeenNew(): Set<string> {
  try {
    const raw = localStorage.getItem(SEEN_NEW_KEY)
    const list: unknown = raw ? JSON.parse(raw) : []
    return new Set(
      Array.isArray(list)
        ? list.filter((item): item is string => typeof item === 'string')
        : [],
    )
  } catch {
    return new Set()
  }
}

function saveSeenNew(names: Set<string>) {
  try {
    localStorage.setItem(SEEN_NEW_KEY, JSON.stringify(Array.from(names)))
  } catch {
    // 存不了就算了
  }
}

// 新遊戲置頂：上架 15 天內、還沒有排名，而且這個瀏覽器還沒看過
function isPinnedGame(
  game: LibraryGame,
  nowMs: number,
  seenNew: Set<string>,
): boolean {
  if (seenNew.has(game.bggName)) return false
  if (!game.createdAt) return false
  const age = nowMs - new Date(game.createdAt).getTime()
  if (age >= PIN_DAYS * 24 * 60 * 60 * 1000) return false
  if (game.newOverride === false) return false
  const hasRank =
    game.rankingEngine != null && Number.isInteger(game.rankingEngine)
  return !hasRank
}

function Library({
  allGames,
  onGamesChange,
}: {
  allGames: LibraryGame[]
  onGamesChange: (updater: (games: LibraryGame[]) => LibraryGame[]) => void
}) {
  const boardGames = useMemo(
    () => allGames.filter((game) => !game.removedAt),
    [allGames],
  )
  const trashedGames = useMemo(
    () => allGames.filter((game) => game.removedAt),
    [allGames],
  )
  const trash = useTrashActions(allGames, onGamesChange)
  const adminScores = useMemo(() => computeAdminScores(boardGames), [boardGames])
  // 「僅供參考」的遊戲只留在桌遊收藏：想玩、已玩、評分與所有統計都不含它們（管理者分數的排名仍用完整清單）
  const statGames = useMemo(
    () => boardGames.filter((game) => !game.referenceOnly),
    [boardGames],
  )
  const [searchText, setSearchText] = useState('')
  const [selectedGame, setSelectedGame] = useState<LibraryGame | null>(null)
  const [selectedTab, setSelectedTab] = useState<'overview' | 'ratings' | 'discussion' | 'history' | 'mine' | 'rules'>('overview')
  const isAdmin = useIsAdmin()
  const { checked: adminChecked } = useAdminCheck()
  const personal = usePersonalCollection()
  const playSessions = useGamePlaySessions()
  const ratings = useGameRatings()
  const session = useSession()
  const canFilterByRating = !!session && ratings.status === 'ready'
  const communityStats = useCommunityStats()
  const todayTask = useTodayTask(ratings)
  const vip = useVip()
  const countsMe = vip.isVip || isAdmin

  // 卡片上打勾時，同步調整畫面上的想玩／已玩人數（只有 VIP／管理者的紀錄才計入）
  const { adjust: adjustCommunity } = communityStats
  const personalWithStats = useMemo(
    () => ({
      ...personal,
      updateEntry: (
        bggName: string,
        changes: Parameters<typeof personal.updateEntry>[1],
        options?: Parameters<typeof personal.updateEntry>[2],
      ) => {
        const before = personal.getEntry(bggName)
        personal.updateEntry(bggName, changes, options)
        if (!countsMe || !personal.isLoggedIn || personal.status !== 'ready') return
        const wantAfter = changes.wantToPlay ?? before.wantToPlay
        const playedAfter = changes.played ?? before.played
        adjustCommunity(
          bggName,
          (wantAfter ? 1 : 0) - (before.wantToPlay ? 1 : 0),
          (playedAfter ? 1 : 0) - (before.played ? 1 : 0),
        )
      },
    }),
    [personal, countsMe, adjustCommunity],
  )
  const people = useGamePeople(vip.isVip)
  const adminRatings = useAdminRatings(isAdmin)
  // 還沒看過的新預計聚會數（只有 VIP；顯示在導覽列「集點卡」與集點卡頁的「近期聚會」分頁）
  const planned = usePlannedUnseen(session?.user?.id ?? null, vip.isVip && !isAdmin)
  // 新加入的聚會、被移除的指定遊戲（也算在導覽列「集點聚會」的數字裡）
  const loyaltyAlerts = useLoyaltyAlerts(session?.user?.id ?? null, vip.isVip && !isAdmin)
  // 管理者把我加進某款遊戲的邀請：打開網頁或切回網頁時跳出提示，沒按「加入」前導覽列「聚會」一直算數字
  const gameInvites = useGameInvites(session?.user?.id ?? null, vip.isVip && !isAdmin)
  const invitePrompt = gameInvites.prompt
  // 導覽列「聚會」：數字＝未來聚會場數 N（不含取消的）；今天被加進聚會、被邀請加入遊戲或有新異動時，整顆變紅提醒去點
  const upcomingList = useUpcomingGatherings(vip.isVip && !isAdmin)
  const upcomingCount = upcomingList.rows.filter((row) => row.status !== 'cancelled').length
  const todayJoinedCount = useTodayJoined(session?.user?.id ?? null, vip.isVip && !isAdmin)
  const loyaltyHot = todayJoinedCount > 0 || loyaltyAlerts.count > 0 || gameInvites.pendingCount > 0
  // 新留言數：只顯示在集點聚會頁「留言板」分頁上，不計入導覽列紅點
  const notesUnseen = useNotesUnseen(session?.user?.id ?? null, vip.isVip || isAdmin)
  const boardBadge =
    notesUnseen.count > 99 ? '99+' : notesUnseen.count > 0 ? String(notesUnseen.count) : ''
  // 導覽列「俱樂部」的數字：想玩＋已玩的款數（跟「我的統計」那一列同一個算法）
  const clubCount = useMemo(() => {
    let total = 0
    for (const game of statGames) {
      const entry = personal.entries[game.bggName]
      if (entry?.wantToPlay) total += 1
      if (entry?.played) total += 1
    }
    return total
  }, [statGames, personal.entries])
  // 導覽列的頁面一次只開一個：點另一顆直接取代，再點同一顆回到那一項的第一層（要離開用返回鍵、✕ 或「桌遊收藏」）
  const [activePage, setActivePage] = useState<NavPage | null>(null)
  const [myListMode, setMyListMode] = useState<MyListMode>('list')
  // 從遊戲視窗跳到俱樂部「我的場次」的指定聚會（用完會在導覽時清掉）
  const [jumpGatheringId, setJumpGatheringId] = useState<string | null>(null)
  // 從遊戲視窗「前往我的評分」跳到俱樂部的我的評分頁
  const [jumpRatings, setJumpRatings] = useState<string | null>(null)
  // 從遊戲視窗「前往留言板／我的心得」跳到俱樂部對應子畫面（並帶入那款遊戲）
  const [jumpView, setJumpView] = useState<{ view: 'board' | 'notes' | 'stats'; bggName: string | null; write?: boolean } | null>(null)
  // 從報到、集點卡連結、「去評分」進來：直接打開俱樂部裡的集點卡
  const [jumpCard, setJumpCard] = useState(false)
  // 管理者建立聚會後選「進入房間」：俱樂部開好後自動打開這場的房間視窗
  const [jumpRoomId, setJumpRoomId] = useState<string | null>(null)
  useEffect(() => {
    function handleOpenRoom(event: Event) {
      const id = (event as CustomEvent<{ gatheringId?: string }>).detail?.gatheringId
      if (!id) return
      setWriteFromBoard(false)
      setReturnGame(null)
      setSelectedGame(null)
      setIsFilterOpen(false)
      setJumpCard(false)
      setJumpGatheringId(null)
      setJumpRatings(null)
      setJumpView(null)
      setInviteFocus(null)
      setInviteKey((count) => count + 1)
      setMyListMode('list')
      setJumpRoomId(id)
      setActivePage('mylist')
    }
    window.addEventListener('boardgame-open-room', handleOpenRoom)
    return () => window.removeEventListener('boardgame-open-room', handleOpenRoom)
  }, [])
  // 從「聚會」的留言板按「發表留言」進寫心得畫面：按 ✕ 或返回要回到留言板，不是俱樂部
  const [writeFromBoard, setWriteFromBoard] = useState(false)
  // 從遊戲詳細資料按「寫心得／留言」「前往我的評分」跳走：按 ✕ 或返回要回到那款遊戲的詳細資料
  const [returnGame, setReturnGame] = useState<{ bggName: string; tab: 'discussion' | 'ratings' } | null>(null)
  // 聚會報到後評分：遊戲視窗要顯示完整評分表單（集點必填）
  const [ratingFromCheckin, setRatingFromCheckin] = useState(false)
  const isMyListOpen = activePage === 'mylist' || activePage === 'loyalty'
  const isLeaderboardOpen = activePage === 'leaderboard'
  const isRulesOpen = activePage === 'rules'
  const leaderboardEver = useEverTrue(isLeaderboardOpen)
  // 俱樂部數字（VIP）：本月點數 ＋ 2 × 手上的免費券（月底點數歸零、券不會）
  const clubPoints =
    vip.isVip && !isAdmin && todayTask.summary
      ? todayTask.summary.monthPoints + 2 * todayTask.summary.availableVouchers
      : null
  // 導覽列俱樂部數字防閃爍：資料回來前先用上次的值（只當提示，查回來就覆寫）
  const sessionReady = useSessionReady()
  const hintUserId = session?.user?.id ?? null
  const [clubHint] = useState(readClubHint)
  const hintUsable = clubHint !== null && (!sessionReady || clubHint.userId === hintUserId)
  const countLoaded = personal.isLoggedIn && personal.status === 'ready'
  const clubCountShown = countLoaded ? clubCount : hintUsable ? (clubHint.count ?? clubCount) : clubCount
  const clubPointsShown =
    clubPoints !== null
      ? clubPoints
      : hintUsable && vip.isVip && !isAdmin
        ? clubHint.points
        : null
  useEffect(() => {
    if (!sessionReady) return
    if (!hintUserId) {
      clearClubHint()
      return
    }
    const prev = readClubHint()
    const same = prev?.userId === hintUserId
    writeClubHint({
      userId: hintUserId,
      count: countLoaded ? clubCount : same ? prev.count : null,
      points: clubPoints !== null ? clubPoints : same ? prev.points : null,
    })
  }, [sessionReady, hintUserId, countLoaded, clubCount, clubPoints])
  // 關掉頁面或遊戲視窗後重讀集點資料，導覽列數字才會跟上剛得到的點數
  const reloadTask = todayTask.reload
  const taskReloadReady = useRef(false)
  const gameClosed = selectedGame === null
  useEffect(() => {
    if (!taskReloadReady.current) {
      taskReloadReady.current = true
      return
    }
    // 打開視窗時不重讀；關閉後等一下再讀，避免卡住關閉動畫與捲動
    if (!gameClosed) return
    const timer = window.setTimeout(reloadTask, 1500)
    return () => window.clearTimeout(timer)
  }, [activePage, gameClosed, reloadTask])
  // 管理者傳的集點卡連結：登入後自動打開自己的集點卡
  const {
    pending: invitePending,
    focusDate: inviteDate,
    isLoggedIn: inviteLoggedIn,
    consume: consumeInvite,
    login: inviteLogin,
  } = useInviteLink()
  const [inviteKey, setInviteKey] = useState(0)
  // 再點同一顆導覽項要回到那一項的第一層：這三個 key 加 1，該頁面就重新開始（俱樂部、聚會用上面的 inviteKey）
  const [leaderKey, setLeaderKey] = useState(0)
  const [rulesKey, setRulesKey] = useState(0)
  const [adminKey, setAdminKey] = useState(0)
  const [inviteFocus, setInviteFocus] = useState<string | null>(null)

  useEffect(() => {
    if (!invitePending || !inviteLoggedIn) return
    setInviteFocus(inviteDate)
    setInviteKey((count) => count + 1)
    setMyListMode('list')
    setJumpCard(true)
    setActivePage('mylist')
    consumeInvite()
  }, [invitePending, inviteLoggedIn, inviteDate, consumeInvite])

  // 管理者傳的報到連結：登入後按「我來了」就列入出席名單
  const {
    token: checkinToken,
    isLoggedIn: checkinLoggedIn,
    clear: clearCheckin,
    login: checkinLogin,
  } = useCheckinLink()

  // 報到完成：直接打開聚會視窗（導覽列「聚會」）並自動開這一場的房間，不再先評分、不再去集點卡
  function handleCheckedIn(gatheringId: string | null) {
    clearCheckin()
    setInviteFocus(null)
    setInviteKey((count) => count + 1)
    setJumpCard(false)
    setJumpRoomId(gatheringId)
    setMyListMode('loyalty')
    setActivePage('loyalty')
  }
  const hadCheckinRef = useRef(false)
  useEffect(() => {
    if (checkinToken) {
      hadCheckinRef.current = true
      return
    }
    if (hadCheckinRef.current) {
      hadCheckinRef.current = false
      window.dispatchEvent(new Event(VIP_CHANGED_EVENT))
    }
  }, [checkinToken])
  // 剛評完分的遊戲自動算「已玩」（資料庫已先標好，這裡讓畫面即時更新）
  const ratedBeforeRef = useRef<Set<string> | null>(null)
  useEffect(() => {
    if (ratings.status !== 'ready') {
      ratedBeforeRef.current = null
      return
    }
    const rated = new Set(
      boardGames
        .filter((game) => ratings.getMine(game.bggName) !== null)
        .map((game) => game.bggName),
    )
    const before = ratedBeforeRef.current
    ratedBeforeRef.current = rated
    if (before === null || personal.status !== 'ready') return
    // 只重讀資料庫的結果，不自己寫「已玩」（測試場的評分資料庫刻意不標已玩）
    const fresh: string[] = []
    for (const name of rated) {
      if (!before.has(name) && !personal.getEntry(name).played) fresh.push(name)
    }
    if (fresh.length > 0) void personal.refreshEntries(fresh)
  }, [
    ratings.status,
    ratings.getMine,
    boardGames,
    personal.status,
    personal.getEntry,
    personal.refreshEntries,
  ])

  // 系統自動替我記了已玩（評分得點、管理者建立聚會）：畫面上的「已玩」打勾同步
  useEffect(() => {
    function handlePlayedSync(event: Event) {
      const games = (event as CustomEvent<{ games?: string[] }>).detail?.games ?? []
      if (personal.status !== 'ready') return
      const fresh = games.filter((name) => !personal.getEntry(name).played)
      if (fresh.length > 0) void personal.refreshEntries(fresh)
    }
    window.addEventListener(PLAYED_SYNC_EVENT, handlePlayedSync)
    return () => window.removeEventListener(PLAYED_SYNC_EVENT, handlePlayedSync)
  }, [personal.status, personal.getEntry, personal.refreshEntries])

  // 頂端導覽「聚會」：未來聚會、留言板兩個分頁
  function openGatherings() {
    setInviteFocus(null)
    setInviteKey((count) => count + 1)
    setJumpCard(false)
    setMyListMode('loyalty')
    setActivePage('loyalty')
  }

  // 打開俱樂部裡的集點卡（報到完成、集點卡連結、「去評分」）
  function openMyLoyalty() {
    setInviteFocus(null)
    setInviteKey((count) => count + 1)
    setMyListMode('list')
    setJumpCard(true)
    setActivePage('mylist')
  }

  // 底部／頂端導覽：點另一顆直接取代目前的頁面，再點同一顆＝關閉
  function goHome() {
    setJumpRoomId(null)
    setJumpCard(false)
    setJumpGatheringId(null)
    setJumpRatings(null)
    setJumpView(null)
    setSelectedGame(null)
    setIsFilterOpen(false)
    setActivePage(null)
  }

  // 遊戲視窗「各場次的私人心得」→ 直接打開俱樂部裡那場聚會的詳情
  function openGatheringFromGame(gatheringId: string) {
    setSelectedGame(null)
    setSelectedTab('overview')
    setIsFilterOpen(false)
    setInviteFocus(null)
    setInviteKey((count) => count + 1)
    setMyListMode('list')
    setJumpCard(false)
    setJumpView(null)
    setJumpGatheringId(gatheringId)
    setActivePage('mylist')
  }

  // 遊戲視窗「前往我的評分」→ 關掉遊戲視窗，打開俱樂部的我的評分頁
  function openMyRatingsFromGame(bggName: string) {
    setWriteFromBoard(false)
    setReturnGame({ bggName, tab: 'ratings' })
    setSelectedGame(null)
    setSelectedTab('overview')
    setRatingFromCheckin(false)
    setIsFilterOpen(false)
    setInviteFocus(null)
    setInviteKey((count) => count + 1)
    setMyListMode('list')
    setJumpCard(false)
    setJumpGatheringId(null)
    setJumpView(null)
    setJumpRatings(bggName)
    setActivePage('mylist')
  }

  // 遊戲視窗「寫心得／留言」、留言板「發表留言」→ 開在俱樂部「我的心得」的寫作畫面（bggName 有值就帶入那款遊戲）
  function openWriteNotes(bggName: string | null, from?: 'board' | 'game') {
    setWriteFromBoard(from === 'board')
    setReturnGame(from === 'game' && bggName ? { bggName, tab: 'discussion' } : null)
    setSelectedGame(null)
    setSelectedTab('overview')
    setRatingFromCheckin(false)
    setIsFilterOpen(false)
    setInviteFocus(null)
    setInviteKey((count) => count + 1)
    setMyListMode('list')
    setJumpCard(false)
    setJumpGatheringId(null)
    setJumpRatings(null)
    setJumpView({ view: 'notes', bggName, write: true })
    setActivePage('mylist')
  }

  // 寫完心得／留言按 ✕：回到留言板
  function returnToBoard() {
    openAllDiscussions()
  }

  // 首頁「留言板」入口：直接開俱樂部裡的留言板畫面（管理者、VIP 都能進）
  function openAllDiscussions() {
    setWriteFromBoard(false)
    setReturnGame(null)
    setSelectedGame(null)
    setSelectedTab('overview')
    setRatingFromCheckin(false)
    setIsFilterOpen(false)
    setInviteFocus(null)
    setInviteKey((count) => count + 1)
    setMyListMode('list')
    setJumpCard(false)
    setJumpGatheringId(null)
    setJumpRatings(null)
    setJumpView({ view: 'board', bggName: null })
    setActivePage('mylist')
  }
  // 從遊戲詳細資料跳出去之後按 ✕：回到那款遊戲的詳細資料（討論或評分分頁）
  function returnToGame() {
    const target = returnGame
    setReturnGame(null)
    setActivePage(null)
    if (!target) return
    const game = statGames.find((item) => item.bggName === target.bggName)
    if (!game) return
    setCoverMessage('')
    setSelectedTab(target.tab)
    setSelectedGame(game)
  }

  // 導覽列切換：點下去先有反應，重畫排在後面（手機快速連點才不會卡）
  function goPage(page: NavPage) {
    startTransition(() => goPageNow(page))
  }

  function goPageNow(page: NavPage) {
    setJumpRoomId(null)
    setWriteFromBoard(false)
    setReturnGame(null)
    // 點導覽時，先關掉開著的詳細視窗與進階篩選，避免視窗疊在一起
    setJumpCard(false)
    setJumpGatheringId(null)
    setJumpRatings(null)
    setJumpView(null)
    setSelectedGame(null)
    setIsFilterOpen(false)
    // 〔使用者決定 2026-12-08〕再點同一顆導覽項＝回到那一項的第一層，不是關掉頁面跳去桌遊收藏
    if (activePage === page) {
      if (page === 'loyalty') openGatherings()
      else if (page === 'mylist') {
        setInviteFocus(null)
        setInviteKey((count) => count + 1)
        setMyListMode('list')
      } else if (page === 'leaderboard') setLeaderKey((count) => count + 1)
      else if (page === 'rules') setRulesKey((count) => count + 1)
      else setAdminKey((count) => count + 1)
      return
    }
    if (page === 'loyalty') {
      openGatherings()
      return
    }
    if (page === 'mylist') {
      setInviteFocus(null)
      setInviteKey((count) => count + 1)
      setMyListMode('list')
    }
    setActivePage(page)
  }
  const [nowMs] = useState(() => Date.now())
  // 這次開啟網站「以前」就看過的新遊戲（這次的畫面不會變，下次開才生效）
  const [seenNew] = useState(loadSeenNew)

  // 停留 10 秒後，把目前的新遊戲記成「看過了」
  useEffect(() => {
    const fresh = boardGames.filter(
      (game) =>
        game.createdAt &&
        nowMs - new Date(game.createdAt).getTime() <
        NEW_GAME_DAYS * 24 * 60 * 60 * 1000 &&
        !seenNew.has(game.bggName),
    )
    if (fresh.length === 0) return
    const timer = window.setTimeout(() => {
      const next = new Set(seenNew)
      fresh.forEach((game) => next.add(game.bggName))
      saveSeenNew(next)
    }, 10000)
    return () => window.clearTimeout(timer)
  }, [boardGames, nowMs, seenNew])

  function isNewGame(game: LibraryGame): boolean {
    // 強制 NEW 30 天：還沒到期一律顯示，不受 seenNew 影響
    if (isNewUntilActive(game.newUntil, nowMs)) return true
    if (game.newOverride === true) return true
    if (game.newOverride === false) return false
    if (!game.createdAt) return false
    if (seenNew.has(game.bggName)) return false
    const age = nowMs - new Date(game.createdAt).getTime()
    return age < NEW_GAME_DAYS * 24 * 60 * 60 * 1000
  }
  const [coverVersions, setCoverVersions] = useState<Record<string, number>>({})
  const [isUploadingCover, setIsUploadingCover] = useState(false)
  const [coverMessage, setCoverMessage] = useState('')

  function openGame(game: LibraryGame) {
    setCoverMessage('')
    setSelectedGame(game)
  }

  async function handleCoverUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file || !selectedGame) return

    const slug = selectedGame.coverSlug
    setCoverMessage('')
    setIsUploadingCover(true)

    try {
      await uploadCover(slug, file)
      setCoverVersions((current) => ({ ...current, [slug]: Date.now() }))
      setCoverMessage('封面已更新。')
    } catch (error) {
      setCoverMessage(error instanceof Error ? error.message : '上傳失敗')
    } finally {
      setIsUploadingCover(false)
    }
  }

  // 上次的篩選設定（存在這支瀏覽器，開網站時還原；搜尋文字不存）
  const [saved] = useState(loadFilters)
  const [showCardInfo, setShowCardInfo] = useState<boolean>(saved.showCardInfo)
  const [showCategory, setShowCategory] = useState<boolean>(saved.showCategory)

  const [selectedCategories, setSelectedCategories] = useState<string[]>(() =>
    // 類型若已不存在（例如 CSV 改過），就略過，避免一開啟就一片空白
    saved.selectedCategories.filter((category) =>
      boardGames.some((game) => game.category.includes(category)),
    ),
  )
  const [categoryMode, setCategoryMode] = useState<CategoryMode>(
    saved.categoryMode,
  )
  const [difficultyLevels, setDifficultyLevels] = useState<DifficultyLevel[]>(
    saved.difficultyLevels,
  )
  const [groupSize, setGroupSize] = useState<NumericFilter>(saved.groupSize)
  const [groupSizeMax, setGroupSizeMax] = useState<NumericFilter>(
    saved.groupSizeMax,
  )
  const [bestPlayerCount, setBestPlayerCount] = useState<NumericFilter>(
    saved.bestPlayerCount,
  )
  const [recommendPlayerCount, setRecommendPlayerCount] =
    useState<NumericFilter>(saved.recommendPlayerCount)
  const [timeLimit, setTimeLimit] = useState<NumericFilter>(saved.timeLimit)
  const [showNew, setShowNew] = useState(saved.showNew)
  // 首頁圖示列：常駐（屬性面板設定、存在這支瀏覽器）；沒常駐時由右上角「⋯」展開／收回
  const [pinToolbar, setPinToolbar] = useState(saved.pinToolbar)
  const [toolbarOpen, setToolbarOpen] = useState(false)
  // 「⋯」展開的圖示列捲動時固定在畫面上方；若上方導覽列本身固定在頂端，就停在它下面
  const [heroStickTop, setHeroStickTop] = useState(0)
  useEffect(() => {
    if (!toolbarOpen || pinToolbar) return
    const measure = () => {
      const bar = document.querySelector('main')?.previousElementSibling as HTMLElement | null
      if (!bar) return setHeroStickTop(0)
      const pos = window.getComputedStyle(bar).position
      const rect = bar.getBoundingClientRect()
      const onTop = (pos === 'sticky' || pos === 'fixed') && rect.top < window.innerHeight / 2
      setHeroStickTop(onTop ? Math.round(rect.height) : 0)
    }
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [toolbarOpen, pinToolbar])
  // 登入與身分確定前，圖示列照上次的樣子先畫（不留空白、也不會一顆一顆冒出來）；確定後用真正的值並更新提示
  const toolbarReady = sessionReady && (!session || (vip.checked && adminChecked))
  const [toolbarHint] = useState(readToolbarHint)
  const toolbarBoard = vip.isVip || isAdmin
  useEffect(() => {
    if (!toolbarReady) return
    writeToolbarHint(session ? { userId: session.user.id, board: toolbarBoard } : null)
  }, [toolbarReady, session, toolbarBoard])
  const toolbarHasSession = toolbarReady ? !!session : toolbarHint !== null
  const toolbarShowBoard = toolbarReady ? toolbarBoard : toolbarHint !== null && toolbarHint.board
  // 圖示列裡被隱藏的圖示（屬性面板設定）
  const [hiddenToolIcons, setHiddenToolIcons] = useState<ToolIconKey[]>(saved.hiddenToolIcons)

  const [ratingFilter, setRatingFilter] = useState<RatingFilter>(
    saved.ratingFilter,
  )
  // 登出或評分還沒讀完時，評分狀態篩選不生效
  const ratingFilterActive = ratingFilter !== 'all' && canFilterByRating

  const [sortBy, setSortBy] = useState<SortKey>(saved.sortBy)
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>(
    saved.sortDirection,
  )
  // 實際生效的排序：不屬於這個身分的選項（管理者專用／使用者專用）一律退回預設
  const adminOnlySort = sortBy === 'classicGameRanking' || sortBy === 'scoreRank'
  const myOnlySort = sortBy === 'myOverall' || sortBy === 'myComposite'
  const effectiveSortBy: SortKey = isAdmin
    ? myOnlySort
      ? 'rankingEngine'
      : sortBy
    : adminOnlySort || (myOnlySort && !session)
      ? 'rankingEngine'
      : sortBy
  // 選到「我的整體分數／我的綜合評分」時自動換成這個方向（想改成高分在前就把 'asc' 改成 'desc'）
  const MY_SCORE_DIRECTION: 'asc' | 'desc' = 'asc'
  const handleSetSortBy = (value: SortKey) => {
    setSortBy(value)
    if (value === 'myOverall' || value === 'myComposite') {
      setSortDirection(MY_SCORE_DIRECTION)
    }
  }
  // 次要排序：第一層相同時才看；不屬於這個身分的、或和第一層重複的不生效
  const [extraSorts, setExtraSorts] = useState<ExtraSort[]>(saved.extraSorts)
  const hasSession = !!session
  const effectiveExtraSorts = useMemo(
    () =>
      extraSorts.filter(
        (s) =>
          s.key !== effectiveSortBy &&
          isSortKeyAllowed(s.key, isAdmin, hasSession),
      ),
    [extraSorts, effectiveSortBy, isAdmin, hasSession],
  )
  const [isFilterOpen, setIsFilterOpen] = useState(false)
  // 手機返回鍵／iPhone 右滑：導覽頁面或進階篩選開著時，先關視窗，不要退回上一個網頁（例如登入頁）
  useBackClose(() => {
    setActivePage(null)
    setIsFilterOpen(false)
  }, activePage !== null || isFilterOpen)
  // 「今天玩什麼？」推薦視窗；開了導覽頁面就自動關掉
  const [pickerOpen, setPickerOpen] = useState(false)
  const pickerEver = useEverTrue(pickerOpen)
  // 挑三款是從小工具九格點進來的：按 ✕ 要回到小工具九格
  const pickerFromTools = useRef(false)
  const [toolsView, setToolsView] = useState<ToolView | null>(null)
  function handleToolsChoice(choice: ToolChoice) {
    if (choice === 'picker') setPickerOpen(true)
    else setToolsView(choice)
  }
  useEffect(() => {
    if (activePage !== null) {
      pickerFromTools.current = false
      setPickerOpen(false)
      setToolsView(null)
    }
  }, [activePage])
  const [groupByMine, setGroupByMine] = useState(saved.groupByMine)
  const [hiddenGroups, setHiddenGroups] = useState<MineGroup[]>(
    saved.hiddenGroups,
  )
  const [onlyGroups, setOnlyGroups] = useState<MineGroup[]>(saved.onlyGroups)
  const [mineModes, setMineModes] = useState<MineModes>(saved.mineModes)

  // 篩選或排序一改就存起來（清除篩選、重設排序也會存成預設值）
  useEffect(() => {
    saveFilters({
      selectedCategories,
      categoryMode,
      difficultyLevels,
      groupSize,
      groupSizeMax,
      bestPlayerCount,
      recommendPlayerCount,
      timeLimit,
      ratingFilter,
      groupByMine,
      hiddenGroups,
      onlyGroups,
      mineModes,
      sortBy,
      sortDirection,
      extraSorts,
      showCardInfo,
      showCategory,
      showNew,
      pinToolbar,
      hiddenToolIcons,
    })
  }, [
    selectedCategories,
    categoryMode,
    difficultyLevels,
    groupSize,
    groupSizeMax,
    bestPlayerCount,
    recommendPlayerCount,
    timeLimit,
    ratingFilter,
    groupByMine,
    hiddenGroups,
    onlyGroups,
    mineModes,
    sortBy,
    sortDirection,
    extraSorts,
    showCardInfo,
    showCategory,
    showNew,
    pinToolbar,
    hiddenToolIcons,
  ])

  const [viewMode, setViewMode] = useState<ViewMode>(loadViewMode)

  // 清單欄位固定全部顯示、照預設順序（欄位設定介面已拿掉）
  const visibleListColumns: ListColumnKey[] = [...LIST_COLUMN_KEYS]
  const listGridStyle = {
    '--lv-cols': `48px minmax(0, 1fr) ${visibleListColumns
      .map((key) => LIST_COLUMN_WIDTHS[key])
      .join(' ')}${visibleListColumns.length > 0 ? ' ' : ''}${isAdmin ? '116px ' : ''}72px`,
    ...Object.fromEntries(
      LIST_COLUMN_KEYS.map((key, index) => [`--o-${key}`, index + 1]),
    ),
  } as CSSProperties

  function changeViewMode(mode: ViewMode) {
    setViewMode(mode)
    try {
      localStorage.setItem(VIEW_MODE_STORAGE_KEY, mode)
    } catch {
      // 儲存失敗也不影響使用
    }
  }

  // 「我們有幾個人」下拉選單：從所有遊戲的人數下限到上限（最多 12 人）
  const groupSizes = useMemo(() => {
    const mins = boardGames
      .map((game) => game.minPlayers)
      .filter((value): value is number => value != null)
    const maxs = boardGames
      .map((game) => game.maxPlayers)
      .filter((value): value is number => value != null)
    if (mins.length === 0 || maxs.length === 0) return []
    const low = Math.min(...mins)
    const high = Math.min(Math.max(...maxs), 12)
    if (high < low) return []
    return Array.from({ length: high - low + 1 }, (_, index) => low + index)
  }, [boardGames])

  const playerCounts = useMemo(
    () =>
      Array.from(
        new Set(
          boardGames.flatMap((game) => [
            ...game.bestPlayers,
            ...game.recommendPlayers,
          ]),
        ),
      ).sort((a, b) => a - b),
    [boardGames],
  )
  const groupRange = useMemo(
    () => getGroupRange(groupSize, groupSizeMax),
    [groupSize, groupSizeMax],
  )

  const filteredGames = useMemo(() => {
    const search = searchText.trim().toLocaleLowerCase()

    const filtered = boardGames.filter((game) => {
      if (search && !matchesGameSearch(game, search)) {
        return false
      }

      // 多選類型：依 categoryMode，任一（or）或同時符合全部（and）。
      if (
        !matchesCategories(game.category, selectedCategories, categoryMode)
      ) {
        return false
      }

      if (difficultyLevels.length > 0) {
        const level = getDifficultyLevel(game.bggDifficulty)
        if (level === null || !difficultyLevels.includes(level)) return false
      }

      if (!fitsGroupRange(game, groupRange)) {
        return false
      }

      if (
        bestPlayerCount !== '' &&
        !game.bestPlayers.includes(bestPlayerCount)
      ) {
        return false
      }

      if (
        recommendPlayerCount !== '' &&
        !game.recommendPlayers.includes(recommendPlayerCount)
      ) {
        return false
      }

      if (
        timeLimit !== '' &&
        (game.bggTime == null || game.bggTime > timeLimit)
      ) {
        return false
      }

      if (ratingFilterActive) {
        const rated = ratings.getMine(game.bggName) !== null
        if (ratingFilter === 'rated' ? !rated : rated) return false
      }

      return true
    })

    type SortItem = (typeof boardGames)[number]
    const compareBy = (
      key: SortKey,
      dir: 'asc' | 'desc',
      a: SortItem,
      b: SortItem,
    ): number => {
      const direction = dir === 'asc' ? 1 : -1
      if (key === 'name') {
        return a.name.localeCompare(b.name, 'zh-Hant') * direction
      }

      let aValue: number | null
      let bValue: number | null

      switch (key) {
        case 'bggScore':
          aValue = a.bggScore
          bValue = b.bggScore
          break
        case 'bggDifficulty':
          aValue = a.bggDifficulty
          bValue = b.bggDifficulty
          break
        case 'bggTime':
          aValue = a.bggTime
          bValue = b.bggTime
          break
        case 'bestPlayers':
          aValue = getPlayerSortValue(a.bestPlayers)
          bValue = getPlayerSortValue(b.bestPlayers)
          break
        case 'recommendPlayers':
          aValue = getPlayerSortValue(a.recommendPlayers)
          bValue = getPlayerSortValue(b.recommendPlayers)
          break
        case 'classicGameRanking':
          aValue = a.classicGameRanking
          bValue = b.classicGameRanking
          break

        case 'scoreRank':
          aValue = a.scoreRank
          bValue = b.scoreRank
          break
        case 'myOverall':
          aValue = getMyOverall(ratings.getMine(a.bggName))
          bValue = getMyOverall(ratings.getMine(b.bggName))
          break
        case 'myComposite':
          aValue = getMyComposite(ratings.getMine(a.bggName))
          bValue = getMyComposite(ratings.getMine(b.bggName))
          break
        case 'rankingEngine':
        default:
          aValue = a.rankingEngine
          bValue = b.rankingEngine
          break
      }

      return compareNullableNumbers(aValue, bValue, direction)
    }

    const levels = [
      { key: effectiveSortBy, direction: sortDirection },
      ...effectiveExtraSorts,
    ]
    const sorted = filtered.sort((a, b) => {
      for (const level of levels) {
        const result = compareBy(level.key, level.direction, a, b)
        if (result !== 0) return result
      }
      return 0
    })

    // 置頂的新遊戲放最前面（任何排序都一樣），其餘維持原排序
    return [
      ...sorted.filter((game) => isPinnedGame(game, nowMs, seenNew)),
      ...sorted.filter((game) => !isPinnedGame(game, nowMs, seenNew)),
    ]
  }, [
    searchText,
    selectedCategories,
    categoryMode,
    difficultyLevels,
    groupRange,
    bestPlayerCount,
    recommendPlayerCount,
    timeLimit,
    nowMs,
    ratingFilter,
    ratingFilterActive,
    ratings.getMine,
    effectiveSortBy,
    sortDirection,
    effectiveExtraSorts,
    boardGames,
  ])

  const displayedItems = useMemo<DisplayItem[]>(() => {
    // 一款遊戲可以同時是「想玩」和「已玩」，所以逐項看它屬於哪些分類：
    // 屬於任何一個被隱藏的分類就不顯示；有勾「只看」時，至少要屬於其中一個（隱藏和只看勾到同一項就會是空白）
    const passesMine = (game: LibraryGame) => {
      const entry = personal.entries[game.bggName]
      const groups: MineGroup[] = []
      if (entry?.wantToPlay) groups.push('want')
      if (entry?.played) groups.push('played')
      if (groups.length === 0) groups.push('untouched')
      if (groups.some((g) => hiddenGroups.includes(g))) return false
      if (onlyGroups.length > 0 && !groups.some((g) => onlyGroups.includes(g))) {
        return false
      }
      return true
    }
    const shownGames = filteredGames.filter(passesMine)

    if (!groupByMine) {
      return shownGames.map((game) => ({ kind: 'game' as const, game }))
    }

    const byGroup: Record<MineGroup, LibraryGame[]> = {
      want: [],
      untouched: [],
      played: [],
    }
    for (const game of shownGames) {
      byGroup[getMineGroup(personal.entries[game.bggName])].push(game)
    }

    const items: DisplayItem[] = []
    for (const group of MINE_GROUPS) {
      if (byGroup[group].length === 0) continue
      items.push({
        kind: 'header',
        group,
        label: MINE_GROUP_LABELS[group],
        count: byGroup[group].length,
      })
      for (const game of byGroup[group]) {
        items.push({ kind: 'game', game })
      }
    }
    return items
  }, [filteredGames, personal.entries, groupByMine, hiddenGroups, onlyGroups])

  const displayedGameCount = displayedItems.filter(
    (item) => item.kind === 'game',
  ).length

  const missingDataCount = useMemo(() => {
    const hasDifficultyFilter = difficultyLevels.length > 0
    const hasTimeFilter = timeLimit !== ''

    if (!hasDifficultyFilter && !hasTimeFilter) return 0

    const search = searchText.trim().toLocaleLowerCase()

    return boardGames.filter((game) => {
      const isMissing =
        (hasDifficultyFilter && game.bggDifficulty == null) ||
        (hasTimeFilter && game.bggTime == null)

      if (!isMissing) return false

      if (search && !matchesGameSearch(game, search)) {
        return false
      }

      if (
        !matchesCategories(game.category, selectedCategories, categoryMode)
      ) {
        return false
      }

      if (
        bestPlayerCount !== '' &&
        !game.bestPlayers.includes(bestPlayerCount)
      ) {
        return false
      }

      if (
        recommendPlayerCount !== '' &&
        !game.recommendPlayers.includes(recommendPlayerCount)
      ) {
        return false
      }

      if (!fitsGroupRange(game, groupRange)) {
        return false
      }

      if (ratingFilterActive) {
        const rated = ratings.getMine(game.bggName) !== null
        if (ratingFilter === 'rated' ? !rated : rated) return false
      }

      return true
    }).length
  }, [
    searchText,
    selectedCategories,
    categoryMode,
    difficultyLevels,
    groupRange,
    bestPlayerCount,
    recommendPlayerCount,
    timeLimit,
    nowMs,
    ratingFilter,
    ratingFilterActive,
    ratings.getMine,
    boardGames,
  ])

  const activeFilterCount =
    selectedCategories.length +
    difficultyLevels.length +
    Number(groupRange !== null) + +
    Number(bestPlayerCount !== '') +
    Number(recommendPlayerCount !== '') +
    Number(timeLimit !== '') +
    Number(ratingFilterActive) +
    Number(groupByMine) +
    hiddenGroups.length +
    onlyGroups.length

  // 篩選條件數（類型已搬進篩選面板，所以含類型；搜尋文字不算）
  const advancedFilterCount = activeFilterCount

  function toggleCategory(category: string) {
    setSelectedCategories((current) =>
      current.includes(category)
        ? current.filter((item) => item !== category)
        : [...current, category],
    )
  }

  function toggleMineGroup(group: MineGroup) {
    setHiddenGroups((current) =>
      current.includes(group)
        ? current.filter((item) => item !== group)
        : [...current, group],
    )
  }

  function toggleDifficultyLevel(level: DifficultyLevel) {
    setDifficultyLevels((current) =>
      current.includes(level)
        ? current.filter((item) => item !== level)
        : [...current, level],
    )
  }

  // 搜尋框下方的「已套用篩選」標籤
  const filterTags: FilterTag[] = []
  for (const category of selectedCategories) {
    filterTags.push({
      key: `cat-${category}`,
      label:
        selectedCategories.length > 1
          ? `類型（${categoryMode === 'or' ? 'OR' : 'AND'}）：${category}`
          : `類型：${category}`,
      onRemove: () => toggleCategory(category),
    })
  }
  if (groupRange !== null) {
    filterTags.push({
      key: 'people',
      label:
        groupSize !== '' && groupSizeMax !== ''
          ? `${groupSize}～${groupSizeMax} 人`
          : `${groupSize !== '' ? groupSize : groupSizeMax} 人`,
      onRemove: () => {
        setGroupSize('')
        setGroupSizeMax('')
      },
    })
  }
  if (bestPlayerCount !== '') {
    filterTags.push({
      key: 'best',
      label: `最佳 ${bestPlayerCount} 人`,
      onRemove: () => setBestPlayerCount(''),
    })
  }
  if (recommendPlayerCount !== '') {
    filterTags.push({
      key: 'recommend',
      label: `推薦 ${recommendPlayerCount} 人`,
      onRemove: () => setRecommendPlayerCount(''),
    })
  }
  if (timeLimit !== '') {
    filterTags.push({
      key: 'time',
      label: `${timeLimit} 分鐘內`,
      onRemove: () => setTimeLimit(''),
    })
  }
  for (const level of difficultyLevels) {
    filterTags.push({
      key: `diff-${level}`,
      label: `難度：${DIFFICULTY_LEVEL_INFO[level].name}`,
      onRemove: () => toggleDifficultyLevel(level),
    })
  }
  if (ratingFilterActive) {
    filterTags.push({
      key: 'rating',
      label: RATING_FILTER_LABELS[ratingFilter],
      onRemove: () => setRatingFilter('all'),
    })
  }
  if (groupByMine) {
    filterTags.push({
      key: 'groupByMine',
      label: '依我的紀錄分區',
      onRemove: () => setGroupByMine(false),
    })
  }

  function clearFilters() {
    setSearchText('')
    setSelectedCategories([])
    setDifficultyLevels([])
    setGroupSize('')
    setGroupSizeMax('')
    setBestPlayerCount('')
    setRecommendPlayerCount('')
    setTimeLimit('')
    setRatingFilter('all')
    setGroupByMine(false)
    setHiddenGroups([])
    setOnlyGroups([])
  }

  return (
    <div className="app">
      {invitePending && !inviteLoggedIn && (
        <div className="invite-banner">
          <span>你收到了集點卡連結，登入後會直接打開你的集點卡。</span>
          <button
            type="button"
            className="invite-banner-btn"
            onClick={() => void inviteLogin()}
          >
            用 Google 登入
          </button>
        </div>
      )}
      {checkinToken && !checkinLoggedIn && (
        <div className="invite-banner">
          <span>你收到了聚會報到連結，請先用 Google 登入，登入後會自動幫你報到。</span>
          <button
            type="button"
            className="invite-banner-btn"
            onClick={() => void checkinLogin()}
          >
            用 Google 登入
          </button>
        </div>
      )}
      {checkinToken && checkinLoggedIn && (
        <CheckInDialog
          token={checkinToken}
          onDone={handleCheckedIn}
          onClose={clearCheckin}
        />
      )}
      <ToolRoomJoin />
      {invitePrompt && (
        <GameInviteDialog
          invite={invitePrompt}
          gameName={boardGames.find((game) => game.bggName === invitePrompt.bggName)?.name ?? invitePrompt.bggName}
          onAccept={() => gameInvites.accept(invitePrompt)}
          onLater={() => gameInvites.postpone(invitePrompt)}
        />
      )}
      <InAppBrowserNotice />
      <TopBar
        loyaltyBadge={upcomingCount}
        loyaltyHot={loyaltyHot}
        loyaltyToday={todayJoinedCount > 0}
        adminResetKey={adminKey}
        clubCount={clubCountShown}
        clubPoints={clubPointsShown}
        activePage={activePage}
        onGoPage={goPage}
        onGoHome={goHome}
        clubAlert={todayTask.pending && vip.isVip && !isAdmin}
        canUseRules={vip.isVip || isAdmin}
        onCloseAdmin={() => setActivePage(null)}
        showMore={activePage === null && !pinToolbar}
        moreOpen={toolbarOpen}
        moreDot={
          Boolean(boardBadge) ||
          filterTags.length > 0 ||
          hiddenGroups.length > 0 ||
          onlyGroups.length > 0 ||
          searchText.trim() !== ''
        }
        onToggleMore={() => setToolbarOpen((open) => !open)}
      />

      <main>
        <section
          className={`hero${pinToolbar || toolbarOpen ? '' : ' hero-slim'}${toolbarOpen && !pinToolbar ? ' hero-float' : ''}`}
          style={toolbarOpen && !pinToolbar ? { top: heroStickTop } : undefined}
        >
          <div className="hero-inner">
            <div className="hero-tools">
              <HomeToolbar
                searchText={searchText}
                onSearchChange={setSearchText}
                sortBy={effectiveSortBy}
                onSortByChange={handleSetSortBy}
                sortDirection={sortDirection}
                onToggleDirection={() =>
                  setSortDirection((current) => (current === 'asc' ? 'desc' : 'asc'))
                }
                extraSorts={extraSorts}
                onExtraSortsChange={setExtraSorts}
                isAdmin={isAdmin}
                hasSession={toolbarHasSession}
                filterCount={
                  advancedFilterCount -
                  Number(groupByMine) -
                  hiddenGroups.length -
                  onlyGroups.length -
                  Number(ratingFilterActive)
                }
                onOpenFilter={() => setIsFilterOpen(true)}
                showNew={showNew}
                onShowNewChange={setShowNew}
                showCardInfo={showCardInfo}
                onShowCardInfoChange={setShowCardInfo}
                showCategory={showCategory}
                onShowCategoryChange={setShowCategory}
                visible={pinToolbar || toolbarOpen}
                hiddenIcons={hiddenToolIcons}
                onHiddenIconsChange={setHiddenToolIcons}
                pinToolbar={pinToolbar}
                onPinToolbarChange={(value) => {
                  setPinToolbar(value)
                  // 關掉常駐時先維持展開，才不會把正在操作的屬性面板一起收掉
                  setToolbarOpen(!value)
                }}
                viewMode={viewMode}
                onViewModeChange={changeViewMode}
                hiddenGroups={hiddenGroups}
                onHiddenGroupsChange={setHiddenGroups}
                onlyGroups={onlyGroups}
                onOnlyGroupsChange={setOnlyGroups}
                mineModes={mineModes}
                onMineModesChange={setMineModes}
                groupByMine={groupByMine}
                onGroupByMineChange={setGroupByMine}
                ratingFilter={ratingFilter}
                onRatingFilterChange={setRatingFilter}
                canFilterByRating={canFilterByRating}
                showBoard={toolbarShowBoard}
                boardBadge={boardBadge}
                onOpenBoard={openAllDiscussions}
                rightSlot={<ToolsButton onSelect={handleToolsChoice} />}
              />
              <FilterTags tags={filterTags} />
            </div>
          </div>
        </section>

        {showNew && (
          <NewArrivals
            games={boardGames}
            coverVersions={coverVersions}
            nowMs={nowMs}
            onOpen={openGame}
          />
        )}

        <section className="library">
          <div className="section-heading explore-head">
            <h2>探索所有桌遊</h2>
          </div>

          <FilterDrawer
            isOpen={isFilterOpen}
            onClose={() => setIsFilterOpen(false)}
            displayedGameCount={displayedGameCount}
            clearDisabled={searchText === '' && activeFilterCount === 0}
            onClear={clearFilters}
            games={boardGames}
            selectedCategories={selectedCategories}
            categoryMode={categoryMode}
            onToggleCategory={toggleCategory}
            onCategoryModeChange={setCategoryMode}
            onClearCategories={() => setSelectedCategories([])}
            playerCounts={playerCounts}
            groupSizes={groupSizes}
            groupSize={groupSize}
            setGroupSize={setGroupSize}
            groupSizeMax={groupSizeMax}
            setGroupSizeMax={setGroupSizeMax}
            bestPlayerCount={bestPlayerCount}
            setBestPlayerCount={setBestPlayerCount}
            recommendPlayerCount={recommendPlayerCount}
            setRecommendPlayerCount={setRecommendPlayerCount}
            timeLimit={timeLimit}
            setTimeLimit={setTimeLimit}
            difficultyLevels={difficultyLevels}
            toggleDifficultyLevel={toggleDifficultyLevel}
            hiddenGroups={hiddenGroups}
            toggleMineGroup={toggleMineGroup}
            groupByMine={groupByMine}
            setGroupByMine={setGroupByMine}
          />

          {missingDataCount > 0 && (
            <p className="missing-data-note">
              有 {missingDataCount} 款因缺少難度或時間資料，未納入篩選結果。
            </p>
          )}
          {displayedGameCount > 0 ? (
            <div
              className={`game-grid view-${viewMode}${viewMode === 'list' ? (showCardInfo ? ' lv-info' : ' lv-noinfo') : ''
                }`}
              style={viewMode === 'list' ? listGridStyle : undefined}
            >
              {viewMode === 'list' && showCardInfo && (
                <div className="lv-head" aria-hidden="true">
                  <span className="lv-h-name">桌遊</span>
                  {visibleListColumns.map((key: ListColumnKey) => (
                    <span key={key}>{LIST_COLUMN_LABELS[key]}</span>
                  ))}
                  {isAdmin && <span>RE／綜合</span>}
                  <span />
                </div>
              )}
              {displayedItems.map((item) => {
                if (item.kind === 'header') {
                  return (
                    <div
                      className="mine-group-heading"
                      key={`group-${item.group}`}
                    >
                      {item.label}（{item.count}）
                    </div>
                  )
                }
                return (
                  <GameCard
                    key={item.game.id}
                    game={item.game}
                    isNew={isNewGame(item.game)}
                    coverVersion={coverVersions[item.game.coverSlug] ?? 0}
                    personal={personalWithStats}
                    isAdmin={isAdmin}
                    showInfo={showCardInfo}
                    showCategory={showCategory}
                    onOpen={openGame}
                    countsKey={countsMe && personal.isLoggedIn}
                  />
                )
              })}
            </div>
          ) : (
            <div className="empty-state">
              <span aria-hidden="true">🔎</span>
              <h3>找不到符合條件的桌遊</h3>
              <p>試著調整篩選條件，或清除篩選重新尋找。</p>
              <button
                className="rule-button empty-reset-button"
                type="button"
                onClick={clearFilters}
              >
                清除搜尋與篩選
              </button>
            </div>
          )}
        </section>

        <TrashSection
          games={trashedGames}
          searchText={searchText}
          isAdmin={isAdmin}
          coverVersions={coverVersions}
          busyName={trash.busyName}
          onRestore={trash.restoreGame}
          onDelete={trash.deleteForever}
          onEditReason={trash.editReason}
          onAdd={trash.addTrashedGame}
        />
      </main>

      <footer className="footer">
        <span>玩桌遊｜BoardGame</span>
        <span>讓每一場遊戲，都玩得更盡興。</span>
        <Suspense fallback={null}>
          <AdminPanel />
        </Suspense>
        {isAdmin && (
          <NewTagAdmin
            games={boardGames}
            onChange={(name, value, newUntil) =>
              onGamesChange((current) =>
                current.map((item) =>
                  item.bggName === name
                    ? { ...item, newOverride: value, newUntil }
                    : item,
                ),
              )
            }
          />
        )}
      </footer>

      {selectedGame && (
        <Suspense fallback={null}>
          <GameModal
            game={selectedGame}
            coverVersion={coverVersions[selectedGame.coverSlug] ?? 0}
            allGames={boardGames}
            onSwitchGame={(next) => {
              setCoverMessage('')
              setSelectedGame(next)
            }}
            fullRatingForm={ratingFromCheckin}
            onOpenMyRatings={() => openMyRatingsFromGame(selectedGame.bggName)}
            onOpenWrite={() => openWriteNotes(selectedGame.bggName, 'game')}
            initialTab={selectedTab}
            onOpenGathering={openGatheringFromGame}
            isAdmin={isAdmin}
            adminScores={adminScores.get(selectedGame.bggName) ?? null}
            personal={personal}
            playSessions={playSessions}
            ratings={ratings}
            communityStats={communityStats}
            isUploadingCover={isUploadingCover}
            coverMessage={coverMessage}
            onCoverUpload={handleCoverUpload}
            onSaveDescription={async (text) => {
              const clean = text.trim()
              if (!(await updateDescription(selectedGame.bggName, clean))) {
                return false
              }
              onGamesChange((current) =>
                current.map((item) =>
                  item.bggName === selectedGame.bggName
                    ? { ...item, description: clean }
                    : item,
                ),
              )
              setSelectedGame((current) =>
                current && current.bggName === selectedGame.bggName
                  ? { ...current, description: clean }
                  : current,
              )
              return true
            }}
            isTrashing={trash.busyName === selectedGame.bggName}
            onTrash={async () => {
              if (await trash.trashGame(selectedGame)) setSelectedGame(null)
            }}
            onClose={() => {
              setSelectedGame(null)
              setSelectedTab('overview')
              setRatingFromCheckin(false)
            }}
          />
        </Suspense>
      )}

      <Suspense fallback={null}>
        <MyList
          key={inviteKey}
          mode={myListMode}
          todayPending={todayTask.pending}
          plannedUnseen={planned.unseenCount}
          onPlannedSeen={planned.markAllSeen}
          alertCount={loyaltyAlerts.count}
          gameChanges={loyaltyAlerts.changes}
          onAlertsSeen={loyaltyAlerts.markAllSeen}
          notesUnseen={notesUnseen.count}
          onNotesSeen={notesUnseen.markSeen}
          onOpenLoyalty={openMyLoyalty}
          onOpenWrite={openWriteNotes}
          writeFromBoard={writeFromBoard}
          onReturnToBoard={returnToBoard}
          returnToGame={returnGame !== null}
          onReturnToGame={returnToGame}
          onOpenRules={() => setActivePage('rules')}
          isAdmin={isAdmin}
          isVip={vip.isVip}
          onBrowse={() => {
            setActivePage(null)
            window.setTimeout(() => {
              document
                .querySelector('.library')
                ?.scrollIntoView({ behavior: 'smooth' })
            }, 50)
          }}
          focusDate={inviteFocus}
          openGatheringId={jumpGatheringId}
          openRatings={jumpRatings}
          openView={jumpView}
          openCard={jumpCard}
          openRoomId={jumpRoomId}
          onRoomOpened={() => setJumpRoomId(null)}
          boardGames={statGames}
          trashedGames={trashedGames}
          personal={personal}
          playSessions={playSessions}
          ratings={ratings}
          adminScores={adminScores}
          isOpen={isMyListOpen}
          onClose={() => setActivePage(null)}
          onOpenGame={(game, tab) => {
            setReturnGame(null)
            setCoverMessage('')
            setRatingFromCheckin(false)
            setSelectedTab(tab ?? 'overview')
            setSelectedGame(game)
          }}
          renderCover={(game) => (
            <CoverImage
              key={`${game.coverSlug}-${coverVersions[game.coverSlug] ?? 0}`}
              version={coverVersions[game.coverSlug] ?? 0}
              slug={game.coverSlug}
              alt={game.name}
              className="mylist-cover"
              fallback={<span aria-hidden="true">🎲</span>}
            />
          )}
        />
      </Suspense>
      {leaderboardEver && (
        <Suspense fallback={null}>
          <Leaderboard
            key={leaderKey}
            canSeePeople={vip.isVip}
            isAdmin={isAdmin}
            people={people}
            adminRatings={adminRatings}
            boardGames={statGames}
            communityStats={communityStats}
            ratings={ratings}
            isOpen={isLeaderboardOpen}
            onClose={() => setActivePage(null)}
            onOpenGame={(game) => {
              setCoverMessage('')
              setSelectedGame(game)
            }}
            renderCover={(game) => (
              <CoverImage
                key={`${game.coverSlug}-${coverVersions[game.coverSlug] ?? 0}`}
                version={coverVersions[game.coverSlug] ?? 0}
                slug={game.coverSlug}
                alt={game.name}
                className="mylist-cover"
                fallback={<span aria-hidden="true">🎲</span>}
              />
            )}
          />
        </Suspense>
      )}
      {isRulesOpen && (vip.isVip || isAdmin) && (
        <Suspense fallback={null}>
          <RulebookPage
            key={rulesKey}
            boardGames={boardGames}
            onClose={() => setActivePage(null)}
            onOpenGame={(game) => {
              setCoverMessage('')
              setSelectedTab('rules')
              setSelectedGame(game)
            }}
          />
        </Suspense>
      )}
      <GameTools
        view={toolsView}
        onViewChange={setToolsView}
        games={boardGames.map((game) => ({ key: game.bggName, label: game.name, search: game.bggName }))}
        onClose={() => setToolsView(null)}
        onOpenPicker={() => {
          pickerFromTools.current = true
          setPickerOpen(true)
        }}
      />
      {pickerEver && (
        <Suspense fallback={null}>
          <TodayPicker
            isOpen={pickerOpen}
            onClose={() => {
              setPickerOpen(false)
              if (pickerFromTools.current) {
                pickerFromTools.current = false
                // 稍等再開小工具，避免兩個視窗同時改瀏覽紀錄
                window.setTimeout(() => setToolsView('grid'), 350)
              }
            }}
            games={statGames}
            personal={personal}
            ratings={ratings}
            playSessions={playSessions}
            coverVersions={coverVersions}
            onOpenGame={openGame}
          />
        </Suspense>
      )}
      <PostGatheringNotes
        boardGames={boardGames}
        personal={personal}
        ratings={ratings}
        isAdmin={isAdmin}
        canPublic={vip.isVip || isAdmin}
      />
      <BackToTop />
      <ThemeHint />
      {personal.needsMerge && <MergeDialog personal={personal} />}

      {personal.errorMessage && !personal.needsMerge && (
        <PersonalToast personal={personal} />
      )}
    </div>
  )
}

// 大型畫面改成「用到才載入」：首頁先出來，這些元件第一次要用時才下載
const AdminPanel = lazy(() => import('./AdminPanel'))
const MyList = lazy(() => import('./MyList'))
const Leaderboard = lazy(() => import('./components/Leaderboard'))
const GameModal = lazy(() => import('./components/GameModal'))
const RulebookPage = lazy(() => import('./components/RulebookPage'))
const TodayPicker = lazy(() => import('./components/TodayPicker'))

// 第一次變成 true 之後一直是 true（用來「第一次打開才載入」，之後保持掛載）
function useEverTrue(value: boolean): boolean {
  const [ever, setEver] = useState(value)
  if (value && !ever) setEver(true)
  return ever || value
}

// 圖示列第一幀防閃爍：記住上次「有沒有登入、看不看得到留言板」，重新整理後先照這個畫，確定後再覆寫
const TOOLBAR_HINT_KEY = 'boardgame-toolbar-hint'
type ToolbarHint = { userId: string; board: boolean }

function readToolbarHint(): ToolbarHint | null {
  try {
    const raw = window.localStorage.getItem(TOOLBAR_HINT_KEY)
    if (!raw) return null
    const v = JSON.parse(raw) as Partial<ToolbarHint>
    return typeof v.userId === 'string' && typeof v.board === 'boolean'
      ? { userId: v.userId, board: v.board }
      : null
  } catch {
    return null
  }
}

function writeToolbarHint(value: ToolbarHint | null) {
  try {
    if (value) window.localStorage.setItem(TOOLBAR_HINT_KEY, JSON.stringify(value))
    else window.localStorage.removeItem(TOOLBAR_HINT_KEY)
  } catch {
    // 存不了就算了，只是會多閃一下
  }
}

function App() {
  const [games, setGames] = useState<LibraryGame[] | null>(null)

  // 返回鍵關視窗時，不讓瀏覽器自己還原捲動位置（會讓畫面停頓後往上飄）
  useEffect(() => {
    try {
      window.history.scrollRestoration = 'manual'
    } catch {
      // 不支援就算了
    }
  }, [])
  const updateGames = useCallback(
    (updater: (current: LibraryGame[]) => LibraryGame[]) => {
      setGames((current) => (current ? updater(current) : current))
    },
    [],
  )

  useEffect(() => {
    let cancelled = false

    fetchBoardGames()
      .then((data) => {
        if (!cancelled) setGames(data.length > 0 ? data : fallbackGames)
      })
      .catch((error) => {
        console.error('讀取 Supabase 失敗，改用本機資料：', error)
        if (!cancelled) setGames(fallbackGames)
      })

    return () => {
      cancelled = true
    }
  }, [])

  if (games === null) {
    return (
      <div className="app">
        <p style={{ padding: '80px 20px', textAlign: 'center' }}>
          載入桌遊中…
        </p>
      </div>
    )
  }

  return <Library allGames={games} onGamesChange={updateGames} />
}

export default App

