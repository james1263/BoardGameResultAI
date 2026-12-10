import { useState } from 'react'
import { createPortal } from 'react-dom'
import '../styles/end-table.css'

// 結束這桌視窗（規則 139 第 3 批）：兩題——「是否儲存設定」（預設否，選是才出現工具勾選，預設全勾）、
// 「是否儲存分數」（預設是；沒有計分表就不問）。右下「確定」、左下「上一步」。
export type EndTool = { tool: 'resource' | 'score' | 'dice'; icon: string; label: string }

export default function EndTableDialog({
  hasScore,
  tools,
  onBack,
  onOk,
}: {
  hasScore: boolean
  tools: EndTool[]
  onBack: () => void
  // 回傳空字串＝成功（由呼叫端關視窗）；回傳文字＝錯誤訊息，視窗留著
  onOk: (r: { tools: EndTool['tool'][]; saveScore: boolean }) => Promise<string>
}) {
  const [saveSettings, setSaveSettings] = useState(false)
  const [pick, setPick] = useState<EndTool['tool'][]>(tools.map((t) => t.tool))
  const [saveScore, setSaveScore] = useState(true)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')

  const yesNo = (value: boolean, set: (v: boolean) => void) => (
    <span className="etd-yn" role="group">
      <button type="button" className={value ? 'on' : ''} onClick={() => set(true)}>
        是
      </button>
      <button type="button" className={value ? '' : 'on'} onClick={() => set(false)}>
        否
      </button>
    </span>
  )

  return createPortal(
    <div className="etd-backdrop">
      <div className="etd-box" role="dialog" aria-label="結束這桌">
        <b className="etd-title">結束這桌</b>
        <p className="etd-note">結束後這桌只能看不能改；按「取消結束」可以回到目前的紀錄。</p>

        {tools.length > 0 && (
          <div className="etd-q">
            <div className="etd-row">
              <span>是否儲存設定</span>
              {yesNo(saveSettings, setSaveSettings)}
            </div>
            {saveSettings && (
              <div className="etd-checks">
                {tools.map((t) => (
                  <label key={t.tool}>
                    <input
                      type="checkbox"
                      checked={pick.includes(t.tool)}
                      onChange={() => setPick(pick.includes(t.tool) ? pick.filter((x) => x !== t.tool) : [...pick, t.tool])}
                    />
                    {t.icon} {t.label}
                  </label>
                ))}
                <small>儲存會取代你自己原本存的那份，並分享給其他 VIP。</small>
              </div>
            )}
          </div>
        )}

        {hasScore && (
          <div className="etd-q">
            <div className="etd-row">
              <span>是否儲存分數</span>
              {yesNo(saveScore, setSaveScore)}
            </div>
            <small>測試局不想留紀錄就選「否」。</small>
          </div>
        )}

        {msg && <p className="etd-err">{msg}</p>}

        <div className="etd-foot">
          <button type="button" className="etd-back" disabled={busy} onClick={onBack}>
            上一步
          </button>
          <button
            type="button"
            className="etd-ok"
            disabled={busy}
            onClick={() => {
              setBusy(true)
              setMsg('')
              void onOk({ tools: saveSettings ? pick : [], saveScore: hasScore ? saveScore : false }).then((err) => {
                setBusy(false)
                if (err) setMsg(err.includes('admin edited') ? '這桌已被管理員改過分數，請到排行榜處理。' : err)
              })
            }}
          >
            確定
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
