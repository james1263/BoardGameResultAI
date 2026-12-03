import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from './supabase'

// 遊戲房間邀請（一般出席者端）：管理者點封面選了成員後，被選到的人會在這裡看到「已被加入某遊戲」。
// 資料來自 get_my_game_invites()；按「加入」呼叫 accept_game_invite。
// 「稍後」只記在這次開著的網頁，之後重開網頁會再提示；沒按加入前，導覽列「聚會」的數字會一直算它。
export type GameInvite = {
  gatheringId: string
  bggName: string
  gatheredOn: string
  title: string
  acceptedAt: string | null
}

type InviteRow = {
  out_gathering_id: string
  out_bgg_name: string
  out_gathered_on: string
  out_title: string | null
  out_accepted_at: string | null
}

// 別處（例如聚會視窗封面預覽）按了加入，用這個事件通知這裡重讀
export const INVITES_CHANGED = 'boardgame-invites-changed'

function keyOf(invite: GameInvite): string {
  return `${invite.gatheringId}|${invite.bggName}`
}

export function useGameInvites(userId: string | null, enabled: boolean) {
  const [invites, setInvites] = useState<GameInvite[]>([])
  const [later, setLater] = useState<Set<string>>(() => new Set())

  const load = useCallback(() => {
    void supabase.rpc('get_my_game_invites').then((res) => {
      if (res.error) return
      setInvites(
        ((res.data ?? []) as InviteRow[]).map((row) => ({
          gatheringId: row.out_gathering_id,
          bggName: row.out_bgg_name,
          gatheredOn: row.out_gathered_on,
          title: row.out_title ?? '',
          acceptedAt: row.out_accepted_at,
        })),
      )
    })
  }, [])

  useEffect(() => {
    if (!enabled || !userId) return
    load()
    // 切回網站分頁時再讀一次，才看得到管理者剛邀請的
    function handleVisible() {
      if (document.visibilityState === 'visible') load()
    }
    document.addEventListener('visibilitychange', handleVisible)
    window.addEventListener(INVITES_CHANGED, load)
    return () => {
      document.removeEventListener('visibilitychange', handleVisible)
      window.removeEventListener(INVITES_CHANGED, load)
    }
  }, [enabled, userId, load])

  const pending = useMemo(() => invites.filter((invite) => invite.acceptedAt === null), [invites])
  const prompt = useMemo(() => pending.find((invite) => !later.has(keyOf(invite))) ?? null, [pending, later])

  const accept = useCallback(async (invite: GameInvite): Promise<boolean> => {
    const { error } = await supabase.rpc('accept_game_invite', {
      p_gathering: invite.gatheringId,
      p_bgg: invite.bggName,
    })
    if (error) return false
    setInvites((cur) =>
      cur.map((item) =>
        keyOf(item) === keyOf(invite) ? { ...item, acceptedAt: new Date().toISOString() } : item,
      ),
    )
    return true
  }, [])

  const postpone = useCallback((invite: GameInvite) => {
    setLater((cur) => new Set(cur).add(keyOf(invite)))
  }, [])

  return {
    pendingCount: enabled && userId ? pending.length : 0,
    prompt: enabled && userId ? prompt : null,
    accept,
    postpone,
  }
}
