import { useCallback } from 'react'
import { supabase } from './supabase'

// 遊戲房間邀請（一般出席者端）：管理者點封面選了成員後，被選到的人會在這裡看到「已被加入某遊戲」。
// 2026-12-05 起邀請流程改了：管理者按「開始這桌」不等任何人接受，被設定參加的人點封面直接進房。
// 所以這裡不再提示「已被加入遊戲」，導覽列「聚會」也不再算待接受的邀請（pendingCount 固定 0、prompt 固定 null）。
// 介面（GameInvite、INVITES_CHANGED、accept、postpone）先保留，App.tsx 與 InviteMembersSheet 不用跟著改；之後確定沒人用再清。
export type GameInvite = {
  gatheringId: string
  bggName: string
  gatheredOn: string
  title: string
  acceptedAt: string | null
}

// 別處（例如聚會視窗封面預覽）按了加入，用這個事件通知這裡重讀
export const INVITES_CHANGED = 'boardgame-invites-changed'

export function useGameInvites(_userId: string | null, _enabled: boolean) {
  const accept = useCallback(async (invite: GameInvite): Promise<boolean> => {
    const { error } = await supabase.rpc('accept_game_invite', {
      p_gathering: invite.gatheringId,
      p_bgg: invite.bggName,
    })
    return !error
  }, [])

  const postpone = useCallback((_invite: GameInvite) => {}, [])

  return {
    pendingCount: 0,
    prompt: null as GameInvite | null,
    accept,
    postpone,
  }
}
