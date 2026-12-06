import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { supabase } from '../lib/supabase'
import { signInWithGoogle } from '../lib/googleLogin'
import { useBackClose } from '../lib/useBackClose'
import {
  claimToolSeat,
  clearToolToken,
  fetchToolRoomInfo,
  joinToolRoom,
  readToolToken,
  releaseToolSeat,
  seatLabel,
  type ToolRoomInfo,
} from '../lib/toolRoom'
import '../styles/tool-room.css'

// 掃小工具房間 QR Code 進來的人：登入 → 選「玩家 N」入座 → 自己那位置頂放大。
// 這一批只做入座；數字、骰子的即時同步是下一批。App.tsx 掛一個 <ToolRoomJoin /> 就好。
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
  // 已入座後，按「換位」才回到選位置
  const [changing, setChanging] = useState(false)
  // 已經進到房間就不要因為登入狀態事件（換分頁回來也會觸發）重跑加入檢查
  const inRoomRef = useRef(false)

  const close = useCallback(() => {
    clearToolToken()
    setToken(null)
    setInfo(null)
    setNote('')
    setChanging(false)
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
      const res = await joinToolRoom(token as string)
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

  async function pick(seat: number) {
    if (!roomId || busy) return
    setBusy(true)
    setNote('')
    const res = await claimToolSeat(roomId, seat)
    setBusy(false)
    if (typeof res === 'object') {
      setNote(res.error)
    } else if (res === 'taken') {
      setNote('這個位置剛剛被別人選走了，請選另一個。')
    } else if (res === 'ended') {
      setNote('加入時間已過，新的人不能入座了。')
    } else if (res === 'closed') {
      setNote('這個房間已經結束了。')
    } else if (res === 'not_vip') {
      setNote('需要 VIP 才能入座。')
    } else if (res !== 'ok') {
      setNote('入座失敗（' + res + '）。')
    } else {
      setChanging(false)
    }
    await refresh()
  }

  async function leave() {
    if (!roomId || busy) return
    setBusy(true)
    await releaseToolSeat(roomId)
    setBusy(false)
    setChanging(false)
    await refresh()
  }

  if (!token) return null

  const seated = info && info.mySeat !== null && !changing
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
          <b>{seatLabel(info.names, mine)}</b>
          <small>玩家 {mine + 1}</small>
        </div>
        <p className="tr-note">數字與骰子的即時同步下一批才會加進來；現在可以先看大家的座位。</p>
        <ul className="tr-list">
          {info.names.map((_, s) =>
            s === mine ? null : (
              <li key={s} className={info.taken.includes(s) ? 'on' : ''}>
                <span>{seatLabel(info.names, s)}</span>
                <small>{info.taken.includes(s) ? '已入座' : '還沒人'}</small>
              </li>
            ),
          )}
        </ul>
        <div className="tr-actions">
          <button type="button" className="tr-btn tr-sub" disabled={busy} onClick={() => setChanging(true)}>
            換位置
          </button>
          <button type="button" className="tr-btn tr-sub" disabled={busy} onClick={() => void leave()}>
            離開座位
          </button>
        </div>
      </>
    )
  } else {
    const open = info.open || info.mySeat !== null
    body = (
      <>
        <p className="tr-note">{open ? '選一個玩家位置，只能改自己那位的數字。' : '加入時間已過，新的人不能入座。'}</p>
        <div className="tr-seats">
          {info.names.map((_, s) => {
            const takenByOther = info.taken.includes(s) && s !== info.mySeat
            return (
              <button
                key={s}
                type="button"
                className={`tr-seat${s === info.mySeat ? ' mine' : ''}`}
                disabled={busy || !open || takenByOther}
                onClick={() => void pick(s)}
              >
                <b>{seatLabel(info.names, s)}</b>
                <small>{takenByOther ? '已有人' : s === info.mySeat ? '你目前在這裡' : '可選'}</small>
              </button>
            )
          })}
        </div>
        {changing && (
          <div className="tr-actions">
            <button type="button" className="tr-btn tr-sub" onClick={() => setChanging(false)}>
              取消換位
            </button>
          </div>
        )}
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
