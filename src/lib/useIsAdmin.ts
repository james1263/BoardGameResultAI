import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import { useSession } from './useSession'
import { clearRoleHint, readRoleHint, writeRoleHint } from './roleHint'

// 回傳是否為管理者，以及管理者身分是否已檢查完成
// 重新整理後 session 與資料庫還沒回來時，先照「上次查到的結果」（roleHint）回答，避免導覽列閃一下；
// 查回來後一定校正。checked 仍然是「這次真的查過了」才為 true。
export function useAdminCheck(): { isAdmin: boolean; checked: boolean } {
  const session = useSession()
  const userId = session?.user?.id ?? null
  const [hint] = useState(readRoleHint)
  const [loggedOut, setLoggedOut] = useState(false)
  const [state, setState] = useState<{
    userId: string | null
    isAdmin: boolean
    verified: boolean
  }>({ userId: hint?.userId ?? null, isAdmin: hint?.isAdmin ?? false, verified: false })

  // session 還沒讀完時 userId 也是 null：問本機有沒有登入資料，沒有才確定是登出
  useEffect(() => {
    if (userId) {
      setLoggedOut(false)
      return
    }
    let cancelled = false
    supabase.auth.getSession().then(({ data }) => {
      if (cancelled || data.session) return
      clearRoleHint()
      setLoggedOut(true)
    })
    return () => {
      cancelled = true
    }
  }, [userId])

  useEffect(() => {
    if (!userId) return

    let cancelled = false

    supabase
      .from('admin_users')
      .select('user_id')
      .eq('user_id', userId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled) return
        const value = !error && data !== null
        writeRoleHint(userId, { isAdmin: value })
        setState({ userId, isAdmin: value, verified: true })
      })

    return () => {
      cancelled = true
    }
  }, [userId])

  // session 還沒回來（userId 是 null）而且還沒確定登出：暫時用上次的提示
  const waiting = userId === null && !loggedOut && state.userId !== null
  const who = userId ?? (waiting ? state.userId : null)
  const checked = userId === null ? !waiting : state.userId === userId && state.verified
  const isAdmin = who !== null && state.userId === who && state.isAdmin

  return { isAdmin, checked }
}

export function useIsAdmin(): boolean {
  return useAdminCheck().isAdmin
}
