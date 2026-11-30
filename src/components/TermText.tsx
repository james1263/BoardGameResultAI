import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { getTerm, type TermInfo } from '../data/component/termRegistry'
import { getTermImageUrl } from '../lib/termImage'
import {
  clearTermOverride,
  getOverride,
  overridesJson,
  refreshTermOverrides,
  saveTermOverride,
  useIsAdmin,
  useTermOverrides,
} from '../lib/termOverrides'
import { getMyTermSuggestions, submitTermSuggestion } from '../lib/termSuggestions'
import { useBackClose } from '../lib/useBackClose'
import '../styles/term-image.css'

// 文字裡的名詞標記是 {{名詞編號}}；畫面上換成目前的名稱（管理者改過就是改過的名稱）。
// VIP／管理者可以點一下（或長按）名詞看圖；管理者還可以在視窗裡修改名稱與備註；其他人只看到名稱，不能點。
const MARK = /\{\{([a-z0-9-]+)\}\}/g

// 名詞檢視權限由外層一次查好（不要每個名詞各問一次資料庫）
const TermViewContext = createContext(false)
export const TermViewProvider = TermViewContext.Provider

// 搜尋用：把標記換成名稱
export function stripTerms(text: string): string {
  return text.replace(MARK, (_m, id: string) => getTerm(id)?.name ?? '')
}

function TermDialog({
  term,
  isAdmin,
  onClose,
}: {
  term: TermInfo
  isAdmin: boolean
  onClose: () => void
}) {
  useBackClose(onClose)
  const [url, setUrl] = useState<string | null>(null)
  const [state, setState] = useState<'loading' | 'ok' | 'error'>(
    term.imagePath ? 'loading' : 'error',
  )
  const [editing, setEditing] = useState(false)
  const [nameZh, setNameZh] = useState(() => getOverride(term.id)?.nameZh ?? '')
  const [note, setNote] = useState(() => getOverride(term.id)?.note ?? '')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  // VIP 提出修正（階段③）：送出後要管理者審核才會生效
  const [sugOpen, setSugOpen] = useState(false)
  const [sugName, setSugName] = useState('')
  const [sugNote, setSugNote] = useState('')
  const [sugHint, setSugHint] = useState('')

  useEffect(() => {
    let alive = true
    if (!term.imagePath) return
    void getTermImageUrl(term.imagePath).then((u) => {
      if (!alive) return
      setUrl(u)
      setState(u ? 'ok' : 'error')
    })
    return () => {
      alive = false
    }
  }, [term.imagePath])

  async function save() {
    if (busy) return
    setBusy(true)
    setMsg('')
    const err = await saveTermOverride({ termId: term.id, bggName: term.bggName, nameZh, note })
    if (!err) await refreshTermOverrides()
    setBusy(false)
    if (err) {
      setMsg(err)
      return
    }
    setMsg('已儲存。')
    setEditing(false)
  }

  async function reset() {
    if (busy) return
    setBusy(true)
    setMsg('')
    const err = await clearTermOverride(term.id)
    if (!err) await refreshTermOverrides()
    setBusy(false)
    if (err) {
      setMsg(err)
      return
    }
    setNameZh('')
    setNote('')
    setMsg('已還原成預設。')
    setEditing(false)
  }

  async function openSuggest() {
    setSugOpen(true)
    setMsg('')
    setSugHint('')
    setSugName(getOverride(term.id)?.nameZh ?? '')
    setSugNote(getOverride(term.id)?.note ?? '')
    const mine = (await getMyTermSuggestions()).filter((s) => s.term_id === term.id)
    const pending = mine.find((s) => s.status === 'pending')
    if (pending) {
      setSugName(pending.name_zh)
      setSugNote(pending.note)
      setSugHint('你已經有一筆待審的修正，再送出會覆蓋它。')
      return
    }
    const rejected = mine.find((s) => s.status === 'rejected')
    if (rejected) setSugHint('上次的修正被退回：' + (rejected.reject_reason || '（沒有寫原因）'))
  }

  async function sendSuggest() {
    if (busy) return
    setBusy(true)
    setMsg('')
    const err = await submitTermSuggestion({
      termId: term.id,
      bggName: term.bggName,
      nameZh: sugName.trim(),
      note: sugNote.trim(),
    })
    setBusy(false)
    if (err) {
      setMsg(err)
      return
    }
    setMsg('已送出，管理者審核通過後才會生效。')
    setSugOpen(false)
  }

  async function copyAll() {
    try {
      await navigator.clipboard.writeText(overridesJson())
      setMsg('已複製全部覆蓋表（JSON）。')
    } catch {
      setMsg('複製失敗，這個瀏覽器不允許。')
    }
  }

  return createPortal(
    <div className="term-backdrop" onClick={onClose}>
      <div
        className="term-box"
        role="dialog"
        aria-label={term.name}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="term-head">
          <strong>{term.name}</strong>
          <button type="button" className="term-x" aria-label="關閉" onClick={onClose}>
            ✕
          </button>
        </div>
        <div className="term-img">
          {state === 'loading' && <p className="term-msg">載入中…</p>}
          {state === 'ok' && url && <img src={url} alt={term.name} />}
          {state === 'error' && (
            <p className="term-msg">{term.imagePath ? '圖片載入失敗。' : '這個名詞沒有圖片。'}</p>
          )}
        </div>
        {term.note && <p className="term-note">{term.note}</p>}
        {term.source && <p className="term-src">{term.source}</p>}

        {isAdmin && (
          <div className="term-edit">
            {!editing ? (
              <button type="button" className="term-btn" onClick={() => setEditing(true)}>
                修改名稱
              </button>
            ) : (
              <>
                <p className="term-edit-hint">預設名稱：{term.defaultName}</p>
                <input
                  className="term-in"
                  value={nameZh}
                  maxLength={60}
                  placeholder="中文名稱（留空＝用預設）"
                  aria-label="中文名稱"
                  onChange={(event) => setNameZh(event.target.value)}
                />
                <textarea
                  className="term-in"
                  value={note}
                  maxLength={300}
                  rows={3}
                  placeholder="備註（選填）"
                  aria-label="備註"
                  onChange={(event) => setNote(event.target.value)}
                />
                <div className="term-edit-row">
                  <button type="button" className="term-btn main" disabled={busy} onClick={() => void save()}>
                    {busy ? '儲存中…' : '儲存'}
                  </button>
                  <button
                    type="button"
                    className="term-btn"
                    disabled={busy || !term.overridden}
                    onClick={() => void reset()}
                  >
                    還原預設
                  </button>
                  <button type="button" className="term-btn" disabled={busy} onClick={() => setEditing(false)}>
                    取消
                  </button>
                </div>
                <button type="button" className="term-linkbtn" onClick={() => void copyAll()}>
                  複製全部覆蓋表（JSON）
                </button>
              </>
            )}
            {msg && <p className="term-edit-hint">{msg}</p>}
          </div>
        )}

        {!isAdmin && (
          <div className="term-edit">
            {!sugOpen ? (
              <button type="button" className="term-btn" onClick={() => void openSuggest()}>
                提出修正
              </button>
            ) : (
              <>
                <p className="term-edit-hint">目前名稱：{term.name}</p>
                {sugHint && <p className="term-edit-hint">{sugHint}</p>}
                <input
                  className="term-in"
                  value={sugName}
                  maxLength={60}
                  placeholder="建議的中文名稱"
                  aria-label="建議的中文名稱"
                  onChange={(event) => setSugName(event.target.value)}
                />
                <textarea
                  className="term-in"
                  value={sugNote}
                  maxLength={300}
                  rows={3}
                  placeholder="備註或理由（選填）"
                  aria-label="備註或理由"
                  onChange={(event) => setSugNote(event.target.value)}
                />
                <div className="term-edit-row">
                  <button
                    type="button"
                    className="term-btn main"
                    disabled={busy || (!sugName.trim() && !sugNote.trim())}
                    onClick={() => void sendSuggest()}
                  >
                    {busy ? '送出中…' : '送出'}
                  </button>
                  <button type="button" className="term-btn" disabled={busy} onClick={() => setSugOpen(false)}>
                    取消
                  </button>
                </div>
              </>
            )}
            {msg && <p className="term-edit-hint">{msg}</p>}
          </div>
        )}
      </div>
    </div>,
    document.body,
  )
}

export default function TermText({ text }: { text: string }) {
  const canView = useContext(TermViewContext)
  const isAdmin = useIsAdmin()
  // 覆蓋表更新時（讀到新資料、管理者剛存檔）重畫名稱
  useTermOverrides()
  const [openId, setOpenId] = useState<string | null>(null)
  // 手機長按（約 0.5 秒）：沒移動超過 10px 才算；長按開啟後要吃掉手指放開時的 click，避免開兩次
  const pressTimer = useRef<number | null>(null)
  const pressStart = useRef<{ x: number; y: number } | null>(null)
  const longFired = useRef(false)

  useEffect(
    () => () => {
      if (pressTimer.current !== null) window.clearTimeout(pressTimer.current)
    },
    [],
  )

  function cancelPress() {
    if (pressTimer.current !== null) window.clearTimeout(pressTimer.current)
    pressTimer.current = null
    pressStart.current = null
  }

  if (!text.includes('{{')) return <>{text}</>

  const openTerm = openId ? getTerm(openId) : undefined
  const parts: (string | TermInfo)[] = []
  let last = 0
  for (const m of text.matchAll(MARK)) {
    const index = m.index ?? 0
    if (index > last) parts.push(text.slice(last, index))
    const term = getTerm(m[1])
    parts.push(term ?? text.slice(index, index + m[0].length))
    last = index + m[0].length
  }
  if (last < text.length) parts.push(text.slice(last))

  return (
    <>
      {parts.map((part, i) => {
        if (typeof part === 'string') return part
        // 有圖片且是 VIP／管理者可以點；管理者就算沒有圖片也能點（為了修改名稱）
        if (!isAdmin && (!canView || !part.imagePath)) return part.name
        return (
          <button
            key={i}
            type="button"
            className="term-link"
            onClick={() => {
              if (longFired.current) {
                longFired.current = false
                return
              }
              setOpenId(part.id)
            }}
            onTouchStart={(event) => {
              const t = event.touches[0]
              cancelPress()
              longFired.current = false
              pressStart.current = { x: t.clientX, y: t.clientY }
              pressTimer.current = window.setTimeout(() => {
                longFired.current = true
                pressTimer.current = null
                setOpenId(part.id)
              }, 500)
            }}
            onTouchMove={(event) => {
              const s = pressStart.current
              const t = event.touches[0]
              if (s && Math.hypot(t.clientX - s.x, t.clientY - s.y) > 10) cancelPress()
            }}
            onTouchEnd={() => {
              cancelPress()
              // iPhone 長按後常常不會送 click；放開後稍等就把旗標清掉，避免吃掉下一次真正的點擊
              if (longFired.current) {
                window.setTimeout(() => {
                  longFired.current = false
                }, 450)
              }
            }}
            onTouchCancel={cancelPress}
            onContextMenu={(event) => {
              event.preventDefault()
              setOpenId(part.id)
            }}
          >
            {part.name}
          </button>
        )
      })}
      {openTerm && <TermDialog term={openTerm} isAdmin={isAdmin} onClose={() => setOpenId(null)} />}
    </>
  )
}
