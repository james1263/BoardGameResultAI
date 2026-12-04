import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { supabase } from '../lib/supabase'
import { askConfirm } from '../lib/askConfirm'
import { todayLocal } from '../lib/useLoyalty'
import { announcePlayed } from '../lib/useGamePlaySessions'
import { useBackClose } from '../lib/useBackClose'
import {
  ALL_TOOLS,
  TOOL_INFO,
  diceTemplate,
  loadStore,
  newDraft,
  saveStore,
  uid,
  type DiceGroup,
  type TableTool,
} from '../lib/gameTable'
import {
  clearResourceSnapshot,
  newRowId,
  setResourceSnapshot,
  type SheetTemplate,
} from '../lib/scoreSheet'
import type { DiceConfig } from '../lib/toolWorkspace'
import WantTip from './WantTip'
import SectionHelp from './SectionHelp'
import SearchToggle from './SearchToggle'
import QrCodeButton from './QrCodeButton'
import ScoreSheetTool from './ScoreSheetTool'
import { DiceSetup } from './ToolWorkspace'
import { HelpScope, type HelpApi } from './HelpNote'
import '../styles/new-gathering.css'
import '../styles/new-gathering-steps.css'

// 前 4 步固定；勾了資源計數器、計分表、骰子，會在「小工具」之後各多一步設定，最後才是「確認」
// 聚會連結與人數上限放在「確認」那一步；建立後在同一個視窗顯示分享連結、QR Code、確認完畢
const BASE_STEPS = ['基本資料', '指定遊戲', '參加者', '小工具']
const TOOL_STEP = BASE_STEPS.length
type SetupKind = 'resource' | 'score' | 'dice'
// 資源計數器要排在計分表前面：計分表的列可以「取自資源」
const SETUP_ORDER: SetupKind[] = ['resource', 'score', 'dice']

// played：管理員自己有沒有玩過（呼叫端有給才會用來列「管理員還沒玩過的遊戲」；沒給就列全部）
type GameOption = { bggName: string; name: string; referenceOnly?: boolean; played?: boolean }
type Player = { id: string; nickname: string }

function normalize(text: string): string {
  return text.toLowerCase().replace(/[\s\p{P}\p{S}]/gu, '')
}

// 管理中心「新增聚會」：基本資料、指定遊戲、參加者、人數上限與連結，一次建立
export default function NewGatheringWizard({
  allGames,
  players,
  contacts,
  wantMap,
  onClose,
  onCreated,
}: {
  allGames: GameOption[]
  players: Player[]
  contacts: Record<string, string>
  wantMap: Map<string, Set<string>> | null
  onClose: () => void
  onCreated: (gatheringId: string) => void
}) {
  const [date, setDate] = useState(todayLocal)
  const [title, setTitle] = useState('')
  const [note, setNote] = useState('')
  const [games, setGames] = useState<string[]>([])
  const [gameSearch, setGameSearch] = useState('')
  const [picked, setPicked] = useState<string[]>([])
  const [exempt, setExempt] = useState<string[]>([])
  const [playerSearch, setPlayerSearch] = useState('')
  const [openWant, setOpenWant] = useState<string | null>(null)
  const [makeLink, setMakeLink] = useState(true)
  const [capacity, setCapacity] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState<{ id: string; warnings: string[] } | null>(null)
  // 建立成功且有聚會連結：同一個視窗改顯示分享連結、QR Code、確認完畢
  const [created, setCreated] = useState<{ id: string; link: string } | null>(null)
  const [shareMsg, setShareMsg] = useState('')
  const [adminId, setAdminId] = useState<string | null>(null)
  const [attempted, setAttempted] = useState(false)
  const [playersOpen, setPlayersOpen] = useState(true)
  const [step, setStep] = useState(1)
  const [wantTools, setWantTools] = useState(false)
  const [tools, setTools] = useState<TableTool[]>([])
  // 各工具在精靈裡設好的內容（沒設＝進房間再設）
  const [resTpl, setResTpl] = useState<SheetTemplate | null>(null)
  const [scoreTpl, setScoreTpl] = useState<SheetTemplate | null>(null)
  const [diceCfg, setDiceCfg] = useState<DiceConfig | null>(null)
  // 管理員自己玩過的遊戲（讀不到就維持 null＝列出全部）
  const [playedSet, setPlayedSet] = useState<Set<string> | null>(null)
  // 設定頁裡各元件用 <HelpNote> 登記的說明文字，集中顯示在標題旁「!」（做法同小工具工作區）
  const [notes, setNotes] = useState<Record<string, string>>({})
  const helpApi = useMemo<HelpApi>(
    () => ({
      set: (id, text) =>
        setNotes((cur) => {
          if (text === null) {
            if (!(id in cur)) return cur
            const next = { ...cur }
            delete next[id]
            return next
          }
          return cur[id] === text ? cur : { ...cur, [id]: text }
        }),
    }),
    [],
  )
  const noteList = Object.values(notes)
  const adminInit = useRef(false)
  const gameInputRef = useRef<HTMLInputElement | null>(null)

  // 管理者（目前登入者）預設在出席名單並免評分；之後可自行取消勾選
  useEffect(() => {
    let alive = true
    void supabase.auth.getSession().then(({ data }) => {
      const id = data.session?.user.id ?? null
      if (!alive || !id || adminInit.current) return
      adminInit.current = true
      setAdminId(id)
      setPicked((current) => (current.includes(id) ? current : [id, ...current]))
      setExempt((current) => (current.includes(id) ? current : [...current, id]))
    })
    return () => {
      alive = false
    }
  }, [])

  // 讀管理員自己的已玩紀錄，第 2 步只列還沒玩過的遊戲（欄位對不上或沒權限時略過）
  useEffect(() => {
    if (!adminId) return
    let alive = true
    void supabase
      .from('user_game_status')
      .select('*')
      .eq('user_id', adminId)
      .then(({ data, error }) => {
        if (!alive || error || !data) return
        const set = new Set<string>()
        for (const row of data as Array<Record<string, unknown>>) {
          const key = row.bgg_name
          if (row.played === true && typeof key === 'string') set.add(key)
        }
        setPlayedSet(set)
      })
    return () => {
      alive = false
    }
  }, [adminId])

  // 管理者沒有暱稱資料時也要出現在清單；管理者永遠排最上面
  const allPlayers = useMemo<Player[]>(() => {
    if (!adminId) return players
    const mine = players.find((player) => player.id === adminId)
    const rest = players.filter((player) => player.id !== adminId)
    return [mine ?? { id: adminId, nickname: '管理者（我）' }, ...rest]
  }, [players, adminId])

  const otherPicked = useMemo(
    () => picked.filter((id) => id !== adminId),
    [picked, adminId],
  )

  const gameName = useMemo(
    () => new Map(allGames.map((game) => [game.bggName, game.name])),
    [allGames],
  )

  const linkAllowed = date >= todayLocal() && games.length > 0
  const linkOn = makeLink && linkAllowed

  // 步驟表：勾了要設定的工具就多幾步（沿用原本的 STEP_NAMES、LAST_STEP 名稱，下面的程式不用改）
  const setupKinds = useMemo<SetupKind[]>(
    () => (wantTools ? SETUP_ORDER.filter((kind) => tools.includes(kind)) : []),
    [wantTools, tools],
  )
  const STEP_NAMES = [
    ...BASE_STEPS,
    ...setupKinds.map((kind) => `${TOOL_INFO[kind].label}設定`),
    '確認',
  ]
  const LAST_STEP = STEP_NAMES.length
  const setupKind: SetupKind | null =
    step > TOOL_STEP && step < LAST_STEP ? (setupKinds[step - TOOL_STEP - 1] ?? null) : null

  // 離開精靈就清掉記憶體裡的資源數字（計分表編輯畫面「取自資源」用的）
  useEffect(() => () => clearResourceSnapshot(), [])

  const gameMatches = useMemo(() => {
    const query = normalize(gameSearch)
    if (!query) return []
    return allGames
      .filter(
        (game) =>
          !game.referenceOnly &&
          !games.includes(game.bggName) &&
          (normalize(game.name).includes(query) || normalize(game.bggName).includes(query)),
      )
      .slice(0, 8)
  }, [allGames, games, gameSearch])

  // 第 2 步下方的清單：管理員還沒玩過的遊戲，想玩人數多的排前面；已勾的也留在清單裡
  const unplayed = useMemo(() => {
    const want = (b: string) => (wantMap ? [...wantMap.values()].filter((s) => s.has(b)).length : 0)
    return allGames
      .filter((game) => !game.referenceOnly && game.played !== true && !playedSet?.has(game.bggName))
      .map((game) => ({ game, n: want(game.bggName) }))
      .sort((a, b) => b.n - a.n || a.game.name.localeCompare(b.game.name, 'zh-Hant'))
      .slice(0, 80)
  }, [allGames, wantMap, playedSet])

  // 進到第 2 步就直接彈出鍵盤（在按「下一步」的同一次點擊裡 focus，iPhone 才會接受）
  useEffect(() => {
    if (step === 2) gameInputRef.current?.focus()
  }, [step])

  const shownPlayers = useMemo(() => {
    const query = normalize(playerSearch)
    if (!query) return allPlayers
    return allPlayers.filter(
      (player) =>
        normalize(player.nickname).includes(query) ||
        normalize(contacts[player.id] ?? '').includes(query),
    )
  }, [allPlayers, contacts, playerSearch])

  // 想玩這款的人：已選參加者排前面
  function wanters(
    bggName: string,
  ): { id: string; name: string; contact: string; picked: boolean }[] {
    if (!wantMap) return []
    return allPlayers
      .filter((player) => wantMap.get(player.id)?.has(bggName))
      .map((player) => ({
        id: player.id,
        name: player.nickname || '（未設暱稱）',
        contact: (contacts[player.id] ?? '').trim(),
        picked: picked.includes(player.id),
      }))
      .sort((a, b) => Number(b.picked) - Number(a.picked))
  }

  function wantedGamesOf(userId: string): string[] {
    const names = [...(wantMap?.get(userId) ?? [])].filter((name) => gameName.has(name))
    return names.sort(
      (a, b) => Number(games.includes(b)) - Number(games.includes(a)),
    )
  }

  function togglePlayer(userId: string) {
    const turningOn = !picked.includes(userId)
    setPicked((current) =>
      current.includes(userId)
        ? current.filter((id) => id !== userId)
        : [...current, userId],
    )
    // 取消勾選就清掉免評分；管理者再勾回來時自動免評分
    setExempt((current) => {
      const without = current.filter((id) => id !== userId)
      return turningOn && userId === adminId ? [...without, userId] : without
    })
  }

  const capValueNow = Number(capacity.trim())

  // 必填檢查（1 基本資料、2 指定遊戲；連結設定在確認頁，有勾才檢查）
  const stepErrors = useMemo(() => {
    const result: { 1?: string; 2?: string; link?: string } = {}
    if (!date) result[1] = '請選擇聚會日期。'
    else if (!title.trim()) result[1] = '請填場次名稱（例如：早場、晚場）。'
    if (games.length === 0) result[2] = '請至少指定一款遊戲。'
    if (linkOn) {
      if (
        capacity.trim() === '' ||
        !Number.isInteger(capValueNow) ||
        capValueNow < 1 ||
        capValueNow > 500
      ) {
        result.link = '要建立聚會連結，請先填人數上限（1～500 的整數）。'
      } else if (picked.length >= capValueNow) {
        result.link = `出席名單已有 ${picked.length} 人（含管理者），已達人數上限（${capValueNow}），沒有名額留給聚會連結。請提高人數上限，或取消部分參加者。`
      }
    }
    return result
  }, [date, title, games, linkOn, capacity, capValueNow, picked.length])

  // 有填過任何東西才算「有內容」；管理者預設勾選不算
  // 測試場：場次名稱以「測試」開頭（資料庫依這個規則略過已玩次數與遊戲紀錄）
  const isTest = title.trim().startsWith('測試')
  function toggleTest(checked: boolean) {
    if (checked) {
      setTitle((prev) => (prev.trim().startsWith('測試') ? prev : `測試${prev.trim()}`.slice(0, 20)))
    } else {
      setTitle((prev) => prev.trim().replace(/^測試\s*/, ''))
    }
  }

  const dirty =
    title.trim() !== '' ||
    note.trim() !== '' ||
    games.length > 0 ||
    otherPicked.length > 0 ||
    capacity.trim() !== ''

  function unfilledSteps(): string[] {
    const list: string[] = []
    if (!title.trim()) list.push('1 基本資料（場次名稱）')
    if (games.length === 0) list.push('2 指定遊戲')
    if (otherPicked.length === 0) list.push('3 參加者')
    if (linkOn && capacity.trim() === '') list.push('確認頁的人數上限')
    return list
  }

  // 管理員按「確認完畢」才算聚會成立：寫入 confirmed_at，被加入的成員導覽列「聚會」才會亮紅點
  async function confirmThenFinish(gatheringId: string) {
    if (busy) return
    setBusy(true)
    const { error: confirmError } = await supabase
      .from('gatherings')
      .update({ confirmed_at: new Date().toISOString() })
      .eq('id', gatheringId)
    setBusy(false)
    if (confirmError) {
      setError('確認失敗：' + confirmError.message)
      return
    }
    onCreated(gatheringId)
  }

  async function requestClose() {
    if (busy) return
    if (created) {
      // 聚會已經建好了：關閉等於「確認完畢」，讓管理中心重新讀資料
      void confirmThenFinish(created.id)
      return
    }
    if (done || !dirty) {
      onClose()
      return
    }
    const missing = unfilledSteps()
    const ok = await askConfirm(
      `要放棄這次填寫嗎？${missing.length > 0 ? `還沒填的步驟：${missing.join('、')}。` : ''}關閉後已填的內容不會保留。`,
      { confirmText: '放棄', cancelText: '繼續填寫', danger: true },
    )
    if (ok) onClose()
  }

  useBackClose(() => void requestClose(), true)

  function goNext() {
    if (busy) return
    const err = step === 1 ? stepErrors[1] : step === 2 ? stepErrors[2] : undefined
    if (err) {
      setAttempted(true)
      return
    }
    setAttempted(false)
    setStep((current) => Math.min(LAST_STEP, current + 1))
  }

  function goBack() {
    if (busy) return
    setAttempted(false)
    setError('')
    setStep((current) => Math.max(1, current - 1))
  }

  // 設定頁選好表單／骰子：記起來並直接進下一步
  function pickSheet(kind: 'resource' | 'score', tpl: SheetTemplate) {
    if (kind === 'resource') {
      setResTpl(tpl)
      // 讓後面計分表的編輯畫面看得到「取自資源計數器」
      setResourceSnapshot(
        tpl.title,
        tpl.rows,
        ['玩家'],
        [Object.fromEntries(tpl.rows.filter((r) => r.kind === 'count').map((r) => [r.id, r.init]))],
      )
    } else {
      setScoreTpl(tpl)
    }
    setError('')
    setStep((current) => Math.min(LAST_STEP, current + 1))
  }

  function pickDice(cfg: DiceConfig) {
    setDiceCfg(cfg)
    setError('')
    setStep((current) => Math.min(LAST_STEP, current + 1))
  }

  function setupText(kind: SetupKind): string {
    if (kind === 'resource') {
      return resTpl ? `${resTpl.title}（${resTpl.rows.length} 項資源）` : '尚未設定（進房間再設）'
    }
    if (kind === 'score') {
      return scoreTpl ? `${scoreTpl.title}（${scoreTpl.rows.length} 個計分項目）` : '尚未設定（進房間再設）'
    }
    if (!diceCfg) return '尚未設定（進房間再設）'
    if (diceCfg.groups && diceCfg.groups.length > 0) {
      return `${diceCfg.groups.length} 組骰子（共 ${diceCfg.groups.reduce((s, g) => s + g.count, 0)} 顆）`
    }
    return diceCfg.group
      ? `自訂骰「${diceCfg.group.name || '未命名'}」${diceCfg.count} 顆`
      : `${diceCfg.count} 顆 d${diceCfg.sides}`
  }

  function toggleTool(tool: TableTool) {
    // 取消勾選就清掉這個工具已設好的內容
    if (tools.includes(tool)) {
      if (tool === 'resource') {
        setResTpl(null)
        clearResourceSnapshot()
      }
      if (tool === 'score') setScoreTpl(null)
      if (tool === 'dice') setDiceCfg(null)
    }
    setTools((current) =>
      current.includes(tool) ? current.filter((x) => x !== tool) : [...current, tool],
    )
  }

  async function submit() {
    setError('')
    setAttempted(true)
    if (stepErrors[1] || stepErrors[2]) {
      // 前面必填沒填（理論上下一步會擋住）：退回那一步
      setStep(stepErrors[1] ? 1 : 2)
      return
    }
    if (stepErrors.link) return
    const capValue = capValueNow

    setBusy(true)
    const { data, error: insertError } = await supabase
      .from('gatherings')
      .insert({ gathered_on: date, title: title.trim(), note: note.trim() })
      .select('id')
      .single()
    if (insertError || !data) {
      setBusy(false)
      setError(
        insertError?.code === '23505'
          ? '這一天已經有相同場次名稱的聚會了，請換一個場次名稱（例如：早場、下午場、晚場），或直接到「近期聚會」編輯那一場。'
          : '新增失敗：' + (insertError?.message ?? '請稍後再試'),
      )
      return
    }

    const id = data.id as string
    const warnings: string[] = []
    let gamesSaved = false

    if (games.length > 0) {
      const result = await supabase
        .from('gathering_games')
        .insert(games.map((bggName) => ({ gathering_id: id, bgg_name: bggName })))
      if (result.error) warnings.push('指定遊戲沒有存成功：' + result.error.message)
      else gamesSaved = true
    }

    if (picked.length > 0) {
      const result = await supabase.from('gathering_attendees').insert(
        picked.map((userId) => ({
          gathering_id: id,
          user_id: userId,
          exempt: exempt.includes(userId),
        })),
      )
      if (result.error) warnings.push('參加者沒有存成功：' + result.error.message)
    }

    let joinToken: string | null = null
    if (linkOn) {
      if (warnings.length > 0) {
        warnings.push('因為上面有失敗，所以沒有建立聚會連結，請到「近期聚會」補設定。')
      } else {
        const result = await supabase
          .from('gathering_checkins')
          .insert({ gathering_id: id, is_open: true, capacity: capValue })
          .select('token')
          .single()
        if (result.error || !result.data) {
          warnings.push('聚會連結建立失敗：' + (result.error?.message ?? '沒有收到連結'))
        } else {
          joinToken = (result.data as { token: string }).token
        }
      }
    }

    // 小工具：寫成這支手機上這場聚會的「開桌草稿」，進房間按「開新桌」會接著設定
    if (wantTools && tools.length > 0) {
      try {
        const store = loadStore(id)
        const base = store.draft ?? newDraft()
        const names = picked.map((userId) => ({
          id: uid(),
          name: (allPlayers.find((p) => p.id === userId)?.nickname || '玩家').slice(0, 12),
          userId,
        }))
        const first = games[0]
        // 精靈設好的內容（只收還勾著的工具）：換新的列 id，和房間裡「載入我的表單」一樣
        const res = tools.includes('resource') ? resTpl : null
        const score = tools.includes('score') ? scoreTpl : null
        const dice = tools.includes('dice') ? diceCfg : null
        const diceGroups: DiceGroup[] = dice
          ? dice.groups && dice.groups.length > 0
            ? dice.groups.map((g) => ({ ...g, id: uid(), results: [] }))
            : dice.group
              ? [{ ...dice.group, id: uid(), results: [] }]
              : [
                {
                  id: uid(),
                  name: `d${dice.sides}`,
                  count: dice.count,
                  faces: diceTemplate(dice.sides),
                  results: [],
                },
              ]
          : []
        saveStore(id, {
          ...store,
          draft: {
            ...base,
            title: first ? (gameName.get(first) ?? first) : base.title,
            bggName: first ?? null,
            tools,
            players: names.length >= 2 ? names : base.players,
            resRows: res
              ? res.rows.map((r) => ({ ...r, id: newRowId(), kind: 'count' as const }))
              : base.resRows,
            scoreRows: score
              ? score.rows.map((r) => ({ ...r, id: newRowId(), kind: 'score' as const }))
              : base.scoreRows,
            dice: diceGroups.length > 0 ? diceGroups : base.dice,
          },
        })
      } catch {
        warnings.push('小工具草稿沒有存成功，請進房間按「開新桌」自己設定。')
      }
    }

    setBusy(false)
    // 資料庫已自動替管理者記一次已玩（聚會日到了才記）：讓畫面上的「已玩」打勾同步
    if (gamesSaved && date <= todayLocal()) announcePlayed(games)
    if (warnings.length > 0) setDone({ id, warnings })
    else if (joinToken) {
      setCreated({
        id,
        link: `${window.location.origin}/?join=${joinToken}&openExternalBrowser=1`,
      })
    } else void confirmThenFinish(id)
  }

  // 分享聚會連結：手機叫出系統分享選單；不支援時（多半是電腦）改成複製
  async function shareLink(link: string) {
    setShareMsg('')
    const text = `${title.trim() || '桌遊聚會'}　聚會報到連結`
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: '桌遊聚會', text, url: link })
        return
      } catch (e) {
        // 使用者自己關掉分享選單不算錯誤
        if (e instanceof DOMException && e.name === 'AbortError') return
      }
    }
    try {
      await navigator.clipboard.writeText(link)
      setShareMsg('已複製聚會連結，可以貼給今天來玩的人。')
    } catch {
      setShareMsg('無法自動複製，請長按下面的網址複製：' + link)
    }
  }

  return createPortal(
    <div className="ngw-backdrop" role="dialog" aria-label="新增聚會">
      <div className="ngw-panel">
        <div className="ngw-header">
          <h2>新增聚會</h2>
          <label className="ngw-testbox">
            <input
              type="checkbox"
              checked={isTest}
              onChange={(event) => toggleTest(event.target.checked)}
            />
            測試場
          </label>
          <button
            type="button"
            className="ngw-close"
            aria-label="關閉"
            onClick={() => void requestClose()}
          >
            ×
          </button>
        </div>

        {created ? (
          <>
            <div className="ngw-body">
              <section className="ngw-sec ngw-created">
                <h3>聚會已建立</h3>
                <p className="ngw-hint">把連結或 QR Code 給今天來玩的人，點開或掃描就能報到。</p>
                <div className="ngw-actions">
                  <button type="button" className="lga-outline" onClick={() => void shareLink(created.link)}>
                    ↗ 分享聚會連結
                  </button>
                  <QrCodeButton link={created.link} />
                </div>
                {shareMsg && <p className="ngw-hint">{shareMsg}</p>}
              </section>
            </div>
            <div className="ngw-footer">
              <button type="button" className="lga-outline" onClick={() => onCreated(created.id)}>
                先進聚會房間（成員還看不到）
              </button>
              <button type="button" className="ngw-primary" onClick={() => void confirmThenFinish(created.id)}>
                確認完畢
              </button>
            </div>
          </>
        ) : done ? (
          <>
            <div className="ngw-body">
              <p className="ngw-title-ok">聚會已建立，但有部分沒有完成：</p>
              <ul className="ngw-warn">
                {done.warnings.map((text) => (
                  <li key={text}>{text}</li>
                ))}
              </ul>
              <p className="ngw-hint">請到「近期聚會」展開這一場補設定。</p>
            </div>
            <div className="ngw-footer">
              <button type="button" className="ngw-primary" onClick={() => void confirmThenFinish(done.id)}>
                前往這場聚會
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="ngw-body">
              {step === 1 && (
                <section className="ngw-sec">
                  <SectionHelp
                    tag="h3"
                    noteClass="ngw-hint"
                    title="1. 基本資料"
                    help={
                      isTest
                        ? '同一天可以新增多場（場次名稱不能重複）。集點是一天最多 1 點：出席並把任一款指定遊戲的七項評分填完整（或免評分）就得 1 點。測試場：不增加任何人的已玩次數，也不會出現在遊戲詳細資料的「紀錄」。名稱需以「測試」開頭。測完請記得刪除這一場。'
                        : '同一天可以新增多場（場次名稱不能重複）。集點是一天最多 1 點：出席並把任一款指定遊戲的七項評分填完整（或免評分）就得 1 點。'
                    }
                  />
                  {attempted && stepErrors[1] && <p className="ngw-error">{stepErrors[1]}</p>}
                  <label className="ngw-field">
                    <span>日期</span>
                    <input type="date" value={date} onChange={(event) => setDate(event.target.value)} />
                  </label>
                  <label className="ngw-field">
                    <span>場次名稱（必填，例如：早場、晚場）</span>
                    <input
                      type="text"
                      maxLength={20}
                      value={title}
                      onChange={(event) => setTitle(event.target.value)}
                    />
                  </label>
                  <label className="ngw-field">
                    <span>備註（選填，200 字內）</span>
                    <input
                      type="text"
                      maxLength={200}
                      value={note}
                      onChange={(event) => setNote(event.target.value)}
                    />
                  </label>
                </section>
              )}

              {step === 2 && (
                <section className="ngw-sec">
                  <SectionHelp
                    tag="h3"
                    noteClass="ngw-hint"
                    title="2. 指定遊戲"
                    help="沒有指定遊戲就不能建立聚會連結，也沒有評分得點。"
                  />
                  {attempted && stepErrors[2] && <p className="ngw-error">{stepErrors[2]}</p>}
                  <input
                    ref={gameInputRef}
                    type="search"
                    className="ngw-search"
                    autoFocus
                    enterKeyHint="search"
                    placeholder="輸入遊戲名稱，找到就點選加入"
                    aria-label="搜尋遊戲"
                    value={gameSearch}
                    onChange={(event) => setGameSearch(event.target.value)}
                  />
                  {gameMatches.length > 0 && (
                    <ul className="ngw-results">
                      {gameMatches.map((game) => (
                        <li key={game.bggName}>
                          <button
                            type="button"
                            onClick={() => {
                              setGames((current) => [...current, game.bggName])
                              setGameSearch('')
                            }}
                          >
                            ＋ {game.name}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                  {gameSearch.trim() !== '' && gameMatches.length === 0 && (
                    <p className="ngw-hint">找不到符合的遊戲。</p>
                  )}
                  {gameSearch.trim() === '' && unplayed.length > 0 && (
                    <>
                      <p className="ngw-count">管理員還沒玩過的遊戲（點一下勾選）</p>
                      <ul className="ngw-results ngw-unplayed">
                        {unplayed.map(({ game, n }) => {
                          const on = games.includes(game.bggName)
                          return (
                            <li key={game.bggName}>
                              <button
                                type="button"
                                className={on ? 'on' : ''}
                                aria-pressed={on}
                                onClick={() =>
                                  setGames((current) =>
                                    current.includes(game.bggName)
                                      ? current.filter((name) => name !== game.bggName)
                                      : [...current, game.bggName],
                                  )
                                }
                              >
                                <span className="ngw-ck" aria-hidden="true">{on ? '✓' : ''}</span>
                                <span className="ngw-un-name">{game.name}</span>
                                {wantMap && n > 0 && <small>{n} 人想玩</small>}
                              </button>
                            </li>
                          )
                        })}
                      </ul>
                    </>
                  )}
                  {games.length === 0 ? (
                    <p className="ngw-hint">還沒指定遊戲。</p>
                  ) : (
                    <ul className="ngw-games">
                      {games.map((bggName) => {
                        const list = wanters(bggName)
                        return (
                          <li key={bggName} className="ngw-game">
                            <div className="ngw-game-row">
                              <b>{gameName.get(bggName) ?? bggName}</b>
                              <button
                                type="button"
                                className="ngw-x"
                                onClick={() =>
                                  setGames((current) => current.filter((name) => name !== bggName))
                                }
                              >
                                移除
                              </button>
                            </div>
                            {wantMap && (
                              <p className="ngw-wanters">
                                <WantTip label={`${list.length} 人想玩`}>
                                  {list
                                    .map(
                                      (item) =>
                                        `${item.picked ? '✓ ' : ''}${item.name}${item.contact ? `（${item.contact}）` : ''}`,
                                    )
                                    .join('、')}
                                </WantTip>
                              </p>
                            )}
                          </li>
                        )
                      })}
                    </ul>
                  )}
                </section>
              )}

              {step === 3 && (
                <section className="ngw-sec">
                  <SectionHelp
                    tag="h3"
                    noteClass="ngw-hint"
                    title="3. 參加者（可跳過）"
                    help="管理者預設已在名單上並免評分（可自行取消）。勾選的玩家會直接加入出席名單，並自動成為 VIP、計入集點。也可以只用聚會連結讓大家自己報到（下一步會問）。"
                  />
                  <button
                    type="button"
                    className="ngw-wantbtn"
                    aria-expanded={playersOpen}
                    onClick={() => setPlayersOpen((current) => !current)}
                    style={{ width: '100%', textAlign: 'left', padding: '8px 10px' }}
                  >
                    已選 {picked.length} 人 {playersOpen ? '▴ 收合' : '▾ 展開選人'}
                  </button>
                  {picked.length > 0 && (
                    <p className="ngw-hint" style={{ margin: '6px 0 0' }}>
                      {picked
                        .map((id) => {
                          const found = allPlayers.find((player) => player.id === id)
                          const label = found?.nickname || '（未設暱稱）'
                          return id === adminId ? `${label}（管理者）` : label
                        })
                        .join('、')}
                    </p>
                  )}
                  {playersOpen && (
                    <div className="ui-toolrow ui-stog-host">
                      <SearchToggle
                        value={playerSearch}
                        onChange={setPlayerSearch}
                        placeholder="搜尋暱稱或 LINE／FB 名字"
                      />
                    </div>
                  )}
                  {playersOpen && (
                    <ul className="ngw-players">
                      {shownPlayers.map((player) => {
                        const isPicked = picked.includes(player.id)
                        const wanted = wantedGamesOf(player.id)
                        const open = openWant === player.id
                        return (
                          <li key={player.id} className={`ngw-player ${isPicked ? 'on' : ''}`}>
                            <div className="ngw-player-row">
                              <button
                                type="button"
                                className="ngw-check"
                                aria-pressed={isPicked}
                                onClick={() => togglePlayer(player.id)}
                              >
                                {isPicked ? '✓' : ''}
                              </button>
                              <span className="ngw-pname" onClick={() => togglePlayer(player.id)}>
                                <b>
                                  {player.nickname || '（未設暱稱）'}
                                  {player.id === adminId ? '（管理者）' : ''}
                                </b>
                                {contacts[player.id] && <small>{contacts[player.id]}</small>}
                              </span>
                              {wantMap && wanted.length > 0 && (
                                <button
                                  type="button"
                                  className="ngw-wantbtn"
                                  aria-expanded={open}
                                  onClick={() => setOpenWant(open ? null : player.id)}
                                >
                                  想玩 {wanted.length} 款 {open ? '▴' : '▾'}
                                </button>
                              )}
                            </div>
                            {isPicked && (
                              <label className="ngw-exempt">
                                <input
                                  type="checkbox"
                                  checked={exempt.includes(player.id)}
                                  onChange={(event) =>
                                    setExempt((current) =>
                                      event.target.checked
                                        ? [...current, player.id]
                                        : current.filter((id) => id !== player.id),
                                    )
                                  }
                                />
                                免評分（直接算 1 點）
                              </label>
                            )}
                            {open && (
                              <p className="ngw-wantlist">
                                {wanted.map((name, index) => (
                                  <span key={name} className={games.includes(name) ? 'on' : ''}>
                                    {index > 0 ? '、' : ''}
                                    {gameName.get(name) ?? name}
                                    {games.includes(name) ? '（本場指定）' : ''}
                                  </span>
                                ))}
                              </p>
                            )}
                          </li>
                        )
                      })}
                      {shownPlayers.length === 0 && <li className="ngw-hint">找不到符合的玩家。</li>}
                    </ul>
                  )}
                </section>
              )}

              {step === TOOL_STEP && (
                <section className="ngw-sec">
                  <SectionHelp
                    tag="h3"
                    noteClass="ngw-hint"
                    title="4. 小工具（可跳過）"
                    help="要在這場聚會的房間用遊戲桌工具（資源計數器、計分表等）嗎？選要用的，按「下一步」會逐個設定（和主畫面小工具一樣）；不想現在設，設定頁直接按「下一步」跳過，進房間按「開新桌」再設。計時器不用設定。"
                  />
                  <label className="ngw-linkopt">
                    <input
                      type="radio"
                      name="ngw-tools"
                      checked={!wantTools}
                      onChange={() => setWantTools(false)}
                    />
                    不需要
                  </label>
                  <label className="ngw-linkopt">
                    <input
                      type="radio"
                      name="ngw-tools"
                      checked={wantTools}
                      onChange={() => setWantTools(true)}
                    />
                    需要，加入工具
                  </label>
                  {wantTools && (
                    <ul className="ngw-toolpick">
                      {ALL_TOOLS.map((tool) => (
                        <li key={tool}>
                          <label className={tools.includes(tool) ? 'on' : ''}>
                            <input
                              type="checkbox"
                              checked={tools.includes(tool)}
                              onChange={() => toggleTool(tool)}
                            />
                            <span>
                              {TOOL_INFO[tool].icon} {TOOL_INFO[tool].label}
                              <small>{TOOL_INFO[tool].hint}</small>
                            </span>
                          </label>
                        </li>
                      ))}
                    </ul>
                  )}
                  {wantTools && tools.length === 0 && (
                    <p className="ngw-hint">還沒勾工具；不勾就等於不加入。</p>
                  )}
                  {wantTools && tools.length > 0 && otherPicked.length + 1 < 2 && (
                    <p className="ngw-hint">參加者不到 2 人，玩家名單要進房間再加。</p>
                  )}
                </section>
              )}

              {setupKind && (
                <section className="ngw-sec">
                  <SectionHelp
                    tag="h3"
                    noteClass="ngw-hint"
                    title={`${step}. ${TOOL_INFO[setupKind].label}設定（可跳過）`}
                    help={noteList.length > 0 ? noteList.join(' ') : undefined}
                  />
                  <p className="ngw-hint">
                    {setupKind === 'dice' ? '目前：' : '目前已選：'}
                    {setupText(setupKind)}
                    {(setupKind === 'dice' ? diceCfg : setupKind === 'resource' ? resTpl : scoreTpl)
                      ? '。重新設定會取代；這樣可以就按下面的「下一步」。'
                      : '。不想現在設，直接按下面的「下一步」跳過。'}
                  </p>
                  <div className="gt-root">
                    <HelpScope api={helpApi}>
                      {setupKind === 'dice' ? (
                        <DiceSetup key="dice" onNext={pickDice} />
                      ) : (
                        <ScoreSheetTool
                          key={setupKind}
                          tool={setupKind}
                          pickLabel="選用這份"
                          onPick={(tpl) => pickSheet(setupKind, tpl)}
                          onExit={goBack}
                          gameBgg={games[0] ?? null}
                          gameName={games[0] ? (gameName.get(games[0]) ?? games[0]) : ''}
                        />
                      )}
                    </HelpScope>
                  </div>
                </section>
              )}

              {step === LAST_STEP && (
                <section className="ngw-sec">
                  <h3>確認聚會</h3>
                  <ul className="ngw-confirm">
                    <li>
                      <b>日期</b>
                      <span>{date}</span>
                    </li>
                    <li>
                      <b>場次</b>
                      <span>
                        {title.trim()}
                        {note.trim() ? `（${note.trim()}）` : ''}
                      </span>
                    </li>
                    <li>
                      <b>遊戲</b>
                      <span>{games.map((name) => gameName.get(name) ?? name).join('、')}</span>
                    </li>
                    <li>
                      <b>參加者</b>
                      <span>
                        {picked.length === 0
                          ? '沒有（用聚會連結報到）'
                          : `${picked.length} 人（會自動成為 VIP 並計入集點）`}
                      </span>
                    </li>
                    <li>
                      <b>小工具</b>
                      <span>
                        {wantTools && tools.length > 0
                          ? tools
                            .map((tool) =>
                              tool === 'timer' || tool === 'round'
                                ? TOOL_INFO[tool].label
                                : `${TOOL_INFO[tool].label}：${setupText(tool)}`,
                            )
                            .join('；')
                          : '不加入'}
                      </span>
                    </li>
                  </ul>
                  {isTest && <p className="ngw-hint">這是測試場，不會增加已玩次數。</p>}
                </section>
              )}

              {step === LAST_STEP && (
                <section className="ngw-sec">
                  <SectionHelp
                    tag="h3"
                    noteClass="ngw-hint"
                    title="聚會連結與人數上限"
                    help="連結可用名額＝人數上限 − 出席名單人數（含管理者）。按「建立聚會」後，這個視窗會出現「分享聚會連結」與「顯示 QR Code」。"
                  />
                  {attempted && stepErrors.link && <p className="ngw-error">{stepErrors.link}</p>}
                  <label className={`ngw-linkopt ${linkAllowed ? '' : 'off'}`}>
                    <input
                      type="checkbox"
                      checked={linkOn}
                      disabled={!linkAllowed}
                      onChange={(event) => setMakeLink(event.target.checked)}
                    />
                    建立聚會連結（讓大家自己報到）
                  </label>
                  {!linkAllowed && (
                    <p className="ngw-hint">
                      {games.length === 0
                        ? '要先指定至少一款遊戲才能建立連結。'
                        : '聚會連結只在聚會當天有效，補登過去的聚會不需要連結。'}
                    </p>
                  )}
                  {linkOn && (
                    <label className="ngw-field">
                      <span>人數上限（含出席名單上的人與管理者，1～500）</span>
                      <input
                        type="number"
                        inputMode="numeric"
                        min={1}
                        max={500}
                        value={capacity}
                        onChange={(event) => setCapacity(event.target.value)}
                      />
                    </label>
                  )}
                </section>
              )}

              {error && <p className="ngw-error">{error}</p>}
            </div>

            <div className="ngw-stepbar" aria-label={`第 ${step} 步，共 ${LAST_STEP} 步`}>
              <span>
                第 {step}／{LAST_STEP} 步：{STEP_NAMES[step - 1]}
              </span>
              <i style={{ width: `${(step / LAST_STEP) * 100}%` }} />
            </div>
            <div className="ngw-footer">
              {step === 1 ? (
                <button
                  type="button"
                  className="ngw-cancel"
                  disabled={busy}
                  onClick={() => void requestClose()}
                >
                  取消
                </button>
              ) : (
                <button type="button" className="ngw-cancel" disabled={busy} onClick={goBack}>
                  上一步
                </button>
              )}
              {step < LAST_STEP ? (
                <button type="button" className="ngw-primary" disabled={busy} onClick={goNext}>
                  下一步
                </button>
              ) : (
                <button type="button" className="ngw-primary" disabled={busy} onClick={() => void submit()}>
                  {busy ? '建立中…' : '建立聚會'}
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>,
    document.body,
  )
}
