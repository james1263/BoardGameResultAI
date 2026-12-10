import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { cellValue, type GameTableData } from '../lib/gameTable'
import { endTv, isFilled, lateRows, clearMyTv, resetTv, revealedTotal, rowRevealed, setMyTv, startTv, tvStatus, usePresence, useTvStatus } from '../lib/scoreReveal'
import { fmt, rowPoints } from '../lib/scoreSheet'
import ScoreRace, { Confetti, HorsePawn, MOVE_MS, PLAYER_COLORS, SoundBtn, loadStyle, type RaceLane } from './ScoreRace'
import { photoFinish, pickLine, stepEvents } from '../lib/raceEvents'
import { playFx } from '../lib/raceFx'
import ScoreLine, { type LineSeries } from './ScoreLine'
import { getKeypad, kpArmed, kpClose, subscribeKeypad } from '../lib/scoreKeypad'
import '../styles/score-race.css'

// 分數顯示（2026-12-08 使用者決定：不再有「賽馬｜折線圖｜兩者」分頁，固定顯示兩者；第二版版面）：
// 右邊橢圓賽馬軌道（置中，右下角有「重播」鈕），左上總分排行（名次、名字、總分），左下折線圖。
// 只算「所有在場玩家都填完」的項目（revealAll＝終局，全部算）。聚會房間的計分頁與終局記分板共用。
// 〔使用者決定 2026-12-09〕電視轉播（取代先前的終局轉播列）：最後三分之一全部填完的那一刻，一台電視蓋住跑道和分數條，
// 螢幕是橫向跑道的特寫（馬的位置依分數），自動播短動畫跑出結果，字幕在電視下方（💬 鈕可關字幕）；電視播完才放出分數。
// 重播鈕也用電視：從 0 分一項一項播到目前結果。第一版沒有「跳過」（要所有人都點才能跳過，需要新 SQL，之後再做）。
// 每個項目 2.2 秒（以前 1.2、1.5 秒，使用者覺得棋子像噴出去）。
const STEP_MS = 2200
// 電視打開後先停一下，讓大家看清楚起跑位置
const TV_START_MS = 1200
const TV_END_MS = 2000
// 〔使用者決定 2026-12-10，規則 196 ③〕馬頭特寫：倒數第二項揭曉時第一名與其他人差 CLOSE_NEAR 分內（含），從該項起進特寫；
// 否則最後一項揭曉後差 CLOSE_FINAL 分內（含），從最後一項起進特寫。特寫的鏡頭只框「暫時第一名往下 CLOSE_NEAR 分」，更落後的馬在畫面外，追上時從左邊滑進來。
const CLOSE_NEAR = 5
const CLOSE_FINAL = 3
const TV_END_CLOSE_MS = 3000 // 特寫的結尾（衝線）多留一點
const CLOSE_LEAD_X = 250 // 特寫：第一名的馬頭在畫面的位置
const CLOSE_PX = 46 // 特寫：每 1 分的距離（5 分 ≈ 230）
const CLOSE_TAPE_X = 292 // 終點線白布條
// 電視兩段式移動：第一段（跑向香蕉皮／跳台）佔每一項時間的比例
const TV_RUN = 0.38
// 〔使用者決定 2026-12-09，規則 185③ 補充〕補播：鍵盤開著或賽馬不在畫面時揭曉的項目，下次看到賽馬時從「上次看到的位置」一項一項補跑到現在
const CATCH_MAX = 5 // 最多補最近 5 項，更早的直接跳到現在
const CATCH_START_MS = 700
const CATCH_STEP_MS = 900
const CATCH_TWEEN_MS = 800
const CATCH_TAIL_MS = 1200
// 重播賽道（只播跑道，不開電視）：比補播再快一點
const REPLAY_START_MS = 500
const REPLAY_STEP_MS = 750
const REPLAY_TWEEN_MS = 650
const REPLAY_TAIL_MS = 900
// 〔使用者決定 2026-12-09，規則 186〕鍵盤開著時有項目揭曉：鍵盤上方浮出迷你賽況（半透明、點擊穿透），這麼久後淡掉
const MINI_SHOW_MS = 3000
// 管理員強制跳過：把「強制」標記留 3 秒，讓其他手機有時間收到
const FORCE_MS = 3000
// 〔使用者決定 2026-12-09〕字幕可關閉，存這支手機的瀏覽器，預設開；關了馬照跑
const CAP_KEY = 'boardgame-race-caption'
function loadCap(): boolean {
  try {
    return localStorage.getItem(CAP_KEY) !== '0'
  } catch {
    return true
  }
}

type TvState = { seq: number[]; k: number; go: boolean; ended: boolean; close: boolean }

export default function ScoreViz({
  table,
  selP,
  nameOf,
  order,
  revealAll = false,
  isAdmin = false,
}: {
  table: GameTableData
  selP: string | number | null
  // 座位順序（顏色依它；和計分紙傳同一份）。沒傳就用桌上的順序
  order?: GameTableData['players']
  nameOf?: (p: GameTableData['players'][number]) => string
  // 終局：全部揭曉。否則只算「所有在場玩家都填完」的項目
  revealAll?: boolean
  // 管理員：電視多一顆「強制跳過」（一按就結束所有人的電視）
  isAdmin?: boolean
}) {
  useTvStatus(table.id) // 電視播放中／播完要重畫
  const [tv, setTv] = useState<TvState | null>(null)
  const timer = useRef<number | null>(null)
  const [caption, setCaption] = useState<string | null>(null)
  const [capOn, setCapOn] = useState(loadCap)
  const autoRef = useRef<() => void>(() => undefined)
  const holdRef = useRef(false)

  // ── 電視跳過（規則 185①）──
  const [auto, setAuto] = useState(false) // 目前的電視是「自動播」（要等大家跳過）；重播只有自己看，按跳過直接結束
  const [skipped, setSkipped] = useState(false) // 我按過跳過了
  const [force, setForce] = useState(false) // 我（管理員）剛按過強制跳過
  const forceTimer = useRef<number | null>(null)
  const closeRef = useRef<() => void>(() => undefined)
  const pres = usePresence(table.id)
  const liveSet = new Set((order ?? table.players).filter((p) => !p.left).map((p) => p.id))
  const myPid = selP === null ? null : String(selP)
  // 還在看電視、還沒按跳過的其他在場玩家（座位沒離開，Presence 在名單上）
  const waiting = pres.filter((e) => e.tv === 'playing' && e.player !== null && e.player !== myPid && liveSet.has(e.player)).length
  const forced = pres.some((e) => e.tv === 'force')

  function finishTv() {
    if (timer.current !== null) window.clearTimeout(timer.current)
    closeRef.current()
  }

  // 我的電視狀態 → Presence（沒在播就取消登記；沒座位的訪客不登記，只有管理員的強制標記例外）
  useEffect(() => {
    const mark = force ? 'force' : tv && auto ? (skipped ? 'skip' : 'playing') : null
    if (mark && (myPid !== null || mark === 'force')) setMyTv(table.id, myPid, mark)
    else clearMyTv(table.id)
  }, [tv, auto, skipped, force, myPid, table.id])

  // 結束條件：有管理員強制跳過，或我按了跳過而且已經沒有其他還在看的人
  useEffect(() => {
    if (!tv || !auto) return
    if (forced || (skipped && waiting === 0)) finishTv()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tv, auto, skipped, waiting, forced])

  function onSkip() {
    if (!auto) {
      finishTv() // 重播：只有自己看，直接結束
      return
    }
    if (isAdmin) {
      setForce(true)
      if (forceTimer.current !== null) window.clearTimeout(forceTimer.current)
      forceTimer.current = window.setTimeout(() => {
        forceTimer.current = null
        setForce(false)
      }, FORCE_MS)
      finishTv()
      return
    }
    setSkipped(true)
  }

  // ── 補播與賽況提示 ──
  const [pend, setPend] = useState<string[]>([]) // 補播中還沒「揭曉」的項目 id
  const [cu, setCu] = useState(false) // 補播中（賽馬用較短的補間時間）
  const [cuKey, setCuKey] = useState(0) // 補播開始時重建賽馬，讓它先站在上次看到的位置
  const [cuMs, setCuMs] = useState(CATCH_TWEEN_MS) // 補播或重播時棋子移動一格的時間
  const seenRef = useRef<Set<string> | null>(null) // 上次看到賽馬時已揭曉的項目 id
  const shownIdsRef = useRef<string[]>([]) // 現在已揭曉的項目 id（每次重畫更新）
  const revealAllRef = useRef(false)
  const tvBusyRef = useRef(false)
  const ioRef = useRef(typeof IntersectionObserver === 'undefined') // 賽馬區塊在畫面內
  const seeingRef = useRef(true) // 真的看得到：在畫面內且沒開著數字鍵盤（iOS 鍵盤蓋住也算在畫面內，所以另外看有沒有輸入框在打字）
  const ioObs = useRef<IntersectionObserver | null>(null)
  const cuTimer = useRef<number | null>(null)
  // 迷你賽況：snapRef＝算出「某組已揭曉項目」每位玩家的淨分；flashedRef＝上次已為幾項沒看到的揭曉閃過；miniToRef＝迷你賽況目前顯示的分數
  const [mini, setMini] = useState<MiniState | null>(null)
  const snapRef = useRef<((ids: Set<string>) => MiniSnap) | null>(null)
  const flashedRef = useRef(0)
  const miniToRef = useRef<MiniSnap | null>(null)
  const miniTimer = useRef<number | null>(null)

  // 補播／重播共用：ids 先當作沒揭曉，每隔 stepMs 揭曉一項，棋子從目前位置（重播＝0 分）依序跑過去
  const runCatchUp = useCallback((ids: string[], startMs: number, stepMs: number, tailMs: number, tweenMs: number) => {
    if (cuTimer.current !== null) window.clearTimeout(cuTimer.current)
    setCuKey((k) => k + 1)
    setCuMs(tweenMs)
    setCu(true)
    setPend(ids)
    let left = ids.length
    const step = () => {
      setPend((q) => q.slice(1))
      left -= 1
      cuTimer.current = window.setTimeout(
        left > 0
          ? step
          : () => {
              cuTimer.current = null
              setCu(false)
            },
        left > 0 ? stepMs : tailMs,
      )
    }
    cuTimer.current = window.setTimeout(step, startMs)
  }, [])

  const evalSeeing = useCallback(() => {
    // 自製數字鍵盤開著也算「在打字」（鍵盤蓋住下面的賽馬）
    const typing = getKeypad().open || document.activeElement instanceof HTMLInputElement
    const now = ioRef.current && !typing
    const was = seeingRef.current
    seeingRef.current = now
    if (!now || was) return
    // 剛從看不到變成看得到
    const cur = shownIdsRef.current
    // 再來一局：分數清掉後，已不在「已揭曉」裡的項目要從「看過的」拿掉，下次填完才會再算新的
    const seen = seenRef.current ? new Set([...seenRef.current].filter((id) => cur.includes(id))) : seenRef.current
    seenRef.current = new Set(cur)
    if (!seen || revealAllRef.current || tvBusyRef.current) return
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    const missed = cur.filter((id) => !seen.has(id)).slice(-CATCH_MAX)
    if (missed.length === 0) return
    runCatchUp(missed, CATCH_START_MS, CATCH_STEP_MS, CATCH_TAIL_MS, CATCH_TWEEN_MS)
  }, [runCatchUp])

  // 賽馬區塊的元素：監看它在不在畫面內
  const attach = useCallback(
    (el: HTMLElement | null) => {
      ioObs.current?.disconnect()
      ioObs.current = null
      if (!el || typeof IntersectionObserver === 'undefined') return
      const o = new IntersectionObserver(
        ([e]) => {
          ioRef.current = e.isIntersecting && (e.intersectionRatio >= 0.3 || e.intersectionRect.height >= 200)
          evalSeeing()
        },
        { threshold: [0, 0.3, 0.6, 1] },
      )
      o.observe(el)
      ioObs.current = o
    },
    [evalSeeing],
  )

  // 輸入框獲得或失去焦點＝鍵盤開或收
  useEffect(() => {
    let t: number | null = null
    const onIn = () => evalSeeing()
    const onOut = () => {
      if (t !== null) window.clearTimeout(t)
      t = window.setTimeout(evalSeeing, 80)
    }
    document.addEventListener('focusin', onIn)
    document.addEventListener('focusout', onOut)
    return () => {
      document.removeEventListener('focusin', onIn)
      document.removeEventListener('focusout', onOut)
      if (t !== null) window.clearTimeout(t)
    }
  }, [evalSeeing])
  // 自製鍵盤開、關：重新判斷看不看得到（收起來而且賽馬在畫面內，就補播剛才沒看到的）
  useEffect(() => subscribeKeypad(evalSeeing), [evalSeeing])

  // 每次重畫後：看得到就把「看過的」更新到現在；看不到（鍵盤開著）而且有新揭曉的項目，就在鍵盤上方浮出迷你賽況（終局全部揭曉、電視播放中都不需要）
  useEffect(() => {
    const cur = shownIdsRef.current
    if (!seenRef.current) seenRef.current = new Set(cur)
    if (revealAllRef.current || seeingRef.current) {
      seenRef.current = new Set(cur)
      flashedRef.current = 0
      return
    }
    // 再來一局：分數清掉後，把已不在「已揭曉」裡的項目從「看過的」與計數拿掉，否則新填的項目會被當成看過、不會浮出賽況
    if (seenRef.current.size > 0 && [...seenRef.current].some((id) => !cur.includes(id))) {
      seenRef.current = new Set([...seenRef.current].filter((id) => cur.includes(id)))
      flashedRef.current = 0
    }
    const seen = seenRef.current
    const n = cur.filter((id) => !seen.has(id)).length
    if (n <= flashedRef.current) return
    flashedRef.current = n
    const snap = snapRef.current
    // 〔使用者決定 2026-12-09〕手機上某一項全部玩家都填完（賽馬不在畫面內或鍵盤開著）就立刻浮出，不要求輸入框還有焦點（點別處收鍵盤後資料才存，那時焦點已不在輸入框）
    if (!snap || tvBusyRef.current || !window.matchMedia?.('(pointer: coarse)').matches) return
    // 〔規則 195〕自製鍵盤開著：只有「我剛離開存了分數的格子」之後揭曉的項目，才把鍵盤區換成賽道轉播；
    // 別人填完的不打斷我打字（等鍵盤收起、賽馬在畫面內時由補播呈現）
    const pad = getKeypad()
    if (pad.open && !kpArmed()) return
    const to = snap(new Set(cur))
    const from = miniToRef.current ?? snap(seen)
    miniToRef.current = to
    setMini((prev) => ({ key: (prev?.key ?? 0) + 1, from, to, }))
    if (miniTimer.current !== null) window.clearTimeout(miniTimer.current)
    miniTimer.current = window.setTimeout(() => {
      miniTimer.current = null
      miniToRef.current = null
      setMini(null)
    }, MINI_SHOW_MS)
  })

  const rows = table.scoreRows
  const live = (order ?? table.players).filter((p) => !p.left)
  const lateIds = lateRows(table).map((r) => r.id)
  const lateDone = lateIds.length > 0 && live.length >= 2 && live.every((p) => lateRows(table).every((r) => isFilled(table, p.id, r)))

  // 最後三分之一全部填完：開電視（先在畫面更新前把這幾項壓住，分數才不會閃出來）
  useLayoutEffect(() => {
    if (revealAll || !lateDone || tvStatus(table.id) !== undefined) return
    startTv(table.id)
    holdRef.current = true
    // 〔規則 185③〕電視開始：這支手機還開著數字鍵盤就收起來（失焦會把打到一半的數字存起來，底部「上一格｜下一格｜完成」列跟著收）
    const el = document.activeElement
    if (el instanceof HTMLInputElement) el.blur()
    kpClose() // 手機自製數字鍵盤也收起來（打到一半的數字由 ScoreGrid 存掉）
    autoRef.current()
  }, [revealAll, lateDone, table.id])

  // 最後三分之一不再是「全部填完」（清掉、再來一局）：把已播完的電視狀態清掉，下次填完才會再開電視
  useLayoutEffect(() => {
    if (!revealAll && !lateDone) resetTv(table.id)
  }, [revealAll, lateDone, table.id])

  // 離開畫面：停計時器；還在播的話放出分數，不要卡住
  useEffect(
    () => () => {
      if (timer.current !== null) window.clearTimeout(timer.current)
      if (cuTimer.current !== null) window.clearTimeout(cuTimer.current)
      if (forceTimer.current !== null) window.clearTimeout(forceTimer.current)
      clearMyTv(table.id)
      if (miniTimer.current !== null) window.clearTimeout(miniTimer.current)
      if (holdRef.current) endTv(table.id)
    },
    [table.id],
  )

  if (rows.length === 0 || live.length === 0) return null

  const liveIds = live.map((p) => p.id)
  // 〔使用者決定 2026-12-09〕最後三分之一全部填完、電視還沒開（開電視前的那一次重畫）也先壓住，賽馬與折線圖才不會在電視開始前或播放中偷跑
  const preHold = !revealAll && lateDone && tvStatus(table.id) === undefined
  const shownRow = rows.map((row) => revealAll || (rowRevealed(table, row, liveIds) && !(preHold && lateIds.includes(row.id))))
  shownIdsRef.current = rows.filter((_, i) => shownRow[i]).map((r) => r.id)
  revealAllRef.current = revealAll
  tvBusyRef.current = tv !== null || tvStatus(table.id) === 'playing'
  // 補播中：還沒輪到的項目先當作沒揭曉（賽馬、折線圖、排行都只算 shownEff）
  const shownEff = rows.map((row, i) => shownRow[i] && !pend.includes(row.id))
  // 電視要播的項目：已揭曉的，加上電視壓住的最後三分之一（照項目順序）
  const rawIdx = rows.map((_, i) => i).filter((i) => shownRow[i] || (lateDone && lateIds.includes(rows[i].id)))

  const nameFor = (p: GameTableData['players'][number]) => (nameOf ? nameOf(p) : p.name)
  // 迷你賽況用：算出「某組已揭曉項目」時的賽馬排行與折線圖資料（和主畫面的 lanes、series 同一套算法）
  snapRef.current = (ids) => ({
    lanes: live.map((p) => {
      let filled = 0
      let pendingPen = 0
      rows.forEach((row) => {
        if (ids.has(row.id)) filled += 1
        else if (row.sign === -1) pendingPen += 1
      })
      const net = rows.reduce((sum, row) => (ids.has(row.id) ? sum + rowPoints(row, cellValue(table, row, p.id)) : sum), 0)
      return { p: p.id, name: nameFor(p), net, filled, total: rows.length, pendingPen }
    }),
    series: live.map((p, idx) => {
      let sum = 0
      const pts = [{ i: 0, v: 0 }]
      rows.forEach((row, ri) => {
        if (!ids.has(row.id)) return
        sum += rowPoints(row, cellValue(table, row, p.id))
        pts.push({ i: ri + 1, v: sum })
      })
      return { id: p.id, name: nameFor(p), color: PLAYER_COLORS[idx % PLAYER_COLORS.length], pts }
    }),
  })
  const pointsAt = (pid: string, ri: number) => rowPoints(rows[ri], cellValue(table, rows[ri], pid))
  // 依 seq 揭曉到第 k 項時的淨分
  const netAt = (pid: string, seq: number[], k: number) => seq.slice(0, k).reduce((sum, ri) => sum + pointsAt(pid, ri), 0)
  const leadersAt = (seq: number[], k: number) => {
    const nets = live.map((p) => ({ p, net: netAt(p.id, seq, k) }))
    const top = Math.max(...nets.map((x) => x.net))
    return nets.filter((x) => x.net === top).map((x) => x.p)
  }
  // 剛揭曉第 s 項（1 起算）的轉播字幕：跳台 → 新的第一名 → 被扣分（香蕉皮）→ 跨圈 → 這項最高分。同一類事件有幾句台詞輪流用
  function captionAt(seq: number[], s: number): string {
    const ri = seq[s - 1]
    const ev = stepEvents(
      live.map((p) => netAt(p.id, seq, s - 1)),
      live.map((p) => netAt(p.id, seq, s)),
    )
    const seed = s + ri
    const ji = ev.findIndex((e) => e.jump)
    if (ji >= 0) return pickLine('jump', seed, { n: nameFor(live[ji]) })
    const before = leadersAt(seq, s - 1)
    const after = leadersAt(seq, s)
    if (s > 1 && after.length === 1 && !(before.length === 1 && before[0].id === after[0].id)) return pickLine('lead', seed, { n: nameFor(after[0]) })
    const gains = live.map((p) => ({ p, pts: pointsAt(p.id, ri) }))
    const worst = gains.reduce((a, b) => (b.pts < a.pts ? b : a))
    if (worst.pts < 0) return pickLine('banana', seed, { n: nameFor(worst.p), d: fmt(-worst.pts) })
    const li = ev.findIndex((e) => e.lap > 0)
    if (li >= 0) return pickLine('lap', seed, { n: nameFor(live[li]), l: ev[li].lap })
    const best = gains.reduce((a, b) => (b.pts > a.pts ? b : a))
    if (best.pts > 0) {
      const bi = ev.findIndex((e) => e.boost)
      if (bi >= 0) return pickLine('boost', seed, { n: nameFor(live[bi]), d: fmt(best.pts) })
      return `👏 ${nameFor(best.p)} 這一項拿了 ${fmt(best.pts)} 分`
    }
    return pickLine('none', seed, {})
  }

  function toggleCap() {
    const next = !capOn
    setCapOn(next)
    try {
      localStorage.setItem(CAP_KEY, next ? '1' : '0')
    } catch {
      // 存不了就算了
    }
  }

  // 播電視：seq＝要播的項目順序，k0＝從第幾項之後開始（前面的馬先站在那個位置）；hold＝播完要放出被壓住的分數
  function playTv(seq: number[], k0: number, hold: boolean) {
    if (timer.current !== null) window.clearTimeout(timer.current)
    let k = k0
    // 特寫從第幾項揭曉起開始（-1＝不進特寫）。資料在開播前就齊了，所以可以先算好
    const n = seq.length
    const gapAt = (kk: number) => {
      const nets = live.map((p) => netAt(p.id, seq, kk)).sort((a, b) => b - a)
      return nets.length >= 2 ? nets[0] - nets[1] : 99
    }
    let closeK = -1
    if (k0 < n) {
      if (n >= 2 && gapAt(n - 1) <= CLOSE_NEAR) closeK = Math.max(k0, n - 1)
      else if (gapAt(n) <= CLOSE_FINAL) closeK = Math.max(k0, n)
    }
    const isClose = (kk: number) => closeK >= 0 && kk >= closeK
    setAuto(hold)
    setSkipped(false)
    setTv({ seq, k, go: false, ended: false, close: isClose(k) })
    setCaption(isClose(k) ? '🔍 分數咬得很緊，鏡頭拉近！' : '🐎 各就各位……')
    const close = () => {
      timer.current = null
      setTv(null)
      setCaption(null)
      setAuto(false)
      setSkipped(false)
      if (hold) {
        holdRef.current = false
        endTv(table.id)
      }
    }
    closeRef.current = close
    const tick = () => {
      k += 1
      if (k > seq.length) {
        setTv({ seq, k: seq.length, go: false, ended: true, close: closeK >= 0 })
        const lead = leadersAt(seq, seq.length).map(nameFor).join('、')
        const tight = photoFinish(live.map((p) => netAt(p.id, seq, seq.length)))
        setCaption(closeK >= 0 ? `🎀 衝過終點線！${lead} 獲勝！` : tight ? `📸 貼身肉搏！照片判定，${lead} 獲勝！` : `🏆 ${lead} 獲勝！`)
        timer.current = window.setTimeout(close, closeK >= 0 ? TV_END_CLOSE_MS : TV_END_MS)
      } else {
        setTv({ seq, k, go: true, ended: false, close: isClose(k) })
        setCaption(k === closeK && k > k0 ? `🔍 鏡頭拉近！${captionAt(seq, k)}` : captionAt(seq, k))
        timer.current = window.setTimeout(tick, STEP_MS)
      }
    }
    timer.current = window.setTimeout(tick, TV_START_MS)
  }
  // 自動播：從「前 2/3」之後開始，只播最後三分之一
  autoRef.current = () => {
    const pre = rawIdx.filter((i) => !lateIds.includes(rows[i].id))
    const late = rawIdx.filter((i) => lateIds.includes(rows[i].id))
    playTv([...pre, ...late], pre.length, true)
  }
  // 重播只播賽道（不開電視）：已揭曉的項目從 0 分開始依序揭曉，棋子與折線圖一起跑
  const replay = () => {
    const ids = rows.filter((_, i) => shownRow[i]).map((r) => r.id)
    if (ids.length > 0) runCatchUp(ids, REPLAY_START_MS, REPLAY_STEP_MS, REPLAY_TAIL_MS, REPLAY_TWEEN_MS)
  }

  // 重播電視（含馬頭特寫）：和自動播同一段（前面的項目當起跑位置、播最後三分之一），只有自己看，有跳過鈕，不影響分數的壓住與放出
  const replayLate = rawIdx.filter((i) => lateIds.includes(rows[i].id))
  const replayTv = () => {
    if (replayLate.length === 0) return
    const pre = rawIdx.filter((i) => !lateIds.includes(rows[i].id))
    playTv([...pre, ...replayLate], pre.length, false)
  }

  const netOf = (pid: string) =>
    pend.length === 0
      ? revealedTotal(table, pid, liveIds, revealAll)
      : rows.reduce((sum, row, ri) => (shownEff[ri] ? sum + rowPoints(row, cellValue(table, row, pid)) : sum), 0)

  const lanes: RaceLane[] = live.map((p) => {
    let filled = 0
    let pendingPen = 0
    rows.forEach((row, ri) => {
      if (shownEff[ri]) filled += 1
      else if (row.sign === -1) pendingPen += 1
    })
    return { p: p.id, name: nameFor(p), net: netOf(p.id), filled, total: rows.length, pendingPen }
  })

  const series: LineSeries[] = live.map((p, idx) => {
    let sum = 0
    const pts = [{ i: 0, v: 0 }]
    rows.forEach((row, ri) => {
      if (!shownEff[ri]) return
      sum += rowPoints(row, cellValue(table, row, p.id))
      pts.push({ i: ri + 1, v: sum })
    })
    return { id: p.id, name: nameFor(p), color: PLAYER_COLORS[idx % PLAYER_COLORS.length], pts }
  })

  // 賽馬至少要 2 位玩家；不夠人就只顯示折線圖
  const raceOk = lanes.length >= 2 && lanes[0]?.total !== 0

  return (
    <section ref={attach} className={`sv-root${tv && raceOk ? ' has-tv' : ''}`} aria-label="分數顯示">
      {raceOk ? (
        <ScoreRace
          key={`race-${cuKey}`}
          lanes={lanes}
          selP={selP}
          rowCount={rows.length}
          moveMs={cu ? cuMs : MOVE_MS}
          below={<ScoreLine series={series} k={rows.length} selP={selP} mini />}
          corner={
            <>
              <button type="button" className="sv-replay" aria-label="重播賽道" disabled={!shownRow.some(Boolean) || tv !== null || cu} onClick={replay}>
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M3 12a9 9 0 1 0 3-6.7" />
                  <path d="M3 4v5h5" />
                </svg>
              </button>
              <button type="button" className="sv-replay" aria-label="重播電視（含馬頭特寫）" disabled={replayLate.length === 0 || tv !== null || cu || tvStatus(table.id) === 'playing'} onClick={replayTv}>
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <rect x="3" y="7" width="18" height="12" rx="2" />
                  <path d="M8 3l4 4 4-4" />
                  <path d="M10 11l4 2-4 2z" />
                </svg>
              </button>
            </>
          }
        />
      ) : (
        <ScoreLine series={series} k={rows.length} selP={selP} />
      )}
      {mini && !tv && <MiniRace key={`mini-${mini.key}`} mini={mini} />}
      {tv && raceOk && (
        <TvSet
          tv={tv}
          live={live}
          nameFor={nameFor}
          netAt={netAt}
          caption={capOn ? caption : null}
          capOn={capOn}
          onToggleCap={toggleCap}
          skipLabel={(!auto || isAdmin || myPid !== null) ? (!auto ? '跳過' : isAdmin ? '強制跳過' : '跳過') : null}
          skipped={auto && skipped && !isAdmin}
          waiting={waiting}
          onSkip={onSkip}
        />
      )}
    </section>
  )
}

// 一台電視：螢幕是橫向跑道特寫（一位玩家一條跑道，馬依分數排位置）；下方是轉播字幕與 💬 鈕
function TvSet({
  tv,
  live,
  nameFor,
  netAt,
  caption,
  capOn,
  onToggleCap,
  skipLabel,
  skipped,
  waiting,
  onSkip,
}: {
  tv: TvState
  live: GameTableData['players']
  nameFor: (p: GameTableData['players'][number]) => string
  netAt: (pid: string, seq: number[], k: number) => number
  caption: string | null
  capOn: boolean
  onToggleCap: () => void
  // 跳過鈕：null＝不顯示（沒座位的訪客）；skipped＝我按過了，改顯示「等 N 人」
  skipLabel: string | null
  skipped: boolean
  waiting: number
  onSkip: () => void
}) {
  // 〔使用者決定 2026-12-10〕電視一律用羊毛氈馬（質感比向量馬好）；賽道選「圓點」時電視也維持圓點
  const kind = loadStyle() === 'dot' ? 'dot' : 'felt'
  const setRef = useRef<HTMLDivElement | null>(null)
  // 〔規則 185③〕電視出現時捲進畫面中央；等鍵盤收起、畫面高度回復後再捲（尊重減少動態效果）
  useEffect(() => {
    const t = window.setTimeout(() => {
      const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      setRef.current?.scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' })
    }, 350)
    return () => window.clearTimeout(t)
  }, [])
  const n = live.length
  // 〔規則 196④〕電視裡是 2.5D：第 0 位在最遠、最後一位在最近；越近越大，近的馬會擋住遠的馬。
  const W = 320
  const H = 260
  const CX = W / 2
  const GY = 70 // 地面（跑道）的上緣
  const bandH = (H - GY) / n
  const back = n <= 2 ? 0.66 : 0.55 // 最遠那匹相對最近那匹的大小
  const crowd = n <= 3 ? 1 : n <= 5 ? 0.82 : 0.66 // 人多就整體縮一點，不然全疊在一起
  const w = (kind === 'felt' ? 130 : 150) * crowd
  // 〔規則 196 ③〕馬頭特寫：馬放大到只看得到頭與脖子，頭的位置＝第一名在 CLOSE_LEAD_X、每落後 1 分往左 CLOSE_PX；落後超過 5 分左右就在畫面外
  const close = tv.close
  const wc = (kind === 'felt' ? 250 : 280) * crowd
  const first = (p: GameTableData['players'][number]) => Array.from(nameFor(p) || '?')[0]
  const firstCount = new Map<string, number>()
  for (const p of live) firstCount.set(first(p), (firstCount.get(first(p)) ?? 0) + 1)
  const depthAt = (y: number) => Math.min(1, Math.max(0, (y - GY) / (H - GY)))
  const startX = (y: number) => 50 - 32 * depthAt(y)
  const goalX = (y: number) => 270 + 32 * depthAt(y)
  // 整場動畫用同一把尺：全程最低分到最高分
  const all: number[] = []
  for (let k = 0; k <= tv.seq.length; k++) for (const p of live) all.push(netAt(p.id, tv.seq, k))
  const lo = Math.min(0, ...all)
  const hi = Math.max(1, ...all)
  // d＝遠近（0 最遠、1 最近）：遠的跑道水平範圍窄一點
  const xOf = (v: number, d: number) => CX + ((Math.min(hi, Math.max(lo, v)) - lo) / (hi - lo) - 0.5) * (140 + 14 * d)

  // 〔使用者決定 2026-12-10〕兩段式移動：被扣分（香蕉皮）或最後一名逆轉成第一名（跳台）時，馬先跑到前方障礙物，再滑回或跳到目標位置；
  // 其他人一段直接跑過去。disp＝每位玩家畫面上的位置與移動時間；act＝正在踩障礙物的人（phase 0 跑向障礙、1 踩上去之後）。
  const [disp, setDisp] = useState<Record<string, { v: number; dur: number }>>(() => {
    const o: Record<string, { v: number; dur: number }> = {}
    for (const p of live) o[p.id] = { v: netAt(p.id, tv.seq, tv.k), dur: 0 }
    return o
  })
  const [act, setAct] = useState<Record<string, { kind: 'banana' | 'jump'; via: number; phase: 0 | 1; id: number }>>({})
  const [boost, setBoost] = useState<Record<string, boolean>>({})
  const lastK = useRef(tv.k)
  const tms = useRef<number[]>([])
  const actId = useRef(0)
  useEffect(
    () => () => {
      tms.current.forEach((t) => window.clearTimeout(t))
    },
    [],
  )
  useEffect(() => {
    const prevK = lastK.current
    lastK.current = tv.k
    if (tv.k <= prevK) return
    const from = live.map((p) => netAt(p.id, tv.seq, prevK))
    const to = live.map((p) => netAt(p.id, tv.seq, tv.k))
    const ev = stepEvents(from, to)
    const S = STEP_MS
    const nextDisp: Record<string, { v: number; dur: number }> = {}
    const nextAct: Record<string, { kind: 'banana' | 'jump'; via: number; phase: 0 | 1; id: number }> = {}
    const finalOf: Record<string, number> = {}
    live.forEach((p, i) => {
      finalOf[p.id] = to[i]
      if (ev[i].banana || ev[i].jump) {
        actId.current += 1
        // 特寫時鏡頭跟著第一名，先衝到前方障礙物會一路衝出畫面、穿過終點線再退回來，所以特寫不跑第一段：障礙物放在目標位置，馬直接移過去
        const via = tv.close ? to[i] : ev[i].via
        nextDisp[p.id] = { v: via, dur: tv.close ? S * 0.9 : S * TV_RUN }
        nextAct[p.id] = { kind: ev[i].banana ? 'banana' : 'jump', via, phase: 0, id: actId.current }
      } else {
        nextDisp[p.id] = { v: to[i], dur: S * 0.9 }
      }
    })
    setDisp((cur) => ({ ...cur, ...nextDisp }))
    const ids = Object.keys(nextAct)
    if (ids.length > 0) {
      setAct((cur) => ({ ...cur, ...nextAct }))
      if (ids.some((id) => nextAct[id].kind === 'banana')) playFx('banana', S * TV_RUN)
      if (ids.some((id) => nextAct[id].kind === 'jump')) playFx('jump', S * TV_RUN)
      // 踩到之後：第二段滑回／跳到目標，並開始轉圈或跳起的動畫
      tms.current.push(
        window.setTimeout(() => {
          setDisp((cur) => {
            const m = { ...cur }
            for (const id of ids) m[id] = { v: finalOf[id], dur: S * 0.55 }
            return m
          })
          setAct((cur) => {
            const m = { ...cur }
            for (const id of ids) if (m[id]) m[id] = { ...m[id], phase: 1 }
            return m
          })
        }, S * TV_RUN),
      )
      tms.current.push(
        window.setTimeout(() => {
          setAct((cur) => {
            const m = { ...cur }
            for (const id of ids) delete m[id]
            return m
          })
        }, S * 0.98),
      )
    }
    // 加速噴射：這一項唯一最高進帳的人，身後出現速度線與火花
    const bi = ev.findIndex((e) => e.boost)
    if (bi >= 0) {
      const pid = live[bi].id
      setBoost((cur) => ({ ...cur, [pid]: true }))
      if (ids.length === 0) playFx('boost')
      tms.current.push(
        window.setTimeout(() => {
          setBoost((cur) => {
            const m = { ...cur }
            delete m[pid]
            return m
          })
        }, S * 0.95),
      )
    }
    if (ev.some((e) => e.lap > 0)) playFx('lap', S * 0.9)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tv.k])

  // 電視結尾：頒獎（皇冠、彩帶、歡呼）
  useEffect(() => {
    if (tv.ended) playFx('win')
  }, [tv.ended])
  const finalNets = live.map((p) => netAt(p.id, tv.seq, tv.k))
  const topNet = Math.max(...finalNets)
  return (
    <div ref={setRef} className="tv-set" role="img" aria-label="電視轉播">
      <div className="tv-screen">
        <svg className="tv-svg" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid meet">
          {/* 後方欄杆：馬在跑的時候往後退，才有速度感 */}
          <g className={`tv-fence${tv.go ? ' go' : ''}`} aria-hidden="true">
            {Array.from({ length: 16 }, (_, i) => (
              <line key={i} x1={i * 24} x2={i * 24} y1={GY - 18} y2={GY} />
            ))}
            <line x1={0} x2={W + 48} y1={GY - 14} y2={GY - 14} />
          </g>
          <g key={close ? 'c' : 'w'} className={close ? 'tv-cut' : undefined}>
          {live.map((p, i) => (
            <rect key={p.id} className={`tv-lane${i % 2 ? ' alt' : ''}`} x={0} y={GY + i * bandH} width={W} height={bandH} />
          ))}
          {close ? (
            // 終點線白布條：最後一項揭曉時才出現（之前鏡頭跟著暫時第一名，終點還沒到）；第一名的馬頭衝過去時被撞斷（兩段飛開）
            tv.k >= tv.seq.length && (
            <g className={`tv-tape in${tv.ended ? ' cut' : ''}`} aria-hidden="true">
              <rect className="tv-tape-a" x={CLOSE_TAPE_X - 3} y={GY - 6} width={6} height={(H - GY + 6) / 2} />
              <rect className="tv-tape-b" x={CLOSE_TAPE_X - 3} y={GY - 6 + (H - GY + 6) / 2} width={6} height={(H - GY + 6) / 2} />
            </g>
            )
          ) : (
            <>
              <line className="tv-start" x1={startX(GY)} y1={GY} x2={startX(H)} y2={H} />
              <line className="tv-goal" x1={goalX(GY)} y1={GY} x2={goalX(H)} y2={H} />
            </>
          )}
          {/* 由遠畫到近，近的自然蓋住遠的 */}
          {live.map((p, i) => {
            const t = i / Math.max(1, n - 1)
            const sc = back + (1 - back) * t
            const feet = GY + bandH * (i + 0.8)
            const net = finalNets[i]
            const color = PLAYER_COLORS[i % PLAYER_COLORS.length]
            const letter = first(p)
            // 同首字的玩家，播到終點時號碼布改顯示完整名字
            const label = tv.ended && (firstCount.get(letter) ?? 0) > 1 ? nameFor(p) : undefined
            const d = disp[p.id] ?? { v: net, dur: 0 }
            const a = act[p.id]
            const ww = close ? wc : w
            const cy = -ww * 0.3 // 馬身中心（腳踩在 0）
            const shiftX = close && kind !== 'dot' ? -ww * 0.38 : 0 // 特寫：馬頭放在原點，身體往左拖
            const hx = close ? (tv.ended && net === topNet ? CLOSE_TAPE_X + 12 : CLOSE_LEAD_X + (d.v - topNet) * CLOSE_PX) : xOf(d.v, t)
            const obsX = close ? CLOSE_LEAD_X + (a ? (a.via - topNet) * CLOSE_PX : 0) : a ? xOf(a.via, t) : 0
            const pill = fmt(net)
            const pfs = ww * 0.08
            const pw = pill.length * pfs * 0.62 + pfs * 0.9
            return (
              <g key={p.id}>
                {a && (
                  <g key={`obs-${a.id}`} className={`tv-obs${a.phase === 1 ? ' fade' : ''}`} transform={`translate(${obsX} ${feet - 8 * sc}) scale(${3.4 * sc * crowd})`} aria-hidden="true">
                    {a.kind === 'banana' ? (
                      <>
                        <path d="M-7 1 Q-4 -7 6 -4 Q8 -3 7 -1 Q0 -2 -3 4 Q-6 5 -7 1 Z" fill="none" stroke="#ffffff" strokeWidth={2.4} strokeLinejoin="round" opacity={0.85} />
<path d="M-7 1 Q-4 -7 6 -4 Q8 -3 7 -1 Q0 -2 -3 4 Q-6 5 -7 1 Z" fill="#f6d33a" stroke="#a87b00" strokeWidth={0.8} strokeLinejoin="round" />
                        <path d="M6 -4 L8.5 -6.5" stroke="#6b4a00" strokeWidth={1.3} strokeLinecap="round" />
                        <path d="M-3 4 L-5.5 7.5 M-5 3 L-8.5 5.5" stroke="#f6d33a" strokeWidth={1.6} strokeLinecap="round" />
                      </>
                    ) : (
                      <>
                        <path d="M-8 4 L8 4 L8 -4 Z" fill="#b9854a" stroke="#6b4a2a" strokeWidth={0.8} strokeLinejoin="round" />
                        <path d="M-1 4 L3 0.2 M3 4 L6 1" stroke="#f3e2c0" strokeWidth={1} strokeLinecap="round" />
                      </>
                    )}
                  </g>
                )}
                <g className="tv-h" style={{ transform: `translate(${hx}px, ${feet}px) scale(${sc})`, transitionDuration: `${close && tv.ended ? 1100 : Math.round(d.dur)}ms` }}>
                  <g transform={shiftX ? `translate(${shiftX} 0)` : undefined}>
                    {boost[p.id] && (
                      <g className="sr-boost" transform={`translate(0 ${cy}) scale(-1 1)`} aria-hidden="true">
                        <line x1={ww * 0.4} x2={ww * 0.72} y1={-ww * 0.08} y2={-ww * 0.08} />
                        <line x1={ww * 0.46} x2={ww * 0.86} y1={ww * 0.03} y2={ww * 0.03} />
                        <line x1={ww * 0.4} x2={ww * 0.66} y1={ww * 0.14} y2={ww * 0.14} />
                        <circle cx={ww * 0.52} cy={-ww * 0.15} r={4} fill="#ffb703" />
                        <circle cx={ww * 0.74} cy={ww * 0.09} r={3} fill="#fb5607" />
                      </g>
                    )}
                    <g key={a?.id ?? 0} className={a && a.phase === 1 ? `tv-${a.kind}` : undefined} style={{ transformOrigin: `0px ${cy}px` }}>
                      {kind === 'dot' ? (
                        <>
                          <ellipse cx={0} cy={0} rx={ww * 0.17} ry={ww * 0.04} fill="#000000" opacity={0.3} />
                          <circle cx={0} cy={-ww * 0.17} r={ww * 0.17} fill={color} />
                        </>
                      ) : (
                        <HorsePawn x={0} y={cy} w={ww} color={color} letter={letter} label={label} face={1} moving={tv.go} me={false} hit={false} kind={kind} />
                      )}
                    </g>
                  </g>
                  {close && (
                    <g aria-hidden="true">
                      <rect x={-pw / 2} y={-ww * 0.33 - pfs * 0.95} width={pw} height={pfs * 1.5} rx={pfs * 0.5} fill={color} stroke="#ffffff" strokeWidth={1.2} />
                      <text className="tv-pill" x={0} y={-ww * 0.33 + pfs * 0.18} textAnchor="middle" style={{ fontSize: pfs }}>
                        {pill}
                      </text>
                    </g>
                  )}
                  {tv.ended && net === topNet && (
                    <text className="sr-crown" x={close ? ww * 0.02 : ww * 0.22} y={close ? -ww * 0.72 : -ww * 0.62} textAnchor="middle" style={{ fontSize: ww * 0.22 }} aria-hidden="true">
                      👑
                    </text>
                  )}
                </g>
              </g>
            )
          })}
          </g>
          {/* 上方比分牌：固定位置，不會被馬擋住 */}
          {live.map((p, i) => {
            const cell = W / n
            return (
              <g key={p.id} transform={`translate(${cell * i + cell / 2} 14)`}>
                <circle cx={-10} cy={0} r={9} fill={PLAYER_COLORS[i % PLAYER_COLORS.length]} />
                <text className="tv-letter" x={-10} y={3.5} textAnchor="middle">
                  {(nameFor(p) || '?').slice(0, 1)}
                </text>
                <text className="tv-score" x={2} y={4.5}>
                  {fmt(finalNets[i])}
                </text>
              </g>
            )
          })}
        </svg>
        {tv.ended && <Confetti />}
      </div>
      <div className="tv-cap" aria-live="polite">
        {caption && (
          <span key={caption} className="tv-cap-text">
            {caption}
          </span>
        )}
        {skipLabel !== null && (
          <button type="button" className="tv-skip" disabled={skipped} onClick={onSkip}>
            {skipped ? `⏭ 等 ${waiting} 人` : `⏭ ${skipLabel}`}
          </button>
        )}
        <SoundBtn className="tv-capbtn" />
        <button type="button" className={`tv-capbtn${capOn ? '' : ' off'}`} aria-pressed={capOn} aria-label={capOn ? '關閉轉播字幕' : '開啟轉播字幕'} onClick={onToggleCap}>
          💬
        </button>
      </div>
    </div>
  )
}

// 〔規則 186，2026-12-09 改版〕迷你賽況：跟主畫面同一組元件（排行、折線圖、環形賽道），縮在鍵盤正上方，半透明、點擊穿透（pointer-events: none），
// 不搶鍵盤焦點。先用舊分數畫，下一個畫面更新才換成新分數，讓棋子與折線從舊位置動到新位置（有開減少動態效果就不做長的動畫）。
type MiniSnap = { lanes: RaceLane[]; series: LineSeries[] }
type MiniState = { key: number; from: MiniSnap; to: MiniSnap }

function MiniRace({ mini }: { mini: MiniState }) {
  const [go, setGo] = useState(false)
  const [kb, setKb] = useState(0)
  useEffect(() => {
    const id = window.requestAnimationFrame(() => setGo(true))
    return () => window.cancelAnimationFrame(id)
  }, [])
  useLayoutEffect(() => {
    const vv = window.visualViewport
    if (!vv) return
    const update = () => setKb(Math.max(0, window.innerHeight - vv.height - vv.offsetTop))
    update()
    vv.addEventListener('resize', update)
    vv.addEventListener('scroll', update)
    return () => {
      vv.removeEventListener('resize', update)
      vv.removeEventListener('scroll', update)
    }
  }, [])
  const snap = go ? mini.to : mini.from
  if (snap.lanes.length < 2) return null
  const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  return createPortal(
    <div className="mr-float on" style={{ bottom: kb + 8 }} aria-hidden="true">
      <ScoreRace
        lanes={snap.lanes}
        selP={null}
        rowCount={snap.lanes[0].total}
        moveMs={calm ? 1 : 1800}
        below={<ScoreLine series={snap.series} k={snap.lanes[0].total} selP={null} mini />}
      />
    </div>,
    document.body,
  )
}
