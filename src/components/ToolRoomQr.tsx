import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import QRCode from 'qrcode'
import { useBackClose } from '../lib/useBackClose'
import { showNotice } from '../lib/askConfirm'
import { toolRoomLink } from '../lib/toolRoom'
import '../styles/qr-code-dialog.css'

// 小工具房間的分享視窗：QR Code ＋ 複製連結（只有視窗，開關由外面控制；樣式沿用聚會 QR Code 視窗）
export default function ToolRoomQr({ token, onClose }: { token: string; onClose: () => void }) {
  const [dataUrl, setDataUrl] = useState('')
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)
  const link = toolRoomLink(token)

  useBackClose(onClose, true)

  useEffect(() => {
    let cancelled = false
    QRCode.toDataURL(link, { errorCorrectionLevel: 'M', margin: 2, width: 1024, color: { dark: '#000000', light: '#ffffff' } })
      .then((url) => {
        if (!cancelled) setDataUrl(url)
      })
      .catch((e: unknown) => {
        if (!cancelled) setError('產生 QR Code 失敗：' + (e instanceof Error ? e.message : String(e)))
      })
    return () => {
      cancelled = true
    }
  }, [link])

  async function copy() {
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      await showNotice('請長按下面的網址複製：\n\n' + link)
    }
  }

  return createPortal(
    <div className="qrd-backdrop" style={{ zIndex: 9999 }} onClick={onClose}>
      <div className="qrd-box" role="dialog" aria-modal="true" aria-label="小工具房間 QR Code" onClick={(event) => event.stopPropagation()}>
        <button type="button" className="qrd-close" aria-label="關閉" onClick={onClose}>
          ✕
        </button>
        <p className="qrd-title">掃描加入這個小工具房間</p>
        <div className="qrd-img-wrap">
          {dataUrl && <img className="qrd-img" src={dataUrl} alt="小工具房間 QR Code" />}
          {!dataUrl && !error && <p className="qrd-note">產生中…</p>}
          {error && <p className="qrd-note">{error}</p>}
        </div>
        <p className="qrd-hint">掃的人要用 Google 登入並且是 VIP，再選「玩家 N」入座。連結 30 分鐘內有效，之後新的人不能加入，已入座的人仍可換位。</p>
        <button type="button" className="qrd-btn" onClick={() => void copy()}>
          {copied ? '已複製' : '複製連結'}
        </button>
      </div>
    </div>,
    document.body,
  )
}
