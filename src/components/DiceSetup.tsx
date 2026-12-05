import { useEffect, useRef, useState } from 'react'
import DiceEditor from './DiceEditor'
import { loadDice } from './DiceTool'
import { HelpNote } from './HelpNote'
import { DeleteButton, SwipeRow } from './SwipeRow'
import { checkVip, saveWithGame, type DiceRow } from '../lib/scoreSheet'
import {
  MAX_DICE,
  MAX_DICE_GROUPS,
  diceSummaryText,
  diceTemplate,
  faceTotal,
  newDiceGroup,
  type DiceGroup,
} from '../lib/gameTable'
import { type DiceConfig } from '../lib/toolWorkspace'
import { useInnerBack, type BackStack } from '../lib/useInnerBack'

// 擲骰設定頁（小工具工作區、歷史工具編輯、新增聚會精靈共用）。
// askSave＝按「下一步」後，VIP 會被問要不要儲存（可輸入名稱與自訂遊戲名稱、可分享）。

export function diceConfigOf(groups: DiceGroup[]): DiceConfig {
  return {
    count: groups[0].count,
    sides: faceTotal(groups[0].faces),
    group: groups[0],
    groups,
  }
}

export function groupsOfConfig(cfg: DiceConfig): DiceGroup[] {
  return cfg.groups && cfg.groups.length > 0 ? cfg.groups : cfg.group ? [cfg.group] : []
}

export function groupToDiceRow(g: DiceGroup): DiceRow {
  return {
    name: g.name.trim().slice(0, 12),
    icon: g.icon ?? '🎲',
    count: g.count,
    faces: g.faces.map((f) => ({ label: f.label, qty: f.qty })),
  }
}

export function diceRowToGroup(r: DiceRow): DiceGroup {
  return { ...newDiceGroup(), name: r.name, icon: r.icon, count: r.count, faces: r.faces.map((f) => ({ ...f })) }
}

export type DiceSeed = {
  id: string | null
  title: string
  customName: string
  shared: boolean
  groups: DiceGroup[]
  // 編輯已存的骰子時保留原本綁的遊戲
  bggName?: string | null
}

export function DiceSetup({
  onNext,
  askSave = false,
  nextLabel = '下一步',
  seed,
  inject,
  onPrev,
  backStack,
  gameBgg,
  gameName,
}: {
  // savedId：這次有儲存就是範本 id，沒儲存是 null
  onNext: (cfg: DiceConfig, savedId?: string | null) => void
  askSave?: boolean
  nextLabel?: string
  // 編輯已儲存的骰子（歷史工具）：帶入原本的組與名稱
  seed?: DiceSeed
  // 歷史工具套用：把選到的組加進目前這一頁（n 變了才加一次）
  inject?: { n: number; groups: DiceGroup[] } | null
  onPrev?: () => void
  // 標題列 ×：骰面編輯、儲存提問都只退一層，由這裡接手
  backStack?: BackStack
  // 小工具選了遊戲：儲存直接綁這款遊戲（不用再填自訂遊戲名稱）
  gameBgg?: string | null
  gameName?: string
}) {
  const saved = loadDice()
  // 每一組骰子各自設定顆數與骰面（最多 MAX_DICE_GROUPS 組）；快速選 d4～d20 或自訂骰面
  const [groups, setGroups] = useState<DiceGroup[]>(
    () => seed?.groups ?? [{ ...newDiceGroup(), count: saved.count, faces: diceTemplate(saved.sides) }],
  )
  const [editingId, setEditingId] = useState<string | null>(null)
  const [fresh, setFresh] = useState(false)
  const [asking, setAsking] = useState(false)
  const [isVip, setIsVip] = useState(false)
  const [title, setTitle] = useState(seed?.title ?? '')
  const [customName, setCustomName] = useState(seed?.customName ?? '')
  const [shareIt, setShareIt] = useState(seed?.shared ?? false)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const editing = groups.find((g) => g.id === editingId) ?? null
  const lastInject = useRef(0)

  useInnerBack(backStack, editing !== null || asking, 2, () => {
    if (editing) {
      if (fresh) setGroups((cur) => cur.filter((x) => x.id !== editing.id))
      setEditingId(null)
      setFresh(false)
      return true
    }
    if (asking) {
      setAsking(false)
      return true
    }
    return false
  })

  useEffect(() => {
    if (!askSave) return
    let alive = true
    void checkVip().then((v) => {
      if (alive) setIsVip(v)
    })
    return () => {
      alive = false
    }
  }, [askSave])

  useEffect(() => {
    if (!inject || inject.n === lastInject.current) return
    lastInject.current = inject.n
    setGroups((cur) => [...cur, ...inject.groups].slice(0, MAX_DICE_GROUPS))
  }, [inject])

  function nameOf(g: DiceGroup): string {
    if (g.name.trim()) return g.name.trim()
    return g.faces.every((f) => /^\d+$/.test(f.label) && f.qty === 1) ? `d${g.faces.length}` : '自訂骰'
  }

  function addGroup() {
    const g = newDiceGroup()
    setGroups((cur) => [...cur, g])
    setEditingId(g.id)
    setFresh(true)
  }

  function next() {
    if (askSave && isVip) {
      setMsg('')
      setAsking(true)
      return
    }
    onNext(diceConfigOf(groups), null)
  }

  async function persist() {
    setBusy(true)
    setMsg('')
    const res = await saveWithGame({
      tpl: {
        id: seed?.id ?? null,
        title: title.trim() || '骰組',
        customName: gameBgg ? null : customName.trim().slice(0, 40) || null,
        bggName: seed?.bggName ?? null,
        isOfficial: false,
        isShared: Boolean(gameBgg) || shareIt,
        mine: true,
        rows: [],
        diceRows: groups.map(groupToDiceRow),
        tool: 'dice',
      },
      gameBgg: gameBgg ?? null,
      gameName: gameName ?? '',
      all: [],
      askBind: false,
      askShare: false,
    })
    setBusy(false)
    if (!res.tpl) {
      setMsg(res.message || '儲存失敗，請稍後再試。')
      return
    }
    onNext(diceConfigOf(groups), res.tpl.id)
  }

  if (editing) {
    return (
      <div className="tw-setup-body">
        <div className="gtb-root gtb-root tw-dice-editor">
          <DiceEditor
            initial={editing}
            hideCount
            onSave={(g) => {
              setGroups((cur) => cur.map((x) => (x.id === g.id ? g : x)))
              setEditingId(null)
              setFresh(false)
            }}
            onCancel={() => {
              if (fresh) setGroups((cur) => cur.filter((x) => x.id !== editing.id))
              setEditingId(null)
              setFresh(false)
            }}
          />
        </div>
      </div>
    )
  }

  return (
    <div className="tw-setup-body">
      <HelpNote text={`最多 ${MAX_DICE_GROUPS} 組骰子，每組各自設定顆數與骰面（例如 A 骰 2 顆＋B 骰 1 顆）。點「編輯」可選 d4～d20 或自訂骰面符號。手機把骰子往右滑可刪除。`} />
      <ul className="tw-note" style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 8 }}>
        {groups.map((g) => (
          <li key={g.id}>
            <SwipeRow disabled={asking || groups.length <= 1} onDelete={() => setGroups((cur) => cur.filter((x) => x.id !== g.id))}>
              <div className="ds-row">
                <div className="ds-main">
                  <b>{nameOf(g)}</b>
                  <span className="gt-hint ds-sum">骰面：{diceSummaryText(g)}</span>
                </div>
                <div className="ds-ctl">
                  <button
                    type="button"
                    className="gt-secondary"
                    aria-label={`${nameOf(g)}少一顆`}
                    disabled={asking || g.count <= 1}
                    onClick={() => setGroups((cur) => cur.map((x) => (x.id === g.id ? { ...x, count: x.count - 1 } : x)))}
                  >
                    −
                  </button>
                  <span className="ds-n">{g.count} 顆</span>
                  <button
                    type="button"
                    className="gt-secondary"
                    aria-label={`${nameOf(g)}多一顆`}
                    disabled={asking || g.count >= MAX_DICE}
                    onClick={() => setGroups((cur) => cur.map((x) => (x.id === g.id ? { ...x, count: x.count + 1 } : x)))}
                  >
                    ＋
                  </button>
                  <button type="button" className="gt-secondary" disabled={asking} onClick={() => setEditingId(g.id)}>
                    編輯
                  </button>
                  {groups.length > 1 && (
                    <DeleteButton
                      className="gt-secondary"
                      disabled={asking}
                      onDelete={() => setGroups((cur) => cur.filter((x) => x.id !== g.id))}
                    />
                  )}
                </div>
              </div>
            </SwipeRow>
          </li>
        ))}
      </ul>
      <button type="button" className="gt-secondary" disabled={asking || groups.length >= MAX_DICE_GROUPS} onClick={addGroup}>
        ＋ 新增一組骰子（{groups.length}／{MAX_DICE_GROUPS}）
      </button>

      {msg && <p className="gt-msg">{msg}</p>}

      {asking ? (
        <div className="ss-savebox">
          <p className="ss-section">要儲存這組骰子嗎？</p>
          <p className="gt-hint">
            {gameBgg
              ? `儲存後會成為「${gameName || gameBgg}」的歷史設定，下次可以從右上角的時鐘快速帶入，也能只挑其中幾組。`
              : '儲存後，下次在小工具右上角的時鐘可以快速帶入，也能只挑其中幾組（自訂名稱最多 5 份）。'}
          </p>
          <input
            className="gt-input"
            value={title}
            maxLength={40}
            placeholder="名稱（例：戰鬥骰組）"
            aria-label="名稱"
            onChange={(event) => setTitle(event.target.value)}
          />
          {!gameBgg && (
            <input
              className="gt-input"
              value={customName}
              maxLength={40}
              placeholder="遊戲名稱（選填）"
              aria-label="遊戲名稱"
              onChange={(event) => setCustomName(event.target.value)}
            />
          )}
          {gameBgg ? (
            <p className="gt-hint">存起來會分享給其他 VIP（只分享骰組，不顯示你的名字）。</p>
          ) : (
            <label className="ss-share">
              <input type="checkbox" checked={shareIt} onChange={(event) => setShareIt(event.target.checked)} />
              分享給其他 VIP（不顯示你的名字）
            </label>
          )}
          <button type="button" className="gt-primary" disabled={busy} onClick={() => void persist()}>
            {busy ? '儲存中…' : `儲存並${nextLabel}`}
          </button>
          <button type="button" className="gt-secondary" disabled={busy} onClick={() => onNext(diceConfigOf(groups), null)}>
            不儲存，{nextLabel}
          </button>
        </div>
      ) : onPrev ? null : (
        <div className="gt-actions">
          <button type="button" className="gt-primary" disabled={groups.length === 0} onClick={next}>
            {nextLabel}
          </button>
        </div>
      )}

      {onPrev && (
        <div className="tw-navbar">
          <button type="button" className="gt-secondary" disabled={busy} onClick={() => (asking ? setAsking(false) : onPrev())}>
            ‹ 上一步
          </button>
          {!asking && (
            <button type="button" className="gt-primary" disabled={groups.length === 0} onClick={next}>
              {nextLabel}
            </button>
          )}
        </div>
      )}
    </div>
  )
}

export default DiceSetup
