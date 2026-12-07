import { summarize } from '../lib/gameTable'
import { useToolRoomRolls } from '../lib/useToolRoomRolls'

// 小工具房間裡大家擲的骰子（最近 8 筆）：房主與掃碼的人共用
export default function ToolRoomRolls({ roomId }: { roomId: string }) {
  const rolls = useToolRoomRolls(roomId)
  if (rolls.length === 0) {
    return <p className="tr-rolls-empty">還沒有人擲骰；房間裡每個人擲的結果都會出現在這裡。</p>
  }
  return (
    <ul className="tr-rolls">
      {rolls.slice(0, 8).map((r) => (
        <li key={r.id}>
          <b>{r.who || '玩家'}</b>
          {r.parts.map((p, i) => (
            <span key={i}>
              {p.i} {p.n}：{summarize(p.r)}
            </span>
          ))}
        </li>
      ))}
    </ul>
  )
}
