import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { supabase } from '../lib/supabase'
import { signInWithGoogle } from '../lib/googleLogin'
import { useBackClose } from '../lib/useBackClose'
import { useToolRoomRollRows } from '../lib/useToolRoomRolls'
import { useToolRoomValues } from '../lib/useToolRoomValues'
import { MAX_DICE, newDiceGroup, rollGroup } from '../lib/gameTable'
import type { RollPart } from '../lib/diceRollSync'
import IconView from './IconView'
import { DiceTicker, RollsView } from './DiceRollPanel'
import {
  clearToolToken,
  fetchMyNickname,
  fetchToolRoomInfo,
  joinToolRoom,
  readToolToken,
  diceToolOf,
  releaseToolSeat,
  renameToolSeat,
  resToolOf,
  rollToolRoom,
  scoreToolOf,
  seatLabel,
  setToolRoomValue,
  type ToolRoomInfo,
  type ToolRoomRow,
  type ToolRoomScoreRow,
} from '../lib/toolRoom'
import '../styles/tool-room.css'

// 掃小工具房間 QR Code 進來的人：登入 → 自動入座（依序拿下一格，名字＝暱稱，點名字可改）→ 自己那位置頂放大。
// 入座後可以改自己那位的資源數字（即時同步）；骰子、計分表的同步是之後的批次。App.tsx 掛一個 <ToolRoomJoin /> 就好。
const MAX_ROOM_VALUE = 9999
type Phase =
  | { kind: 'checking' }
  | { kind: 'login' }
  | { kind: 'message'; text: string }
  | { kind: 'room'; roomId: string }

export default function ToolRoomJoin() {
  const [token, setToken] = useState<string | null>(readToolToken)
  const [phase, setPhase] = useState<Phase>({ kind: 'checking' })
  const [info, setInfo] = useState<ToolRoomInfo | null>(null)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  // 改自己這一格的名字：null＝沒在改，字串＝輸入中的內容
  const [editName, setEditName] = useState<string | null>(null)
  // 已經進到房間就不要因為登入狀態事件（換分頁回來也會觸發）重跑加入檢查
  const inRoomRef = useRef(false)
  // 資源數字（key＝座位|列 id）：進房讀回來的、別人改的、自己剛改的；沒有就用起始值
  const [served, setServed] = useState<Record<string, number>>({})
  // 終局算分（規則 86）：計分表各格分數（key＝座位|列 id；沒填過的格子沒有紀錄）與輸入中的草稿
  const [servedScore, setServedScore] = useState<Record<string, number>>({})
  const [draft, setDraft] = useState<Record<string, string>>({})
  // 自己改的數字照順序送，避免快速連點時先後順序亂掉
  const chain = useRef<Promise<unknown>>(Promise.resolve())
  // 這次要擲的骰子：組 id → 顆數
  const [pickDice, setPickDice] = useState<Record<string, number>>({})

  const close = useCallback(() => {
    clearToolToken()
    setToken(null)
    setInfo(null)
    setNote('')
    setEditName(null)
    setServed({})
  }, [])

  useBackClose(close, token !== null)

  // 登入狀態與加入檢查
  useEffect(() => {
    if (!token) return
    let cancelled = false
    async function run() {
      const { data } = await supabase.auth.getSession()
      if (cancelled) return
      if (!data.session) {
        setPhase({ kind: 'login' })
        return
      }
      setPhase({ kind: 'checking' })
      const nick = await fetchMyNickname()
      if (cancelled) return
      const res = await joinToolRoom(token as string, nick)
      if (cancelled) return
      if ('error' in res) {
        setPhase({ kind: 'message', text: res.error })
        return
      }
      if (res.status === 'invalid') {
        setPhase({ kind: 'message', text: '這個連結無效，或房間已經被清掉。請向房主要新的連結。' })
      } else if (res.status === 'not_vip') {
        setPhase({ kind: 'message', text: '這個帳號還不是 VIP。先掃聚會的報到連結成為 VIP，再掃一次這個 QR Code。' })
      } else if (res.status === 'closed') {
        setPhase({ kind: 'message', text: '這個房間已經結束了。' })
      } else if (res.status === 'ended') {
        setPhase({ kind: 'message', text: '加入時間已過（連結只有 30 分鐘），請房主重新建立房間。' })
      } else if (res.status === 'full') {
        setPhase({ kind: 'message', text: '這個房間已經滿了（最多 8 人）。' })
      } else if (res.status === 'not_logged_in') {
        setPhase({ kind: 'login' })
      } else if (res.room) {
        setPhase({ kind: 'room', roomId: res.room })
      }
    }
    void run()
    // 登入完成（OAuth 跳轉回來）就重跑一次
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_IN' && !inRoomRef.current) void run()
    })
    return () => {
      cancelled = true
      sub.subscription.unsubscribe()
    }
  }, [token])

  const roomId = phase.kind === 'room' ? phase.roomId : null
  inRoomRef.current = roomId !== null

  const refresh = useCallback(async () => {
    if (!roomId) return
    const res = await fetchToolRoomInfo(roomId)
    if ('error' in res) {
      setNote(res.error)
      return
    }
    setInfo(res)
  }, [roomId])

  // 入座前，別人選走的位置要看得到：每 4 秒更新一次（入座前讀不到 Realtime，所以用輪詢）
  useEffect(() => {
    if (!roomId) return
    void refresh()
    const timer = window.setInterval(() => void refresh(), 4000)
    return () => window.clearInterval(timer)
  }, [roomId, refresh])

  // 入座後才讀得到數字；Realtime 只轉送別人改的
  const seatedRoom = info && info.mySeat !== null ? roomId : null
  const rollRows = useToolRoomRollRows(seatedRoom)
  useToolRoomValues(seatedRoom, (e) => {
    if (e.tool === 'score') {
      setServedScore((cur) => ({ ...cur, [`${e.seat}|${e.row}`]: e.value }))
      return
    }
    if (e.tool !== 'res') return
    setServed((cur) => ({ ...cur, [`${e.seat}|${e.row}`]: e.value }))
  })

  const resTool = resToolOf(info?.config ?? null)
  const diceTool = diceToolOf(info?.config ?? null)
  const scoreTool = scoreToolOf(info?.config ?? null)
  const finalOn = !!scoreTool && scoreTool.final

  // 計分列的數字：取自資源的列用資源數量換算（兩邊算法一樣），其他列讀房間裡填過的值（沒填過＝undefined）
  function scoreVal(seat: number, row: ToolRoomScoreRow): number | undefined {
    if (row.from && resTool) {
      const src = resTool.rows.find((x) => x.name.trim() === row.from?.trim())
      if (src) return Math.max(0, Math.min(MAX_ROOM_VALUE, Math.floor(shown(seat, src) / Math.max(1, row.per ?? 1))))
    }
    return servedScore[`${seat}|${row.id}`]
  }

  function scoreLinked(row: ToolRoomScoreRow): boolean {
    return !!row.from && !!resTool && resTool.rows.some((x) => x.name.trim() === row.from?.trim())
  }

  function scoreTotal(seat: number): number {
    let sum = 0
    for (const r of scoreTool?.rows ?? []) sum += r.sign * r.mult * (scoreVal(seat, r) ?? 0)
    return Math.round(sum * 100) / 100
  }

  // 只能改自己那位：先改畫面，再依序送到房間
  function commitScore(row: ToolRoomScoreRow, raw: number) {
    if (!roomId || !info || info.mySeat === null) return
    const seat = info.mySeat
    const next = Math.max(0, Math.min(MAX_ROOM_VALUE, Math.round(raw)))
    setServedScore((cur) => ({ ...cur, [`${seat}|${row.id}`]: next }))
    chain.current = chain.current.then(async () => {
      const ok = await setToolRoomValue(roomId, seat, 'score', row.id, next)
      if (!ok) setNote('分數沒有同步成功，請確認網路，或房間是否已經結束。')
    })
  }

  function shown(seat: number, row: ToolRoomRow): number {
    return served[`${seat}|${row.id}`] ?? row.init
  }

  // 只能改自己那位：先改畫面，再依序送到房間
  function bump(row: ToolRoomRow, delta: number) {
    if (!roomId || !info || info.mySeat === null) return
    const seat = info.mySeat
    const next = Math.max(0, Math.min(MAX_ROOM_VALUE, shown(seat, row) + delta))
    setServed((cur) => ({ ...cur, [`${seat}|${row.id}`]: next }))
    chain.current = chain.current.then(async () => {
      const ok = await setToolRoomValue(roomId, seat, 'res', row.id, next)
      if (!ok) setNote('數字沒有同步成功，請確認網路，或房間是否已經結束。')
    })
  }

  function changeDice(id: string, delta: number) {
    setPickDice((cur) => ({ ...cur, [id]: Math.max(0, Math.min(MAX_DICE, (cur[id] ?? 0) + delta)) }))
  }

  // 擲骰：在自己手機上擲出結果，再送進房間，房主與大家都看得到
  function rollMine() {
    if (!roomId || !info || info.mySeat === null || !diceTool) return
    const parts: RollPart[] = []
    for (const g of diceTool.groups) {
      const n = pickDice[g.id] ?? 0
      if (n <= 0) continue
      const results = rollGroup({ ...newDiceGroup(), id: g.id, name: g.name, icon: g.icon, faces: g.faces, count: n })
      parts.push({ n: g.name || `d${g.faces.length}`, i: g.icon || '🎲', r: results })
    }
    if (parts.length === 0) return
    const who = seatLabel(info.names, info.mySeat)
    chain.current = chain.current.then(async () => {
      const ok = await rollToolRoom(roomId, who, parts)
      if (!ok) setNote('骰子結果沒有送出去，請確認網路，或房間是否已經結束。')
    })
  }

  // 離開後（或被房主移除後）再掃同一個連結的效果：重新加入，回到原位或拿下一個空格
  async function rejoin() {
    if (!token || busy) return
    setBusy(true)
    setNote('')
    const nick = await fetchMyNickname()
    const res = await joinToolRoom(token, nick)
    setBusy(false)
    if ('error' in res) {
      setNote(res.error)
    } else if (res.status === 'full') {
      setNote('這個房間已經滿了（最多 8 人）。')
    } else if (res.status === 'ended') {
      setNote('加入時間已過，新的人不能入座了。')
    } else if (res.status === 'closed') {
      setNote('這個房間已經結束了。')
    } else if (res.status === 'not_vip') {
      setNote('需要 VIP 才能入座。')
    } else if (res.status === 'invalid') {
      setNote('這個連結無效，或房間已經被清掉。')
    }
    await refresh()
  }

  async function saveName() {
    if (!roomId || editName === null || busy) return
    setBusy(true)
    const ok = await renameToolSeat(roomId, editName)
    setBusy(false)
    if (!ok) setNote('名字沒有改成功，請確認網路。')
    setEditName(null)
    await refresh()
  }

  async function leave() {
    if (!roomId || busy) return
    setBusy(true)
    await releaseToolSeat(roomId)
    setBusy(false)
    await refresh()
  }

  if (!token) return null

  const seated = info && info.mySeat !== null
  let body: ReactNode

  if (phase.kind === 'checking') {
    body = <p className="tr-note">確認中…</p>
  } else if (phase.kind === 'login') {
    body = (
      <>
        <p className="tr-note">加入小工具房間要先用 Google 登入。</p>
        <button type="button" className="tr-btn" onClick={() => void signInWithGoogle()}>
          用 Google 登入
        </button>
      </>
    )
  } else if (phase.kind === 'message') {
    body = <p className="tr-note">{phase.text}</p>
  } else if (!info) {
    body = <p className="tr-note">讀取房間中…</p>
  } else if (info.closed) {
    body = <p className="tr-note">這個房間已經結束了。</p>
  } else if (seated && info.mySeat !== null) {
    const mine = info.mySeat
    body = (
      <>
        <div className="tr-mine">
          <span className="tr-mine-tag">你是</span>
          {editName === null ? (
            <button type="button" className="tr-name-btn" aria-label="改名字" onClick={() => setEditName(info.names[mine] ?? '')}>
              <b>{seatLabel(info.names, mine)}</b>
            </button>
          ) : (
            <>
              <input
                className="tr-name-input"
                value={editName}
                maxLength={20}
                autoFocus
                onChange={(event) => setEditName(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') void saveName()
                }}
              />
              <button type="button" className="tr-btn tr-sub" disabled={busy} onClick={() => void saveName()}>
                儲存
              </button>
            </>
          )}
          <small>玩家 {mine + 1}</small>
        </div>
        {resTool ? (
          <>
            <ul className="tr-res">
              {resTool.rows.map((row) => (
                <li key={row.id} className="tr-rrow">
                  <span className="tr-rname">
                    <IconView icon={row.icon} /> {row.name}
                  </span>
                  <button type="button" className="tr-step" aria-label={`${row.name} 減一`} onClick={() => bump(row, -1)}>
                    −
                  </button>
                  <b className="tr-val">{shown(mine, row)}</b>
                  <button type="button" className="tr-step" aria-label={`${row.name} 加一`} onClick={() => bump(row, 1)}>
                    ＋
                  </button>
                </li>
              ))}
            </ul>
            <p className="tr-note">只能改自己那位的數字。</p>
          </>
        ) : (
          <p className="tr-note">房主還沒有加資源計數器；加了就會出現在這裡。</p>
        )}
        {scoreTool && (
          <div className="tr-score">
            <p className="tr-sub-title">{scoreTool.title || '計分表'}</p>
            {finalOn ? (
              <>
                <ul className="tr-res">
                  {scoreTool.rows.map((row) => {
                    const linked = scoreLinked(row)
                    const v = scoreVal(mine, row)
                    return (
                      <li key={row.id} className="tr-rrow">
                        <span className="tr-rname">
                          <IconView icon={row.icon} /> {row.name}
                          <small className={row.sign === -1 ? 'tr-neg' : ''}>
                            {row.sign === -1 ? '−' : '＋'}
                            {row.mult} 分{linked ? '（取自資源）' : ''}
                          </small>
                        </span>
                        {linked ? (
                          <b className="tr-val">{v ?? 0}</b>
                        ) : (
                          <>
                            <button type="button" className="tr-step" aria-label={`${row.name} 減一`} onClick={() => commitScore(row, (v ?? 0) - 1)}>
                              −
                            </button>
                            <input
                              className="tr-scoreinput"
                              type="text"
                              inputMode="numeric"
                              pattern="[0-9]*"
                              placeholder="–"
                              aria-label={`${row.name}數量`}
                              value={draft[row.id] ?? (v === undefined ? '' : String(v))}
                              onFocus={(event) => event.currentTarget.select()}
                              onChange={(event) => {
                                const digits = event.target.value.replace(/\D/g, '').slice(0, 4)
                                setDraft((cur) => ({ ...cur, [row.id]: digits }))
                              }}
                              onBlur={() => {
                                const d = draft[row.id]
                                if (d === undefined) return
                                setDraft((cur) => {
                                  const rest = { ...cur }
                                  delete rest[row.id]
                                  return rest
                                })
                                commitScore(row, d === '' ? 0 : parseInt(d, 10))
                              }}
                              onKeyDown={(event) => {
                                if (event.key === 'Enter') event.currentTarget.blur()
                              }}
                            />
                            <button type="button" className="tr-step" aria-label={`${row.name} 加一`} onClick={() => commitScore(row, (v ?? 0) + 1)}>
                              ＋
                            </button>
                          </>
                        )}
                      </li>
                    )
                  })}
                </ul>
                <p className="tr-note">只能改自己那位的分數；下面是大家目前的總分。</p>
                <ol className="tr-totals">
                  {info.names
                    .map((_, s) => ({ s, t: scoreTotal(s) }))
                    .sort((a, b) => b.t - a.t || a.s - b.s)
                    .map((x) => (
                      <li key={x.s} className={x.s === mine ? 'me' : ''}>
                        <span>{seatLabel(info.names, x.s)}</span>
                        <b>{x.t}</b>
                      </li>
                    ))}
                </ol>
              </>
            ) : (
              <p className="tr-note">房主按「開始終局算分」後，這裡就可以填自己的分數。</p>
            )}
          </div>
        )}
        {diceTool && (
          <div className="tr-dice">
            <p className="tr-sub-title">骰子</p>
            <ul className="tr-res">
              {diceTool.groups.map((g) => (
                <li key={g.id} className="tr-rrow">
                  <span className="tr-rname">
                    <span aria-hidden="true">{g.icon}</span> {g.name || `d${g.faces.length}`}
                  </span>
                  <button type="button" className="tr-step" aria-label={`${g.name || '骰子'} 少一顆`} onClick={() => changeDice(g.id, -1)}>
                    −
                  </button>
                  <b className="tr-val">{pickDice[g.id] ?? 0}</b>
                  <button type="button" className="tr-step" aria-label={`${g.name || '骰子'} 多一顆`} onClick={() => changeDice(g.id, 1)}>
                    ＋
                  </button>
                </li>
              ))}
            </ul>
            <button
              type="button"
              className="tr-btn"
              disabled={!Object.values(pickDice).some((n) => n > 0)}
              onClick={rollMine}
            >
              擲骰
            </button>
          </div>
        )}
        {roomId && diceTool && (
          <RollsView rolls={rollRows} error="" canClear={false} onClear={() => undefined} high>
            <DiceTicker />
          </RollsView>
        )}
        <ul className="tr-list">
          {/* 規則 70：自己置頂，下面從自己的下一位開始、環狀排列（例如 4 人、自己是玩家 3 → 4、1、2）；沒有順位資料時照玩家 N 編號 */}
          {info.names
            .map((_, k) => (mine + 1 + k) % info.names.length)
            .filter((s) => s !== mine)
            .map((s) => (
              <li key={s} className={info.taken.includes(s) ? 'on' : ''}>
                <span>{seatLabel(info.names, s)}</span>
                {resTool && (
                  <span className="tr-others">
                    {resTool.rows.slice(0, 4).map((row) => (
                      <span key={row.id}>
                        <IconView icon={row.icon} />
                        {shown(s, row)}
                      </span>
                    ))}
                  </span>
                )}
                <small>{info.taken.includes(s) ? '已入座' : info.left.includes(s) ? '已離開' : '還沒人'}</small>
              </li>
            ))}
        </ul>
        <div className="tr-actions">
          <button type="button" className="tr-btn tr-sub" disabled={busy} onClick={() => void leave()}>
            離開座位
          </button>
        </div>
      </>
    )
  } else {
    body = (
      <>
        <p className="tr-note">你目前不在這個房間的座位上（已離開，或被房主移出）。</p>
        <div className="tr-actions">
          <button type="button" className="tr-btn" disabled={busy} onClick={() => void rejoin()}>
            重新加入
          </button>
        </div>
      </>
    )
  }

  return createPortal(
    <div className="tr-backdrop">
      <div className="tr-box" role="dialog" aria-modal="true" aria-label="小工具房間">
        <div className="tr-head">
          <span className="tr-title">🧰 {info?.title || '小工具房間'}</span>
          <button type="button" className="tr-x" aria-label="關閉" onClick={close}>
            ✕
          </button>
        </div>
        {body}
        {note && <p className="tr-warn">{note}</p>}
      </div>
    </div>,
    document.body,
  )
}
