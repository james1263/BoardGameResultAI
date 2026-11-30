import { memo, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { Gallery, GalleryItem } from '../data/quickReview/galleries'
import { getTermImageUrl } from '../lib/termImage'
import { getOverride, useTermOverrides } from '../lib/termOverrides'
import { useBackClose } from '../lib/useBackClose'
import '../styles/term-image.css'
import '../styles/term-gallery.css'

// 點縮圖放大（沿用名詞看圖視窗的外觀）
function Lightbox({
  item,
  note,
  onClose,
}: {
  item: GalleryItem
  note: string
  onClose: () => void
}) {
  useBackClose(onClose)
  const ov = getOverride(item.id)
  const label = ov?.nameZh || item.label
  const [url, setUrl] = useState<string | null>(null)
  const [state, setState] = useState<'loading' | 'ok' | 'error'>(item.path ? 'loading' : 'error')
  useEffect(() => {
    if (!item.path) return
    let alive = true
    void getTermImageUrl(item.path).then((u) => {
      if (!alive) return
      setUrl(u)
      setState(u ? 'ok' : 'error')
    })
    return () => {
      alive = false
    }
  }, [item.path])
  return createPortal(
    <div className="term-backdrop" onClick={onClose}>
      <div
        className="term-box"
        role="dialog"
        aria-label={label}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="term-head">
          <strong>{label}</strong>
          <button type="button" className="term-x" aria-label="關閉" onClick={onClose}>
            ✕
          </button>
        </div>
        <div className="term-img tg-pop">
          {state === 'loading' && <p className="term-msg">載入中…</p>}
          {state === 'ok' && url && <img src={url} alt={label} />}
          {state === 'error' && (
            <p className="term-msg">{item.path ? '圖片載入失敗。' : '這張沒有圖片。'}</p>
          )}
        </div>
        {item.text && <p className="tg-text">{item.text}</p>}
        {ov?.note && <p className="term-note">{ov.note}</p>}
        <p className="term-src">
          {item.src ? `${item.src}。` : ''}
          {note}
        </p>
      </div>
    </div>,
    document.body,
  )
}

// 縮圖：捲到附近才去要圖（簽名網址），不會一次載 168 張
function Tile({
  item,
  aspect,
  onOpen,
}: {
  item: GalleryItem
  aspect: number
  onOpen: (item: GalleryItem) => void
}) {
  const ref = useRef<HTMLButtonElement | null>(null)
  const [url, setUrl] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const label = getOverride(item.id)?.nameZh || item.label

  useEffect(() => {
    const el = ref.current
    if (!el || !item.path) return
    let alive = true
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return
        io.disconnect()
        void getTermImageUrl(item.path).then((u) => {
          if (!alive) return
          if (u) setUrl(u)
          else setFailed(true)
        })
      },
      { rootMargin: '240px' },
    )
    io.observe(el)
    return () => {
      alive = false
      io.disconnect()
    }
  }, [item.path])

  return (
    <button
      type="button"
      ref={ref}
      className="tg-tile"
      aria-label={label}
      onClick={() => onOpen(item)}
    >
      <span className="tg-thumb" style={{ aspectRatio: String(aspect) }}>
        {url && <img src={url} alt={label} decoding="async" draggable={false} />}
        {failed && <span className="tg-fail">失敗</span>}
        {!item.path && <span className="tg-fail">無圖</span>}
      </span>
      <span className="tg-cap">{label}</span>
    </button>
  )
}

// 預設收起；打開才畫縮圖（所以沒打開就不會載入任何圖片）
const TermGallery = memo(function TermGallery({ gallery }: { gallery: Gallery }) {
  const [open, setOpen] = useState<GalleryItem | null>(null)
  useTermOverrides() // 覆蓋表更新時重畫，縮圖名字才會跟著換
  if (gallery.items.length === 0) return null
  return (
    <details className="qr-fold tg-fold" data-qr-title={gallery.title}>
      <summary className="qr-sum">
        {gallery.title}（{gallery.items.length}）
      </summary>
      <div className="tg-grid">
        {gallery.items.map((item) => (
          <Tile key={item.id} item={item} aspect={gallery.aspect} onOpen={setOpen} />
        ))}
      </div>
      {open && <Lightbox item={open} note={gallery.note} onClose={() => setOpen(null)} />}
    </details>
  )
})

export default TermGallery
