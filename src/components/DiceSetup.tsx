import { useEffect, useRef, useState } from 'react'
import DiceEditor, { DiceQuickBar, customDiceName } from './DiceEditor'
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
import SaveStep, { newSaveChoice, type SaveChoice } from './ToolSaveStep'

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

// 骰子組的內容指紋：沒有更動任何東西就不問要不要儲存
function groupsKey(gs: DiceGroup[]): string {
  return JSON.stringify(gs.map((g) => [g.name.trim(), g.icon ?? '🎲', g.count, g.faces.map((f) => [f.label, f.qty])]))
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
  // 是否儲存／是否分享：預設都「否」；編輯歷史工具裡已存的骰組才預設「是」（不然改了等於沒改）
  const [choice, setChoice] = useState<SaveChoice>(() =>
    newSaveChoice({
      save: Boolean(seed?.id),
      share: Boolean(seed?.id) && (seed?.shared ?? false),
      title: seed?.title ?? '',
      customName: seed?.customName ?? '',
      bggName: seed?.bggName ?? null,
    }),
  )
  // 一開始的骰子組
  const startKey = useRef(groupsKey(groups))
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
    // 沒有更動任何骰子（顆數、骰面）就不問要不要儲存
    const changed = groupsKey(groups) !== startKey.current
    if (askSave && isVip && (changed || Boolean(seed?.id))) {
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
        title: choice.title.trim() || '骰組',
        customName: gameBgg || choice.bggName ? null : choice.customName.trim().slice(0, 40) || null,
        bggName: gameBgg ? (seed?.bggName ?? null) : choice.bggName,
        isOfficial: false,
        isShared: choice.share,
        mine: true,
        rows: [],
        diceRows: groups.map(groupToDiceRow),
        tool: 'dice',
      },
      gameBgg: gameBgg ?? choice.bggName ?? null,
      gameName: gameName || choice.gameLabel,
      all: [],
      askBind: false,
      askShare: false,
    })
    setBusy(false)
    // 左右比較時選了「保留以前的」：不存，照這組骰子直接使用
    if (res.skipped) {
      onNext(diceConfigOf(groups), null)
      return
    }
    if (!res.tpl) {
      setMsg(res.message || '儲存失敗，請稍後再試。')
      return
    }
    onNext(diceConfigOf(groups), res.tpl.id)
  }

  // 「是否儲存」按「是」才存；「否」直接往下
  function confirmSave() {
    if (choice.save && !choice.title.trim()) {
      setMsg('請先填名稱。')
      return
    }
    if (choice.save) void persist()
    else onNext(diceConfigOf(groups), null)
  }

  if (editing) {
    return (
      <div className="tw-setup-body">
        <div className="gtb-root gtb-root tw-dice-editor">
          <DiceEditor
            initial={editing}
            hideCount
            autoName={fresh ? customDiceName(groups.filter((x) => x.id !== editing.id)) : undefined}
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

  // 按「下一步」後的畫面：是否儲存、是否分享（各兩個選項，預設都是「否」）
  if (asking) {
    return (
      <div className="tw-setup-body">
        <SaveStep
          what="骰組"
          gameBgg={gameBgg}
          gameName={gameName}
          value={choice}
          onChange={setChoice}
          namePlaceholder="名稱（例：戰鬥骰組）"
          msg={msg}
        />
        <div className="tw-navbar">
          <button type="button" className="gt-secondary" disabled={busy} onClick={() => setAsking(false)}>
            ‹ 上一步
          </button>
          <button type="button" className="gt-primary" disabled={busy} onClick={confirmSave}>
            {busy ? '儲存中…' : nextLabel}
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="tw-setup-body">
      <HelpNote text={`最多 ${MAX_DICE_GROUPS} 組骰子，每組各自設定顆數與骰面（例如 A 骰 2 顆＋B 骰 1 顆）。點上面的 d4～d20 一鍵加骰，或展開「自訂骰面」。手機把骰子往右滑可刪除。`} />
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
      <DiceQuickBar
        groups={groups}
        max={MAX_DICE_GROUPS}
        onAdd={(g) => setGroups((cur) => [...cur, g].slice(0, MAX_DICE_GROUPS))}
        onCustom={addGroup}
      />
      <p className="gt-hint">
        已有 {groups.length}／{MAX_DICE_GROUPS} 組
      </p>

      {msg && <p className="gt-msg">{msg}</p>}

      <div className="tw-navbar">
        {onPrev && (
          <button type="button" className="gt-secondary" onClick={onPrev}>
            ‹ 上一步
          </button>
        )}
        <button type="button" className="gt-primary" disabled={groups.length === 0} onClick={next}>
          {nextLabel}
        </button>
      </div>
    </div>
  )
}

export default DiceSetup
