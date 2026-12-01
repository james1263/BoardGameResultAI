import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabase'
import { refreshTermOverrides } from './termOverrides'
import { PENDING_CHANGED_EVENT } from './useAdminPending'

// 名詞長按階段③：VIP 提出名詞修正，管理者審核（採用＝寫進覆蓋表 game_terms）。
// 提出：submit_term_suggestion；我的紀錄：get_my_term_suggestions；管理者：admin_get_term_suggestions／admin_review_term_suggestion。

export type MyTermSuggestion = {
  id: string
  term_id: string
  bgg_name: string
  name_zh: string
  note: string
  status: 'pending' | 'approved' | 'rejected'
  reject_reason: string
  created_at: string
}

export type AdminTermSuggestion = {
  id: string
  term_id: string
  bgg_name: string
  name_zh: string
  note: string
  created_at: string
  current_name_zh: string | null
  current_note: string | null
}

export const SUGGEST_LIMITS = { name: 60, note: 300, reason: 100 }

function errorText(message: string): string {
  if (message.includes('not vip')) return '只有 VIP 可以提出修正。'
  if (message.includes('not logged in')) return '請先登入。'
  if (message.includes('not allowed')) return '只有管理者可以審核。'
  if (message.includes('too many')) return '你的待審修正已達 10 則，等管理者審核後再提出。'
  if (message.includes('too long')) return '有欄位超過字數上限（名稱 60 字、備註 300 字、原因 100 字）。'
  if (message.includes('reason required')) return '退回要寫原因。'
  if (message.includes('empty')) return '名稱和備註至少要填一項。'
  if (message.includes('not found')) return '找不到這筆（可能已被審核或撤回）。'
  return '操作失敗，請稍後再試。'
}

export async function submitTermSuggestion(input: {
  termId: string
  bggName: string
  nameZh: string
  note: string
}): Promise<string | null> {
  const { error } = await supabase.rpc('submit_term_suggestion', {
    p_term_id: input.termId,
    p_bgg_name: input.bggName,
    p_name_zh: input.nameZh,
    p_note: input.note,
  })
  if (error) return errorText(error.message)
  window.dispatchEvent(new Event(PENDING_CHANGED_EVENT))
  return null
}

export async function getMyTermSuggestions(): Promise<MyTermSuggestion[]> {
  const { data, error } = await supabase.rpc('get_my_term_suggestions')
  if (error) return []
  return (data ?? []) as MyTermSuggestion[]
}

// 撤回自己還在待審的名詞修正（資料庫函式只允許刪 pending）
export async function deleteMyTermSuggestion(id: string): Promise<string | null> {
  const { error } = await supabase.rpc('delete_my_term_suggestion', { p_id: id })
  if (error) return errorText(error.message)
  window.dispatchEvent(new Event(PENDING_CHANGED_EVENT))
  return null
}

export async function reviewTermSuggestion(
  id: string,
  approve: boolean,
  reason = '',
): Promise<string | null> {
  const { error } = await supabase.rpc('admin_review_term_suggestion', {
    p_id: id,
    p_approve: approve,
    p_reason: reason,
  })
  if (error) return errorText(error.message)
  // 採用後覆蓋表變了：重讀一次，畫面上的名稱才會跟著換
  if (approve) await refreshTermOverrides()
  window.dispatchEvent(new Event(PENDING_CHANGED_EVENT))
  return null
}

export function useAdminTermSuggestions(enabled: boolean) {
  const [rows, setRows] = useState<AdminTermSuggestion[]>([])
  const [error, setError] = useState('')

  const reload = useCallback(async () => {
    if (!enabled) return
    const { data, error: err } = await supabase.rpc('admin_get_term_suggestions')
    if (err) {
      setError(`讀取名詞修正失敗：${err.message}`)
      return
    }
    setError('')
    setRows((data ?? []) as AdminTermSuggestion[])
  }, [enabled])

  useEffect(() => {
    void reload()
  }, [reload])

  return { rows, error, reload }
}
