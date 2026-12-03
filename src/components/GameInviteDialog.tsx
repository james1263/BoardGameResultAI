import { useState } from 'react'
import { createPortal } from 'react-dom'
import type { GameInvite } from '../lib/useGameInvites'
import { useBackClose } from '../lib/useBackClose'
import '../styles/today-room.css'
import '../styles/game-invite.css'

// 管理者把我加進某款遊戲時跳出的提示：加入／稍後
export default function GameInviteDialog({
  invite,
  gameName,
  onAccept,
  onLater,
}: {
  invite: GameInvite
  gameName: string
  onAccept: () => Promise<boolean>
  onLater: () => void
}) {
  useBackClose(onLater)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function accept() {
    setBusy(true)
    setError('')
    const ok = await onAccept()
    setBusy(false)
    if (!ok) setError('加入失敗，請再試一次。')
  }

  return createPortal(
    <div className="tr-backdrop tr-backdrop-x gi-backdrop" onClick={onLater}>
      <div
        className="tr-sheet tr-sheet-x gi-sheet"
        role="dialog"
        aria-modal="true"
        aria-label="已被加入遊戲"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="tr-sheet-head">
          <div>
            <p className="tr-kicker">已被加入遊戲</p>
            <p className="tr-sheet-title">{gameName}</p>
          </div>
        </div>
        <p className="tr-muted">
          {invite.gatheredOn}
          {invite.title ? `・${invite.title}` : ''}
        </p>
        {error && <p className="gi-error">{error}</p>}
        <div className="gi-btnrow">
          <button type="button" className="tr-primary" disabled={busy} onClick={() => void accept()}>
            加入
          </button>
          <button type="button" className="gi-later" disabled={busy} onClick={onLater}>
            稍後
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
