import { useState } from 'react'
import { actionsOf, type ActionItem } from '../data/component/gameActions'
import { requirementMet } from '../data/component/officialTools'
import { rolesOf } from '../data/component/tableRoles'
import type { GameTableData } from '../lib/gameTable'
import '../styles/game-actions.css'

// 「行動」畫面（規則 213 ④）：給初學者的「我能做什麼」。三區：基本行動、額外行動（持有卡給的）、角色專屬。
// 預設看自己；上方玩家膠囊可切看別人。只屬擴充或模組的行動，沒勾就不顯示（規則 210）。
function Row({ item }: { item: ActionItem }) {
  return (
    <details className="gact-row">
      <summary>
        <span className="gact-name">
          {item.name}
          {item.tag && <small className="gact-tag">{item.tag}</small>}
        </span>
        <span className="gact-brief">{item.brief}</span>
      </summary>
      <div className="gact-detail">
        {item.lines.map((l, i) => (
          <p key={i}>{l}</p>
        ))}
        <small className="gact-src">{item.src}</small>
      </div>
    </details>
  )
}

export default function ActionsView({ table, myId }: { table: GameTableData; myId: string | null }) {
  const spec = actionsOf(table.bggName)
  const players = table.players.filter((p) => !p.left)
  const mine = myId === null ? null : players.find((p) => p.userId === myId) ?? null
  const [pid, setPid] = useState<string | null>(null)
  if (!spec) return null
  const cur = players.find((p) => p.id === pid) ?? mine ?? players[0] ?? null
  const basic = spec.basic.filter((a) => requirementMet(a.needs, table.expansions ?? null))
  const extra = spec.extraFrom && cur ? spec.extraFrom(table.holdings?.[cur.id]) : []
  const roleSet = rolesOf(table.bggName)
  const role = roleSet && cur?.roleKey ? roleSet.roles.find((r) => r.key === cur.roleKey) : undefined

  return (
    <div className="gact">
      {players.length > 1 && (
        <div className="ui-pilltabs gact-who" role="tablist">
          {players.map((p) => (
            <button
              key={p.id}
              type="button"
              role="tab"
              aria-selected={cur?.id === p.id}
              className={`ui-pilltab${cur?.id === p.id ? ' active' : ''}`}
              onClick={() => setPid(p.id)}
            >
              {p.userId === myId ? `${p.name}（我）` : p.name}
            </button>
          ))}
        </div>
      )}
      <h4 className="gact-h">基本行動</h4>
      {basic.map((a) => (
        <Row key={a.id} item={a} />
      ))}
      {extra.length > 0 && (
        <>
          <h4 className="gact-h">額外行動（持有的卡）</h4>
          {extra.map((a) => (
            <Row key={a.id} item={a} />
          ))}
        </>
      )}
      {roleSet && (
        <>
          <h4 className="gact-h">角色專屬（{roleSet.title}）</h4>
          {role ? (
            <Row item={{ id: role.key, name: role.name, brief: role.hint, lines: [role.hint], src: '家族總表' }} />
          ) : (
            <p className="gact-empty">還沒選{roleSet.title}</p>
          )}
        </>
      )}
      {spec.draft && <p className="gact-draft">中文為自譯摘要【待核對】，以規則書為準。</p>}
    </div>
  )
}
