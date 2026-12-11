import { useState } from 'react'
import type { GameTableData } from '../lib/gameTable'
import type { RoomTablesApi } from '../lib/gameTableSync'
import { SEAT_EVENT } from './GameSeats'
import {
  expansionsOf,
  modulesOf,
  moduleKey,
  normalizeExpansions,
  startResourceValues,
  startRows,
  startScoreRows,
  type StartProgress,
  type StartStepKind,
} from '../data/component/officialTools'
import { playerLabel, rolesOf } from '../data/component/tableRoles'
import '../styles/game-start-flow.css'

// 規則 208 開桌步驟面板：有官方資源計數器、登記了 startFlow 的款式（目前只有羅倫佐），
// 開桌後依序問「擴充與模組（規則 210，同一步、兩區）→ 順位 → 起始能力」，全部處理完（最後一步按「完成」）才出現基礎資源。
// 取代資源計數器的位置；只有管理者能往下走，其他玩家看到目前進度，順位與家族照原本的跳出視窗自己選。
// 步驟進度不另存欄位：見 officialTools.ts 的 startProgress。

type Props = {
  table: GameTableData
  api: RoomTablesApi
  isAdmin: boolean
  myId: string | null
  progress: StartProgress
  onSkip: (kind: StartStepKind) => void
}

export default function GameStartFlow({ table, api, isAdmin, myId, progress, onSkip }: Props) {
  const cur = progress.current
  const exps = expansionsOf(table.bggName)
  const mods = modulesOf(table.bggName)
  // 擴充預設全部勾選（使用者決定 2026-12-11）、模組預設全不勾（規則 210）；已經存過就用存的
  const [picked, setPicked] = useState<string[]>(() => table.expansions ?? expansionsOf(table.bggName).map((e) => e.key))
  const [busy, setBusy] = useState(false)
  const roleSet = rolesOf(table.bggName)
  if (!cur) return null

  const label: Record<StartStepKind, string> = {
    expansion: mods.length > 0 ? (exps.length > 0 ? '擴充與模組' : '模組') : '擴充',
    seat: '順位',
    role: roleSet?.title ?? '起始能力',
  }
  const bound = table.players.filter((p) => p.userId && !p.left)
  const picks = table.seatInfo?.picks ?? {}
  const seatPicked = bound.filter((p) => picks[p.id] != null).length
  const seatDone = table.seatInfo?.done === true
  const mine = myId !== null && bound.some((p) => p.userId === myId)
  const canPickSeat = !!table.seatInfo?.open && !seatDone && mine

  // 最後一步按「完成」：必要時換掉資源列（Houses）、把起始值寫給每位玩家、再結束流程
  async function finish(exp: string[]) {
    // 擴充專用的資源列與計分項目一起換（沒登記的款式回 null＝不動）
    const rows = startRows(table.bggName, exp)
    const sRows = startScoreRows(table.bggName, exp)
    if ((rows || sRows) && !(await api.saveSetup(table, { ...(rows ? { resRows: rows } : {}), ...(sRows ? { scoreRows: sRows } : {}) }))) return
    for (const p of table.players) {
      if (p.left) continue
      const seat = seatDone ? (picks[p.id] ?? null) : null
      const vals = startResourceValues(table.bggName, exp, seat)
      for (const [rowId, v] of Object.entries(vals)) api.setValue(p.id, 'res', rowId, v)
    }
    await api.setStartDone(table.id, true)
  }

  async function next() {
    if (busy) return
    setBusy(true)
    if (cur?.kind === 'expansion') {
      const list = normalizeExpansions(table.bggName, picked)
      if (await api.setExpansions(table.id, list)) {
        if (progress.isLast) await finish(list)
      }
    } else {
      await finish(table.expansions ?? [])
    }
    setBusy(false)
  }

  // 略過擴充＝當作沒勾：直接存 []（不能靠畫面上的 picked，React 狀態還沒更新）
  async function skipExpansion() {
    if (busy) return
    setBusy(true)
    if (await api.setExpansions(table.id, [])) {
      if (progress.isLast) await finish([])
    }
    setBusy(false)
  }

  const openSeat = () => window.dispatchEvent(new CustomEvent(SEAT_EVENT, { detail: { tableId: table.id } }))

  return (
    <section className="gsf-card" aria-label="開桌設定">
      <div className="gsf-head">
        <b>開桌設定</b>
        <span className="gsf-step">
          第 {progress.index + 1}／{progress.steps.length} 步・{label[cur.kind]}
        </span>
      </div>

      {cur.kind === 'expansion' && (
        <>
          {isAdmin ? (
            <>
              <p className="gsf-hint">
                {exps.length > 0 && '擴充已先全部勾選，這桌沒用到的請取消。'}
                {mods.length > 0 && '模組預設不勾，這桌有玩的再勾。'}
                {' '}按「下一步」繼續；都沒用到按「全部不用」。
              </p>
              {exps.length > 0 && (<>
                {mods.length > 0 && <p className="gsf-sub">擴充</p>}
                <ul className="gsf-list">
                  {exps.map((e) => (
                    <li key={e.key}>
                      <label>
                        <input
                          type="checkbox"
                          checked={picked.includes(e.key)}
                          onChange={(ev) => setPicked((c) => (ev.target.checked ? [...c, e.key] : c.filter((k) => k !== e.key)))}
                        />
                        <span>{e.name}</span>
                        {e.hint && <small>{e.hint}</small>}
                      </label>
                    </li>
                  ))}
                </ul>
              </>)}
              {mods.length > 0 && (<>
                {exps.length > 0 && <p className="gsf-sub">模組</p>}
                <ul className="gsf-list">
                  {mods.map((m) => {
                    const k = moduleKey(m.key)
                    return (
                      <li key={k}>
                        <label>
                          <input
                            type="checkbox"
                            checked={picked.includes(k)}
                            onChange={(ev) => setPicked((c) => (ev.target.checked ? [...c, k] : c.filter((x) => x !== k)))}
                          />
                          <span>{m.name}</span>
                          {m.hint && <small>{m.hint}</small>}
                        </label>
                      </li>
                    )
                  })}
                </ul>
              </>)}
            </>
          ) : (
            <p className="gsf-hint">等管理者勾選這桌用到的擴充與模組。</p>
          )}
        </>
      )}

      {cur.kind === 'seat' && (
        <>
          <p className="gsf-hint">
            {seatDone
              ? '順位已確定。'
              : isAdmin
                ? '先確定每位玩家的順位，起始資源會依順位不同。'
                : '等管理者開始選順位，輪到你時會自己跳出來。'}
          </p>
          <p className="gsf-hint">
            已選好 {seatPicked}／{bound.length} 位
          </p>
          {!isAdmin && canPickSeat && (
            <button type="button" className="gtb-btn" onClick={openSeat}>
              選我的順位
            </button>
          )}
          {isAdmin && (
            <button type="button" className="gtb-btn" onClick={openSeat}>
              {seatDone ? '重新設定順位' : '設定順位'}
            </button>
          )}
        </>
      )}

      {cur.kind === 'role' && (
        <>
          <p className="gsf-hint">
            {roleSet ? `每位玩家選自己的${roleSet.title}（會自動跳出視窗）。沒選的人完成後也能在「玩家」分頁再選。` : '每位玩家選起始能力。'}
          </p>
          <ul className="gsf-list">
            {table.players
              .filter((p) => !p.left)
              .map((p) => (
                <li key={p.id}>
                  <span>{playerLabel(table.bggName, p)}</span>
                  <small>{p.roleKey ? '已選' : '還沒選'}</small>
                </li>
              ))}
          </ul>
        </>
      )}

      {isAdmin && (
        <div className="gsf-btns">
          {cur.kind === 'expansion' && (
            <button type="button" className="gtb-btn" disabled={busy} onClick={() => void skipExpansion()}>
              全部不用
            </button>
          )}
          {cur.kind === 'seat' && !progress.isLast && (
            <button type="button" className="gtb-btn" disabled={busy} onClick={() => onSkip('seat')}>
              略過
            </button>
          )}
          <button type="button" className="gtb-btn main" disabled={busy} onClick={() => void next()}>
            {progress.isLast ? '完成，開始看資源' : '下一步'}
          </button>
        </div>
      )}
      {isAdmin && cur.kind === 'seat' && progress.isLast && !seatDone && (
        <p className="gsf-hint">還沒確定順位就按完成，起始資源會用資料檔的預設值（第 1 位）。</p>
      )}
    </section>
  )
}
