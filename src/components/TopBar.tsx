import { useState } from 'react'
import { useHasToolDraft } from '../lib/toolDraft'
import PlayerPanel from '../PlayerPanel'
import AdminCenter from './AdminCenter'
import VipJoinDialog from './VipJoinDialog'
import WelcomeDialog from './WelcomeDialog'
import VipGate from './VipGate'
import { useIsAdmin } from '../lib/useIsAdmin'
import { useVip } from '../lib/useVip'
import { useAdminPending } from '../lib/useAdminPending'
import { useErrataUnseen } from '../lib/useErrataUnseen'
import '../styles/nav-today.css'

// 導覽列對應的頁面：一次只會開一個，點另一顆會直接取代，再點同一顆回到那一項的第一層
export type NavPage = 'leaderboard' | 'rules' | 'admin' | 'loyalty' | 'mylist'

export default function TopBar({
  loyaltyBadge,
  loyaltyHot = false,
  loyaltyToday = false,
  adminResetKey = 0,
  clubCount = 0,
  clubPoints = null,
  activePage,
  onGoPage,
  onGoHome,
  clubAlert,
  canUseRules,
  onCloseAdmin,
  showMore = false,
  moreOpen = false,
  moreDot = false,
  onToggleMore,
}: {
  // 「聚會」圖示上的紅色數字：未來聚會的場數 N（0 就不顯示）
  loyaltyBadge: number
  // 「聚會」整顆變紅、圖示跳動：今天被加進聚會、被邀請加入遊戲或有新異動，要使用者去點
  loyaltyHot?: boolean
  // 今天被加進還沒結束的聚會：左上角多一個「今天」（聚會結束才消失）
  loyaltyToday?: boolean
  // 管理者再點「管理」：這個數字加 1，管理中心重新從第一層開始
  adminResetKey?: number
  // 俱樂部圖示上的小數字（管理者與非 VIP）：想玩＋已玩的款數（0 就不顯示）
  clubCount?: number
  // 俱樂部圖示上的咖啡色數字（VIP）：本月點數 ＋ 2 × 免費券張數；null＝不是 VIP，改用 clubCount
  clubPoints?: number | null
  activePage: NavPage | null
  onGoPage: (page: NavPage) => void
  onGoHome: () => void
  // 俱樂部紅點：今天有聚會、還沒評分
  clubAlert: boolean
  canUseRules: boolean
  onCloseAdmin: () => void
  // 右上角「⋯」：首頁圖示列沒常駐時才顯示，按一下展開／收回圖示列
  showMore?: boolean
  moreOpen?: boolean
  // 收起來時，還有套用中的篩選／搜尋或未讀留言就顯示小圓點
  moreDot?: boolean
  onToggleMore?: () => void
}) {
  const isAdmin = useIsAdmin()
  const vip = useVip()
  const pendingCount = useAdminPending(isAdmin)
  const errataUnseen = useErrataUnseen(canUseRules && !isAdmin)
  // 有關掉但還沒結束的小工具：收起圖示列時，右上「⋯」也要有紅點
  const toolDraft = useHasToolDraft()
  const [isVipDialogOpen, setIsVipDialogOpen] = useState(false)

  const showJoinVip = vip.loggedIn && vip.checked && !vip.isVip && !isAdmin
  const showVipTag = vip.isVip && !isAdmin

  return (
    <header className="sitebar">
      <div className="sb-inner">
        <div className="sb-account">
          <PlayerPanel after={showVipTag ? <span className="vip-tag">VIP</span> : null} />
        </div>

        <nav className="sb-nav" aria-label="主要導覽">
          <button
            type="button"
            className={`sb-item ${activePage === null ? 'active' : ''}`}
            onClick={onGoHome}
          >
            <span className="sb-ico" aria-hidden="true">
              📚
            </span>
            <span>桌遊收藏</span>
          </button>
          <button
            type="button"
            className={`sb-item ${activePage === 'leaderboard' ? 'active' : ''}`}
            onClick={() => onGoPage('leaderboard')}
          >
            <span className="sb-ico" aria-hidden="true">
              🏆
            </span>
            <span>統計中心</span>
          </button>
          {canUseRules && (
            <button
              type="button"
              className={`sb-item ${activePage === 'rules' ? 'active' : ''}`}
              onClick={() => onGoPage('rules')}
            >
              <span className="sb-ico" aria-hidden="true">
                ✦
              </span>
              <span>規則助手</span>
              {errataUnseen > 0 && (
                <span className="sb-count" aria-label={`${errataUnseen} 則玩錯紀錄更新`}>
                  {errataUnseen}
                </span>
              )}
            </button>
          )}
          {isAdmin ? (
            <AdminCenter
              key={adminResetKey}
              isOpen={activePage === 'admin'}
              onToggle={() => onGoPage('admin')}
              onClose={onCloseAdmin}
              pendingCount={pendingCount}
            />
          ) : (
            <button
              type="button"
              className={`sb-item ${activePage === 'loyalty' ? 'active' : ''}${loyaltyHot ? ' sb-hot' : ''}`}
              onClick={() => onGoPage('loyalty')}
            >
              {loyaltyToday && <span className="sb-today">今天</span>}
              <span className="sb-ico" aria-hidden="true">
                🎟
              </span>
              <span>聚會</span>
              {loyaltyBadge > 0 && (
                <span className="sb-count" aria-label={`未來有 ${loyaltyBadge} 場聚會`}>
                  {loyaltyBadge}
                </span>
              )}
            </button>
          )}
          <button
            type="button"
            className={`sb-item ${activePage === 'mylist' ? 'active' : ''}`}
            onClick={() => onGoPage('mylist')}
          >
            <span className="sb-ico" aria-hidden="true">
              ♥
            </span>
            <span>俱樂部</span>
            {clubAlert && (
              <span className="sb-dot" aria-label="今天有遊戲要評分" />
            )}
            {clubPoints !== null ? (
              clubPoints > 0 && (
                <span
                  className="sb-count"
                  aria-label={`本月點數與免費券共 ${clubPoints} 點`}
                  style={{ background: '#a89478', color: '#fff', whiteSpace: 'nowrap' }}
                >
                  本月 {clubPoints}
                </span>
              )
            ) : (
              clubCount > 0 && (
                <span className="sb-count" aria-label={`想玩與已玩共 ${clubCount} 款`}>
                  {clubCount}
                </span>
              )
            )}
          </button>
          {showJoinVip && (
            <button
              type="button"
              className="sb-item"
              onClick={() => setIsVipDialogOpen(true)}
            >
              <span className="sb-ico" aria-hidden="true">
                🔑
              </span>
              <span>加入 VIP</span>
            </button>
          )}
        </nav>

        {showMore && (
          <button
            type="button"
            className={`ht-btn sb-more ${moreOpen ? 'on' : ''}`}
            aria-label={moreOpen ? '收起圖示列' : '展開圖示列'}
            aria-expanded={moreOpen}
            onClick={onToggleMore}
          >
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="currentColor"
              aria-hidden="true"
            >
              <circle cx="5" cy="12" r="1.8" />
              <circle cx="12" cy="12" r="1.8" />
              <circle cx="19" cy="12" r="1.8" />
            </svg>
            {(moreDot || toolDraft) && !moreOpen && <span className="sb-more-dot" aria-hidden="true" />}
          </button>
        )}
      </div>

      {isVipDialogOpen && (
        <VipJoinDialog onClose={() => setIsVipDialogOpen(false)} />
      )}
      <WelcomeDialog />
      <VipGate />
    </header>
  )
}
