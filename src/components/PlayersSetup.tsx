import { HelpNote } from './HelpNote'
import { WS_MAX_NAME, WS_MAX_PLAYERS, WS_MIN_PLAYERS, resizeNames } from '../lib/toolWorkspace'

// 共用玩家設定：資源計數器、計分表、爬梯子共用同一份名單，第一次設定、之後的工具直接沿用。
// 只能手動調人數與輸入名字；「一鍵帶入聚會成員」只在聚會房間的遊戲桌裡才有（2026-11-29 使用者決定）。

export default function PlayersSetup({
  names,
  onChange,
  showNote = true,
}: {
  names: string[]
  onChange: (names: string[]) => void
  // 設定頁上方已經有同樣的說明時傳 false，避免說明重複兩次
  showNote?: boolean
}) {
  return (
    <div className="tw-players">
      <div className="gt-settings">
        <span className="gt-field">
          <span>人數</span>
          <select
            className="gt-input"
            value={names.length}
            onChange={(event) => onChange(resizeNames(names, Number(event.target.value)))}
          >
            {Array.from({ length: WS_MAX_PLAYERS - WS_MIN_PLAYERS + 1 }, (_, i) => i + WS_MIN_PLAYERS).map(
              (n) => (
                <option key={n} value={n}>
                  {n} 人
                </option>
              ),
            )}
          </select>
        </span>
        {showNote && <HelpNote text="名字只用在這次，關掉就不保留，也不會存進歷史工具。" />}
      </div>

      <div className="gt-names">
        {names.map((name, i) => (
          <span key={i} className="gt-name-row">
            <input
              type="text"
              className="gt-input gt-name-input"
              maxLength={WS_MAX_NAME}
              placeholder={`玩家 ${i + 1}`}
              value={name}
              onChange={(event) => {
                const value = event.target.value
                onChange(names.map((v, k) => (k === i ? value : v)))
              }}
            />
          </span>
        ))}
      </div>
    </div>
  )
}
