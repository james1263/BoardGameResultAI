import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import type { BoardGame } from '../data/boardGames.generated'
import { supabase } from '../lib/supabase'
import { useBackClose } from '../lib/useBackClose'
import SearchToggle from './SearchToggle'
import '../styles/add-to-gathering.css'

// 今日聚會視窗右上角（管理者）：中途新增遊戲／新增成員
// 新增遊戲＝gathering_games（被移除過的遊戲清掉 removed_at 就算加回來）；新增成員＝gathering_attendees
// 新增成員時，聚會連結的人數上限（gathering_checkins.capacity，有設才動）一起 +1
// 搜尋框一打開就彈鍵盤，輸入後才列出符合的項目（清單不一次全展開）

type Person = { id: string; nickname: string }

export type AddKind = 'game' | 'member'

export default function AddToGatheringDialog({
  kind,
  gatheringId,
  boardGames,
  onClose,
  onChanged,
}: {
  kind: AddKind
  gatheringId: string
  boardGames: BoardGame[]
  onClose: () => void
  // 新增成功後呼叫（外層重讀今日聚會）
  onChanged: () => void
}) {
  useBackClose(onClose)
  const [query, setQuery] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [added, setAdded] = useState<string[]>([])
  const [gameNames, setGameNames] = useState<Set<string> | null>(null)
  const [people, setPeople] = useState<Person[] | null>(null)
  const [attendeeIds, setAttendeeIds] = useState<Set<string>>(() => new Set())

  useEffect(() => {
    let alive = true
    if (kind === 'game') {
      void supabase
        .from('gathering_games')
        .select('bgg_name, removed_at')
        .eq('gathering_id', gatheringId)
        .then((res) => {
          if (!alive) return
          const rows = (res.data ?? []) as Array<{ bgg_name: string; removed_at: string | null }>
          setGameNames(new Set(rows.filter((r) => r.removed_at === null).map((r) => r.bgg_name)))
        })
    } else {
      void Promise.all([
        supabase.from('player_profiles').select('id, nickname').order('nickname'),
        supabase.from('gathering_attendees').select('user_id').eq('gathering_id', gatheringId),
      ]).then(([p, a]) => {
        if (!alive) return
        setPeople(((p.data ?? []) as Person[]).filter((x) => x.nickname))
        setAttendeeIds(new Set(((a.data ?? []) as Array<{ user_id: string }>).map((r) => r.user_id)))
      })
    }
    return () => {
      alive = false
    }
  }, [kind, gatheringId])

  const needle = query.trim().toLowerCase()

  const gameMatches = useMemo(() => {
    if (kind !== 'game' || !gameNames || !needle) return []
    return boardGames
      .filter((g) => !gameNames.has(g.bggName) && !added.includes(g.bggName))
      .filter((g) => `${g.name} ${g.bggName}`.toLowerCase().includes(needle))
      .slice(0, 30)
  }, [kind, gameNames, boardGames, needle, added])

  const personMatches = useMemo(() => {
    if (kind !== 'member' || !people || !needle) return []
    return people
      .filter((p) => !attendeeIds.has(p.id) && !added.includes(p.id))
      .filter((p) => p.nickname.toLowerCase().includes(needle))
      .slice(0, 30)
  }, [kind, people, attendeeIds, needle, added])

  async function addGame(game: BoardGame) {
    setBusy(true)
    setMessage('')
    const restored = await supabase
      .from('gathering_games')
      .update({ removed_at: null })
      .eq('gathering_id', gatheringId)
      .eq('bgg_name', game.bggName)
      .select('bgg_name')
    let error = restored.error
    if (!error && (restored.data ?? []).length === 0) {
      const inserted = await supabase.from('gathering_games').insert({ gathering_id: gatheringId, bgg_name: game.bggName })
      error = inserted.error
    }
    setBusy(false)
    if (error) {
      setMessage('新增遊戲失敗：' + error.message)
      return
    }
    setAdded((cur) => [...cur, game.bggName])
    setQuery('')
    onChanged()
  }

  async function addMember(person: Person) {
    setBusy(true)
    setMessage('')
    const { error } = await supabase.from('gathering_attendees').insert({ gathering_id: gatheringId, user_id: person.id })
    if (error) {
      setBusy(false)
      setMessage('新增成員失敗：' + error.message)
      return
    }
    // 管理者手動加一個人，聚會連結的人數上限跟著 +1，
    // 避免已經發出連結、還沒點進來的人因為名額被手動加的人佔掉而加不進來（沒設上限就不動）
    let capMessage = ''
    const cap = await supabase.from('gathering_checkins').select('capacity').eq('gathering_id', gatheringId).maybeSingle()
    const capacity = (cap.data as { capacity: number | null } | null)?.capacity ?? null
    if (capacity !== null) {
      const bumped = await supabase
        .from('gathering_checkins')
        .update({ capacity: Math.min(capacity + 1, 500) })
        .eq('gathering_id', gatheringId)
      if (bumped.error) capMessage = '已加入成員，但連結的人數上限沒有調整成功：' + bumped.error.message
    }
    setBusy(false)
    setAdded((cur) => [...cur, person.id])
    setQuery('')
    if (capMessage) setMessage(capMessage)
    onChanged()
  }

  const loading = kind === 'game' ? gameNames === null : people === null
  const addedGames = boardGames.filter((g) => added.includes(g.bggName))
  const addedPeople = (people ?? []).filter((p) => added.includes(p.id))

  return createPortal(
    <div className="tr-backdrop tr-backdrop-x atg-backdrop" onClick={onClose}>
      <div
        className="tr-sheet tr-sheet-x atg-sheet"
        role="dialog"
        aria-modal="true"
        aria-label={kind === 'game' ? '新增遊戲' : '新增成員'}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="tr-sheet-head ui-stog-host">
          <p className="tr-sheet-title">{kind === 'game' ? '新增遊戲' : '新增成員'}</p>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <SearchToggle
              value={query}
              onChange={setQuery}
              placeholder={kind === 'game' ? '輸入遊戲名稱' : '輸入玩家暱稱'}
            />
            <button type="button" className="tr-x" aria-label="關閉" onClick={onClose}>
              ✕
            </button>
          </div>
        </div>

        <p className={message ? 'atg-error atg-status' : 'tr-muted atg-status'} aria-live="polite">
          {message || (loading ? '讀取中…' : '')}
        </p>

        {!loading && needle && kind === 'game' && gameMatches.length === 0 && <p className="tr-muted">找不到可以新增的遊戲。</p>}
        {!loading && needle && kind === 'member' && personMatches.length === 0 && <p className="tr-muted">找不到可以新增的玩家。</p>}

        {!loading && !needle && <p className="tr-muted">按右上角的放大鏡搜尋{kind === 'game' ? '遊戲' : '玩家'}。</p>}
        {(kind === 'game' ? gameMatches.length > 0 : personMatches.length > 0) && (
          <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed', marginTop: 6 }}>
            <colgroup>
              <col />
              <col style={{ width: 96 }} />
            </colgroup>
            <thead>
              <tr style={{ textAlign: 'left', fontSize: 13, opacity: 0.75 }}>
                <th style={{ padding: '4px 6px', fontWeight: 600 }}>{kind === 'game' ? '遊戲' : '玩家'}</th>
                <th style={{ padding: '4px 0 4px 6px' }} />
              </tr>
            </thead>
            <tbody>
              {kind === 'game'
                ? gameMatches.map((g) => (
                    <tr key={g.bggName} style={{ borderTop: '1px solid rgba(127,127,127,0.3)' }}>
                      <td style={{ padding: '8px 6px', fontWeight: 600, overflowWrap: 'anywhere' }}>{g.name}</td>
                      <td style={{ padding: '8px 0 8px 6px', textAlign: 'right' }}>
                        <button type="button" className="loy-mini-btn" disabled={busy} onClick={() => void addGame(g)}>
                          ＋ 加入
                        </button>
                      </td>
                    </tr>
                  ))
                : personMatches.map((p) => (
                    <tr key={p.id} style={{ borderTop: '1px solid rgba(127,127,127,0.3)' }}>
                      <td style={{ padding: '8px 6px', fontWeight: 600, overflowWrap: 'anywhere' }}>{p.nickname}</td>
                      <td style={{ padding: '8px 0 8px 6px', textAlign: 'right' }}>
                        <button type="button" className="loy-mini-btn" disabled={busy} onClick={() => void addMember(p)}>
                          ＋ 加入
                        </button>
                      </td>
                    </tr>
                  ))}
            </tbody>
          </table>
        )}

        {added.length > 0 && (
          <p className="tr-muted">
            已新增：{kind === 'game' ? addedGames.map((g) => g.name).join('、') : addedPeople.map((p) => p.nickname).join('、')}
          </p>
        )}
      </div>
    </div>,
    document.body,
  )
}
