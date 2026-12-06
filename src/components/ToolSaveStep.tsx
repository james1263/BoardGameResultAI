// 小工具設定頁共用的「是否儲存／是否分享」頁（擲骰、倒數計時器、資源計數器、計分表共用）。
// 按「下一步」後才出現（沒有更動任何設定就不出現）；每一題各兩個選項（是／否），預設都是「否」；
// 分享要先選儲存。上一步（左下）與下一步（右下）由各設定頁自己的底部列放。

export type SaveChoice = {
  save: boolean
  share: boolean
  title: string
  customName: string
}

export function newSaveChoice(init?: Partial<SaveChoice>): SaveChoice {
  return { save: false, share: false, title: '', customName: '', ...init }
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
          {!gameBgg && (
            <input
              className="gt-input"
              value={value.customName}
              maxLength={40}
              placeholder="遊戲名稱（選填）"
              aria-label="遊戲名稱"
              onChange={(event) => onChange({ ...value, customName: event.target.value })}
            />
          )}
          <p className="gt-hint">
            {gameBgg
              ? `會成為「${gameName || gameBgg}」的歷史設定，下次可以從右上角的時鐘快速帶入。`
              : '下次可以從右上角的時鐘快速帶入（自訂名稱最多 5 份）。'}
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
