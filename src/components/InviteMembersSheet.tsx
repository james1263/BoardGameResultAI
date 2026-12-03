import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { supabase } from '../lib/supabase'
import { useBackClose } from '../lib/useBackClose'
import '../styles/today-room.css'
import '../styles/game-invite.css'

// 管理者點封面開這款遊戲時，先選這款要玩的成員（預設全選；之前邀請過就帶出上次的名單）。
// 確定後寫入邀請，被選到的人會在自己的畫面看到「已被加入遊戲」。成員清單平常收合，只顯示「已選 N／M 人」。
export type InviteMember = { userId: string; name: string }

export default function InviteMembersSheet({
  gatheringId,
  game,
  members,
  onClose,
  onDone,
}: {
  gatheringId: string
  game: { b: string; name: string }
  members: InviteMember[]
  onClose: () => void
  // 邀請完成或選擇不邀請：外層接著進入遊戲設定
  onDone: () => void
}) {
  useBackClose(onClose)
  const [picked, setPicked] = useState<Set<string>>(() => new Set(members.map((m) => m.userId)))
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let alive = true
    void supabase
      .from('game_room_invites')
      .select('user_id')
      .eq('gathering_id', gatheringId)
      .eq('bgg_name', game.b)
      .then((res) => {
        if (!alive || res.error) return
        const ids = new Set(((res.data ?? []) as Array<{ user_id: string }>).map((r) => r.user_id))
        const mine = members.filter((m) => ids.has(m.userId)).map((m) => m.userId)
        if (mine.length > 0) setPicked(new Set(mine))
      })
    return () => {
      alive = false
    }
    // 只在打開時讀一次上次的名單
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gatheringId, game.b])

  function toggle(id: string) {
    setPicked((cur) => {
      const next = new Set(cur)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  async function confirm() {
    setBusy(true)
    setError('')
    const { error: err } = await supabase.rpc('invite_to_game', {
      p_gathering: gatheringId,
      p_bgg: game.b,
      p_users: Array.from(picked),
    })
    setBusy(false)
    if (err) {
      setError('邀請失敗：' + err.message)
      return
    }
    onDone()
  }

  return createPortal(
    <div className="tr-backdrop tr-backdrop-x gi-backdrop" onClick={onClose}>
      <div
        className="tr-sheet tr-sheet-x gi-sheet"
        role="dialog"
        aria-modal="true"
        aria-label="選擇這款要玩的成員"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="tr-sheet-head">
          <div>
            <p className="tr-kicker">這款要玩的成員</p>
            <p className="tr-sheet-title">{game.name}</p>
          </div>
          <button type="button" className="tr-x" aria-label="關閉" onClick={onClose}>
            ✕
          </button>
        </div>

        <button type="button" className="gi-summary" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
          <span>
            已選 {picked.size}／{members.length} 人
          </span>
          <span aria-hidden="true">{open ? '收合' : '調整'}</span>
        </button>

        {open && (
          <>
            <div className="gi-tools">
              <button type="button" className="gi-later" onClick={() => setPicked(new Set(members.map((m) => m.userId)))}>
                全選
              </button>
              <button type="button" className="gi-later" onClick={() => setPicked(new Set())}>
                全不選
              </button>
            </div>
            <ul className="gi-list">
              {members.map((m) => (
                <li key={m.userId}>
                  <label className="gi-row">
                    <input type="checkbox" checked={picked.has(m.userId)} onChange={() => toggle(m.userId)} />
                    <span>{m.name}</span>
                  </label>
                </li>
              ))}
            </ul>
          </>
        )}

        {error && <p className="gi-error">{error}</p>}
        <div className="gi-btnrow">
          <button type="button" className="tr-primary" disabled={busy} onClick={() => void confirm()}>
            邀請並開始設定
          </button>
          <button type="button" className="gi-later" disabled={busy} onClick={onDone}>
            不邀請，直接設定
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
