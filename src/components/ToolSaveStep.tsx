// 小工具設定頁共用的「是否儲存／是否分享」頁（擲骰、倒數計時器、資源計數器、計分表共用）。
// 按「下一步」後才出現（沒有更動任何設定就不出現）；每一題各兩個選項（是／否），預設都是「否」；
// 分享要先選儲存。上一步（左下）與下一步（右下）由各設定頁自己的底部列放。

import { createContext, useContext } from 'react'
import GameSheetPicker, { type PickGame } from './GameSheetPicker'
import { HelpNote } from './HelpNote'

// 工作區把「可選的遊戲清單」放在這裡，存檔畫面的「指定遊戲」欄位直接讀（不必一層一層傳 props）；
// 沒有提供（例如在聚會房間裡）就是空清單，不顯示這個欄位
export const ToolGamesContext = createContext<PickGame[]>([])

export type SaveChoice = {
  save: boolean
  share: boolean
  title: string
  // 舊資料的自訂遊戲名稱：只保留、不再提供輸入（規則 150：改成「指定遊戲」選遊戲庫）
  customName: string
  // 存檔畫面選的指定遊戲（選填）：有選＝存成這款的專屬工具；沒選＝一般工具
  bggName: string | null
  gameLabel: string
}

export function newSaveChoice(init?: Partial<SaveChoice>): SaveChoice {
  return { save: false, share: false, title: '', customName: '', bggName: null, gameLabel: '', ...init }
}

function YesNo({
  label,
  value,
  disabled = false,
  onChange,
}: {
  label: string
  value: boolean
  disabled?: boolean
  onChange: (v: boolean) => void
}) {
  return (
    <div className={`tw-yn${disabled ? ' off' : ''}`} role="radiogroup" aria-label={label}>
      <span className="tw-yn-label">{label}</span>
      <span className="tw-yn-btns">
        <button type="button" role="radio" aria-checked={value} disabled={disabled} className={value ? 'on' : ''} onClick={() => onChange(true)}>
          是
        </button>
        <button type="button" role="radio" aria-checked={!value} disabled={disabled} className={!value ? 'on' : ''} onClick={() => onChange(false)}>
          否
        </button>
      </span>
    </div>
  )
}

export default function SaveStep({
  what,
  gameBgg,
  gameName,
  value,
  onChange,
  namePlaceholder,
  msg,
}: {
  // 「骰組」「計時器」「表單」
  what: string
  gameBgg?: string | null
  gameName?: string
  value: SaveChoice
  onChange: (next: SaveChoice) => void
  namePlaceholder: string
  msg?: string
}) {
  const games = useContext(ToolGamesContext)
  const pickedLabel = value.bggName ? (games.find((g) => g.key === value.bggName)?.label ?? value.gameLabel) || value.bggName : ''
  return (
    <div className="tw-save">
      <p className="ss-section">要儲存這個{what}嗎？</p>
      <YesNo
        label="是否儲存"
        value={value.save}
        onChange={(v) => onChange({ ...value, save: v, share: v ? value.share : false })}
      />
      {value.save && (
        <>
          <input
            className="gt-input"
            value={value.title}
            maxLength={40}
            placeholder={namePlaceholder}
            aria-label="名稱"
            onChange={(event) => onChange({ ...value, title: event.target.value })}
          />
          {!gameBgg && games.length > 0 && (
            <>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span className="ss-section" style={{ margin: 0 }}>
                  指定遊戲（選填）
                </span>
                <HelpNote text="有指定遊戲：存成這款遊戲的專屬工具，之後在歷史工具搜尋這款遊戲就看得到；每款遊戲每人只能存 1 份，已經有的話會讓你比較。沒指定：存成一般工具，每種工具最多 5 份。" />
              </div>
              {value.bggName ? (
                <button
                  type="button"
                  className="gt-secondary"
                  aria-label="清除指定遊戲"
                  onClick={() => onChange({ ...value, bggName: null, gameLabel: '' })}
                >
                  {pickedLabel} ×
                </button>
              ) : (
                <GameSheetPicker
                  games={games}
                  placeholder="搜尋遊戲（不指定＝一般工具）"
                  title="指定遊戲"
                  onPick={(key) => onChange({ ...value, bggName: key, gameLabel: games.find((g) => g.key === key)?.label ?? key })}
                />
              )}
            </>
          )}
          <p className="gt-hint">
            {gameBgg
              ? `會成為「${gameName || gameBgg}」的歷史設定，下次可以從右上角的時鐘快速帶入。`
              : value.bggName
                ? `會成為「${pickedLabel}」的專屬工具，之後可以從右上角的時鐘快速帶入。`
                : '沒有指定遊戲＝一般工具，下次可以從右上角的時鐘快速帶入。'}
          </p>
        </>
      )}
      <YesNo
        label="是否分享給其他 VIP"
        value={value.share}
        disabled={!value.save}
        onChange={(v) => onChange({ ...value, share: v })}
      />
      <p className="gt-hint">{value.save ? '分享後其他 VIP 也能套用，不會顯示你的名字。' : '要先選「是否儲存：是」才能分享。'}</p>
      {msg && <p className="gt-msg">{msg}</p>}
    </div>
  )
}
