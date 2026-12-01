import { useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import MemberAdmin from './MemberAdmin'
import LoyaltyAdmin from '../LoyaltyAdmin'
import RulebookBatchUpload from './RulebookBatchUpload'
import { OPEN_CSV_IMPORT_EVENT } from '../lib/adminEvents'
import { useBackClose } from '../lib/useBackClose'
import PendingBadge from './PendingBadge'
import WindowHead from './WindowHead'
import SectionHelp from './SectionHelp'
import '../styles/rb-admin-v2.css'
import '../styles/upload-center.css'

type Tab = 'members' | 'gatherings' | 'rulebooks' | 'data'

function Ico({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  )
}

const TABS: { key: Tab; icon: ReactNode; label: string }[] = [
  {
    key: 'members',
    icon: (
      <Ico>
        <circle cx="9" cy="8" r="3.5" />
        <path d="M2.5 20c0-3.6 3-6 6.5-6s6.5 2.4 6.5 6M16 4.8a3.5 3.5 0 0 1 0 6.4M18 14.5c2.2.6 3.5 2.4 3.5 5.5" />
      </Ico>
    ),
    label: '成員',
  },
  {
    key: 'gatherings',
    icon: (
      <Ico>
        <rect x="3.5" y="5" width="17" height="15" rx="2" />
        <path d="M3.5 10h17M8 3v4M16 3v4" />
      </Ico>
    ),
    label: '集點聚會',
  },
  {
    key: 'rulebooks',
    icon: (
      <Ico>
        <path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.5A1.5 1.5 0 0 0 5 19.5zM5 19.5A1.5 1.5 0 0 0 6.5 21H19v-3" />
      </Ico>
    ),
    label: '上傳檔案',
  },
  {
    key: 'data',
    icon: (
      <Ico>
        <ellipse cx="12" cy="6" rx="8" ry="3" />
        <path d="M4 6v6c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6" />
      </Ico>
    ),
    label: '資料匯入',
  },
]

// 開關由 App 控制（導覽列點「管理」＝切換），這樣其他導覽按鈕可以直接取代它
export default function AdminCenter({
  isOpen,
  onToggle,
  onClose,
  pendingCount = 0,
}: {
  isOpen: boolean
  onToggle: () => void
  onClose: () => void
  pendingCount?: number
}) {
  const [tab, setTab] = useState<Tab>('members')
  // 目前分頁的搜尋／篩選圖示放在標題列這個位置（成員分頁用）
  const [headSlot, setHeadSlot] = useState<HTMLSpanElement | null>(null)
  // 沒有 ✕ 了：手機返回鍵與點背景關閉
  useBackClose(onClose, isOpen)

  function openCsvImport() {
    onClose()
    window.dispatchEvent(new Event(OPEN_CSV_IMPORT_EVENT))
  }

  return (
    <>
      <button
        type="button"
        className={`sb-item ${isOpen ? 'active' : ''}`}
        onClick={onToggle}
      >
        <span className="sb-ico" aria-hidden="true">
          <Ico>
            <circle cx="12" cy="12" r="3" />
            <path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M18.7 5.3l-2.1 2.1M7.4 16.6l-2.1 2.1" />
          </Ico>
        </span>
        <span>管理</span>
        {pendingCount > 0 && (
          <span className="sb-count" aria-label={`${pendingCount} 筆待審核`}>
            {pendingCount}
          </span>
        )}
      </button>

      {isOpen &&
        createPortal(
          <div className="ma-backdrop" onClick={onClose}>
            <div className="ac-modal" onClick={(event) => event.stopPropagation()}>
              <div className="ac-head ac-whead">
                <WindowHead
                  key={tab}
                  title="管理中心"
                  help={<span className="vip-tag">管理者</span>}
                  slotRef={tab === 'members' ? setHeadSlot : undefined}
                />
              </div>

              <div className="ac-tabs" role="tablist">
                {TABS.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    role="tab"
                    aria-selected={tab === item.key}
                    className={`ac-tab ${tab === item.key ? 'active' : ''}`}
                    onClick={() => setTab(item.key)}
                  >
                    <span className="ac-tab-ico" aria-hidden="true">
                      {item.icon}
                    </span>
                    <span className="ac-tab-label">
                      {item.label}
                      {item.key === 'rulebooks' && <PendingBadge count={pendingCount} />}
                    </span>
                  </button>
                ))}
              </div>

              <div className="ac-body">
                {tab === 'members' && <MemberAdmin toolSlot={headSlot} />}
                {tab === 'gatherings' && <LoyaltyAdmin />}
                {tab === 'rulebooks' && <RulebookBatchUpload pendingErrata={pendingCount} />}
                {tab === 'data' && (
                  <div className="ac-data">
                    <SectionHelp
                      tag="h3"
                      title="匯入 CSV（Notion 匯出）"
                      help="更新所有桌遊的資料與封面。CSV 裡沒有的遊戲會移到垃圾桶，不會直接刪除。"
                    />
                    <button type="button" className="ma-btn" onClick={openCsvImport}>
                      開始匯入 CSV
                    </button>

                    <SectionHelp
                      tag="h3"
                      title="其他資料操作在哪裡"
                      help={
                        <>
                          上傳或更換封面、編輯簡介、移到垃圾桶：打開那款遊戲的「詳細資料」。
                          <br />
                          還原、編輯原因、永久刪除：頁面最下方的垃圾桶區。
                          <br />
                          規則書 PDF、貼連結、刪除文件：本視窗的「上傳檔案」分頁。
                        </>
                      }
                    />
                  </div>
                )}
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  )
}
