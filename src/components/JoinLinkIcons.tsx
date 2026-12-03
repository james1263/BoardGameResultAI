import { useState } from 'react'
import { showNotice } from '../lib/askConfirm'
import QrCodeButton from './QrCodeButton'

// 聚會報到連結：複製連結、顯示 QR Code 兩顆圖示鈕（聚會管理的每一場、今日聚會視窗右上角共用）
export function joinLinkOf(token: string): string {
  return `${window.location.origin}/?join=${token}&openExternalBrowser=1`
}

export default function JoinLinkIcons({ token, disabled }: { token: string; disabled?: boolean }) {
  const [copied, setCopied] = useState(false)

  async function copy() {
    const link = joinLinkOf(token)
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      await showNotice('請長按下面的網址複製，傳給今天來玩的人：\n\n' + link)
    }
  }

  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
      {copied && <small>已複製</small>}
      <button
        type="button"
        className="ui-iconbtn"
        aria-label="複製聚會連結"
        disabled={disabled}
        onClick={() => void copy()}
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M10 13a5 5 0 0 0 7.07 0l3-3a5 5 0 0 0-7.07-7.07l-1.5 1.5" />
          <path d="M14 11a5 5 0 0 0-7.07 0l-3 3a5 5 0 0 0 7.07 7.07l1.5-1.5" />
        </svg>
      </button>
      <QrCodeButton link={joinLinkOf(token)} disabled={disabled} iconOnly />
    </span>
  )
}
