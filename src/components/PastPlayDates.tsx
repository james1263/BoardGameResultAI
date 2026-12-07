import { useState } from 'react'
import { SwipeRow } from './SwipeRow'
import type { PlaySessionsApi } from '../lib/useGamePlaySessions'
import type { PersonalApi } from '../lib/personalApi'

// 「我的統計」清單裡，一款遊戲的過去遊玩日期（預設摺疊）
// 自己記的（manual）可以刪除，避免填錯；系統自動記的不能刪（刪了評分時又會長回來）
// 刪除走 delete_play_date：總次數不變，這次會變回「沒有日期的次數」
// 樣式在 styles/club-stats.css（.ppd-*，只在「我的統計」抽屜內生效）

export default function PastPlayDates({
  bggName,
  playSessions,
  personal,
}: {
  bggName: string
  playSessions: PlaySessionsApi
  personal: PersonalApi
}) {
  const [open, setOpen] = useState(false)
  // 點「刪除」後先變成「確定？」，避免誤觸
  const [confirmId, setConfirmId] = useState<string | null>(null)
  const list = [...playSessions.getSessions(bggName)].sort((a, b) =>
    a.playedOn < b.playedOn ? 1 : a.playedOn > b.playedOn ? -1 : 0,
  )
  if (list.length === 0) return null

  async function removeDate(id: string) {
    const count = await playSessions.deletePlayDate(id)
    if (count !== null) {
      personal.updateEntry(bggName, { playCount: count }, { skipPlayedRule: true })
    }
    setConfirmId(null)
  }

  return (
    <div className="ppd">
      <button
        type="button"
        className="ppd-toggle"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        {open ? '▾' : '▸'} 過去紀錄 {list.length} 筆
      </button>
      {open && (
        <div className="ppd-list" role="list">
          {list.map((item) => (
            // 手機：自己記的日期往右滑出「刪除」，點一下就刪；系統自動記的不能刪
            <SwipeRow key={item.id} onDelete={() => void removeDate(item.id)} disabled={item.source !== 'manual' || playSessions.busy}>
            <div className="ppd-item" role="listitem">
              <span>{item.playedOn.replaceAll('-', '/')}</span>
              {item.playerCount != null && <span className="ppd-who">{item.playerCount} 人</span>}
              {item.source !== 'manual' && (
                <span className="ppd-tag">自動</span>
              )}
              {item.source === 'manual' &&
                (confirmId === item.id ? (
                  <span className="ppd-confirm">
                    <button
                      type="button"
                      className="ppd-btn solid"
                      disabled={playSessions.busy}
                      onClick={() => void removeDate(item.id)}
                    >
                      確定刪除
                    </button>
                    <button type="button" className="ppd-btn" onClick={() => setConfirmId(null)}>
                      取消
                    </button>
                  </span>
                ) : (
                  <button
                    type="button"
                    aria-label={`刪除 ${item.playedOn} 的紀錄`}
                    className="ppd-btn danger ppd-trash sw-desk-only"
                    disabled={playSessions.busy}
                    onClick={() => setConfirmId(item.id)}
                  >
                    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
                    </svg>
                  </button>
                ))}
            </div>
            </SwipeRow>
          ))}
        </div>
      )}
    </div>
  )
}