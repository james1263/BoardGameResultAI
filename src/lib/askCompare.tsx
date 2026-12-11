import { createRoot } from 'react-dom/client'
import type { SheetTemplate } from './scoreSheet'
import { askConfirm } from './askConfirm'
import '../styles/ask-compare.css'

// 左右比較視窗（規則 150 ③）：一款遊戲每人只有 1 份專屬工具，存檔前如果已經有，
// 左＝以前的設定、右＝現在的設定，點哪邊留哪邊。
// 點「保留以前的」（或點外面）＝回傳 false，什麼都不存；
// 點「改用現在的」→ 再跳一次確認 → 回傳 true，呼叫端才存檔取代。
// 用法：if (!(await askCompare(old, next, '遊戲名稱'))) return
// 層級 3200：要蓋在「結束這桌」視窗（3100）上面。

function timerText(c: SheetTemplate['timerConfig']): string {
  if (!c) return '設定讀不到'
  const min = (sec: number) => `${Math.round((sec / 60) * 10) / 10} 分`
  if (c.mode === 'single') return `單次 ${c.singleSec >= 60 ? min(c.singleSec) : `${c.singleSec} 秒`}`
  if (c.mode === 'turn') return `每回合 ${c.turnSec} 秒`
  if (c.mode === 'pool') return `每人 ${min(c.poolSec)}`
  return `每人 ${min(c.poolSec)}＋讀秒 ${c.byoSec} 秒×${c.periods}`
}

function lines(t: SheetTemplate): string[] {
  if (t.tool === 'dice') {
    const rs = t.diceRows ?? []
    const names = rs.map((r) => `${r.name.trim() || '骰子'}×${r.count}`).join('、')
    return [`${rs.length} 組骰子`, names]
  }
  if (t.tool === 'timer') return [timerText(t.timerConfig)]
  const shown = t.rows
    .slice(0, 8)
    .map((r) => `${r.icon}${r.name}`.trim())
    .join('、')
  return [`${t.rows.length} 列`, t.rows.length > 8 ? `${shown}…` : shown]
}

function Col({ label, t, primary, onPick }: { label: string; t: SheetTemplate; primary: boolean; onPick: () => void }) {
  return (
    <div className="acp-col">
      <span className="acp-label">{label}</span>
      <b className="acp-name">{t.title}</b>
      {lines(t).map((line, i) => (
        <span key={i} className="acp-line">
          {line}
        </span>
      ))}
      <button type="button" className={primary ? 'acp-btn acp-primary' : 'acp-btn'} onClick={onPick}>
        {primary ? '改用現在的' : '保留以前的'}
      </button>
    </div>
  )
}

function Dialog({
  gameName,
  old,
  next,
  onDone,
}: {
  gameName: string
  old: SheetTemplate
  next: SheetTemplate
  onDone: (useNew: boolean) => void
}) {
  return (
    <div className="acp-backdrop" role="dialog" aria-modal="true" onClick={() => onDone(false)}>
      <div className="acp-box" onClick={(event) => event.stopPropagation()}>
        <b className="acp-title">「{gameName}」已經有專屬工具</b>
        <p className="acp-note">每款遊戲每人只能有 1 份專屬工具，請選要留哪一份。</p>
        <div className="acp-cols">
          <Col label="以前的設定" t={old} primary={false} onPick={() => onDone(false)} />
          <Col label="現在的設定" t={next} primary onPick={() => onDone(true)} />
        </div>
      </div>
    </div>
  )
}

export async function askCompare(old: SheetTemplate, next: SheetTemplate, gameName: string): Promise<boolean> {
  const useNew = await new Promise<boolean>((resolve) => {
    const host = document.createElement('div')
    document.body.appendChild(host)
    const root = createRoot(host)
    const finish = (v: boolean) => {
      resolve(v)
      window.setTimeout(() => {
        root.unmount()
        host.remove()
      }, 0)
    }
    root.render(<Dialog gameName={gameName} old={old} next={next} onDone={finish} />)
  })
  if (!useNew) return false
  return askConfirm(`確定用「${next.title}」取代你以前的專屬工具「${old.title}」？取代後以前的無法復原。`, {
    confirmText: '取代',
    cancelText: '取消',
    danger: true,
  })
}
