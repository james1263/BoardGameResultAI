import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { supabase } from '../lib/supabase'
import { PROFILE_SAVED_EVENT } from '../lib/googleLogin'
import { useSession } from '../lib/useSession'
import { VIP_CHANGED_EVENT } from '../lib/useVip'
import { useBackClose } from '../lib/useBackClose'
import { useIsAdmin } from '../lib/useIsAdmin'
import VipUpgradeDialog from './VipUpgradeDialog'
import RewardDialog from './RewardDialog'
import { isRewardOff, markRewardSeen, wasRewardSeen, type RewardKind } from '../lib/rewardNotice'

type JoinRow = {
  result_status: string
  result_date: string | null
  result_gathering_id: string | null
}

const MESSAGES: Record<string, string> = {
  joined: '報到成功！你已經列入今天的出席名單，也成為 VIP 朋友了。',
  already: '你已經報到過了。',
  closed: '這場聚會目前沒有開放報到，請找管理者。',
  not_started: '這場聚會還沒開始，聚會當天才能報到。',
  ended:
    '這個連結已過期，只在聚會當天有效。如果你已經報到過，請直接按底部的「聚會」。',
  full: '這場聚會已經額滿，請找管理者幫你加入。',
  no_profile: '請先設定暱稱（右上角的暱稱選單），填完會自動報到。',
  no_contact:
    '請先填寫 LINE／FB 名字（右上角暱稱選單 → 修改暱稱與聯絡方式），填完會自動報到。',
  invalid: '這個報到連結無效，可能已被管理者更換，請向管理者索取新的連結。',
  not_logged_in: '請先用 Google 登入。',
}

const RETRYABLE = new Set(['no_profile', 'no_contact', 'not_logged_in'])
const SUCCESS = new Set(['joined', 'already'])

export default function CheckInDialog({
  token,
  onDone,
  onClose,
}: {
  token: string
  // 報到完成後帶回這一場聚會的 id，由 App 直接打開聚會視窗
  onDone: (gatheringId: string | null) => void
  onClose: () => void
}) {
  // 手機返回鍵／右滑：關閉報到視窗（疊在上面的遊戲評分視窗會先關）
  useBackClose(onClose)

  const session = useSession()
  const userId = session?.user?.id ?? null

  const [busy, setBusy] = useState(true)
  const [status, setStatus] = useState<string | null>(null)
  const [date, setDate] = useState<string | null>(null)
  // 這次報到的是哪一場聚會（同一天可能有好幾場，一律以聚會 id 為準）
  const [gatheringId, setGatheringId] = useState<string | null>(null)
  const [error, setError] = useState('')
  // 報到前不是 VIP、報到後變成 VIP：跳出「已升級 VIP」視窗（本來就是 VIP 的人不跳）
  const isAdmin = useIsAdmin()
  const isAdminRef = useRef(isAdmin)
  isAdminRef.current = isAdmin
  const wasVipRef = useRef<boolean | null>(null)
  const [showUpgrade, setShowUpgrade] = useState(false)
  // 報到當下系統自動用了免費券：跳「已使用免費券」視窗
  const [reward, setReward] = useState<RewardKind | null>(null)
  const [rewardChecked, setRewardChecked] = useState(false)
  const statusRef = useRef<string | null>(null)
  const startedRef = useRef(false)
  const onDoneRef = useRef(onDone)
  onDoneRef.current = onDone

  const handleJoin = useCallback(async () => {
    setBusy(true)
    setError('')
    // 第一次報到前先記下「原本是不是 VIP」；查不到就當作已是 VIP（寧可不跳通知）
    if (wasVipRef.current === null) {
      const pre = await supabase.rpc('is_vip')
      wasVipRef.current = pre.error ? true : pre.data === true
    }
    const { data, error: rpcError } = await supabase.rpc('join_gathering', {
      p_token: token,
    })
    setBusy(false)

    if (rpcError) {
      setError('報到失敗：' + rpcError.message)
      return
    }
    const row = (data as JoinRow[] | null)?.[0]
    if (!row) {
      setError('報到失敗：沒有收到結果，請再試一次。')
      return
    }
    statusRef.current = row.result_status
    setStatus(row.result_status)
    setDate(row.result_date)
    setGatheringId(row.result_gathering_id ?? null)
    if (row.result_status === 'joined' && wasVipRef.current === false && !isAdminRef.current) {
      setShowUpgrade(true)
    }
    if (row.result_status === 'joined' || row.result_status === 'already') {
      // 報到後資料庫已自動升成 VIP，通知畫面重新檢查
      window.dispatchEvent(new Event(VIP_CHANGED_EVENT))
    }
  }, [token])

  // 視窗一打開就自動報到
  useEffect(() => {
    if (startedRef.current) return
    startedRef.current = true
    void handleJoin()
  }, [handleJoin])

  // 玩家剛填完暱稱與聯絡方式：自動接著報到
  useEffect(() => {
    function handleSaved() {
      if (statusRef.current === 'joined' || statusRef.current === 'already') return
      void handleJoin()
    }
    window.addEventListener(PROFILE_SAVED_EVENT, handleSaved)
    return () => window.removeEventListener(PROFILE_SAVED_EVENT, handleSaved)
  }, [handleJoin])

  const succeeded = status !== null && SUCCESS.has(status)
  const canRetry = status === null || RETRYABLE.has(status)

    // 連結已過期或無效：舊報到碼不會再有用，直接從瀏覽器清掉，以後開網站就不會再跳出這個視窗
  useEffect(() => {
    if (status !== 'ended' && status !== 'invalid') return
    try {
      localStorage.removeItem('boardgame-checkin-token')
    } catch {
      // 清除失敗也不影響使用
    }
  }, [status])

  useEffect(() => {
    if (!succeeded) return
    if (!date || !userId) {
      setRewardChecked(true)
      return
    }
    const uid = userId
    const day = date
    let cancelled = false
    void (async () => {
      const key = `used|${day}`
      if (isRewardOff(uid) || wasRewardSeen(uid, key)) {
        if (!cancelled) setRewardChecked(true)
        return
      }
      const res = await supabase
        .from('loyalty_redemptions')
        .select('id')
        .eq('user_id', uid)
        .eq('used_on', day)
        .limit(1)
      if (cancelled) return
      if (!res.error && (res.data ?? []).length > 0) {
        markRewardSeen(uid, key)
        setReward('used')
      }
      setRewardChecked(true)
    })()
    return () => {
      cancelled = true
    }
  }, [succeeded, date, userId])

  // 報到成功後：「已升級 VIP」「已使用免費券」兩個通知看完（或沒有）就直接打開聚會視窗，評分改由聚會視窗下方的鈕進行
  useEffect(() => {
    if (!succeeded || showUpgrade || !rewardChecked || reward) return
    const timer = window.setTimeout(() => onDoneRef.current(gatheringId), 1200)
    return () => window.clearTimeout(timer)
  }, [succeeded, gatheringId, showUpgrade, rewardChecked, reward])

  return createPortal(
    <div className="modal-backdrop checkin-backdrop">
      <div
        className="admin-modal player-dialog"
        role="dialog"
        aria-label="桌遊聚會報到"
      >
        <h2>桌遊聚會報到</h2>

        {status === null ? (
          <p className="pd-text">
            {busy ? '正在幫你報到…' : '按下「我來了」，管理者就會在今天的出席名單看到你。'}
          </p>
        ) : (
          <p className={`pd-text ${succeeded ? 'pd-ok' : 'pd-warn'}`}>
            {MESSAGES[status] ?? '發生未知的狀況，請找管理者。'}
          </p>
        )}

        {error && <p className="pd-error">{error}</p>}

        {succeeded && <p className="pd-text">正在帶你到聚會視窗…</p>}

        {!succeeded &&
          (canRetry ? (
            <>
              <button
                className="pd-save"
                type="button"
                disabled={busy}
                onClick={handleJoin}
              >
                {busy ? '報到中…' : '我來了'}
              </button>
              <div className="pd-secondary">
                <button type="button" onClick={onClose}>
                  取消
                </button>
              </div>
            </>
          ) : (
            <button className="pd-save" type="button" onClick={onClose}>
              關閉
            </button>
          ))}
      </div>
      {showUpgrade && (
        <VipUpgradeDialog
          mode="granted"
          actionLabel="我知道了"
          onClose={() => setShowUpgrade(false)}
        />
      )}
      {reward && userId && (
        <RewardDialog kind={reward} userId={userId} onClose={() => setReward(null)} />
      )}
    </div>,
    document.body,
  )
}
