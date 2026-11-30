import { useEffect, useSyncExternalStore } from 'react'
import { supabase } from './supabase'

// 名詞覆蓋表（名詞長按階段②）：管理者在名詞視窗改的中文名與備註，存在資料庫 game_terms。
// 靜態 .ts 仍是預設值；覆蓋表只有幾十到幾百筆，開站讀一次，並快取在這支手機（下次開站先用快取）。
// 讀：所有登入者（get_game_terms）；寫：只有管理者（admin_set_game_term／admin_clear_game_term）。

export type TermOverride = {
  termId: string
  bggName: string
  nameZh: string
  note: string
  updatedAt: string
}

const CACHE_KEY = 'boardgame-term-overrides'
let overrides = new Map<string, TermOverride>()
let version = 0
let started = false
const listeners = new Set<() => void>()

function emit() {
  version += 1
  listeners.forEach((fn) => fn())
}

function readCache() {
  try {
    const raw = window.localStorage.getItem(CACHE_KEY)
    if (!raw) return
    const list = JSON.parse(raw) as unknown
    if (!Array.isArray(list)) return
    const next = new Map<string, TermOverride>()
    for (const x of list as Partial<TermOverride>[]) {
      if (typeof x.termId === 'string' && typeof x.nameZh === 'string') {
        next.set(x.termId, {
          termId: x.termId,
          bggName: typeof x.bggName === 'string' ? x.bggName : '',
          nameZh: x.nameZh,
          note: typeof x.note === 'string' ? x.note : '',
          updatedAt: typeof x.updatedAt === 'string' ? x.updatedAt : '',
        })
      }
    }
    overrides = next
  } catch {
    // 快取壞掉就當沒有
  }
}
readCache()

export function getOverride(id: string): TermOverride | undefined {
  return overrides.get(id)
}

type Row = {
  term_id: string
  bgg_name: string
  name_zh: string
  note: string
  updated_at: string
}

// 重新讀一次覆蓋表；失敗（例如沒登入）就維持現狀
export async function refreshTermOverrides(): Promise<boolean> {
  const { data, error } = await supabase.rpc('get_game_terms')
  if (error) return false
  const next = new Map<string, TermOverride>()
  for (const r of (data ?? []) as Row[]) {
    next.set(r.term_id, {
      termId: r.term_id,
      bggName: r.bgg_name,
      nameZh: r.name_zh,
      note: r.note,
      updatedAt: r.updated_at,
    })
  }
  overrides = next
  try {
    window.localStorage.setItem(CACHE_KEY, JSON.stringify([...next.values()]))
  } catch {
    // 空間不足：這次不留快取
  }
  emit()
  return true
}

function subscribe(fn: () => void) {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

// 名詞元件用：覆蓋表更新時重畫；第一次使用時讀一次
export function useTermOverrides(): number {
  const v = useSyncExternalStore(subscribe, () => version, () => 0)
  useEffect(() => {
    if (started) return
    started = true
    void refreshTermOverrides().then((ok) => {
      if (!ok) started = false
    })
  }, [])
  return v
}

// ───────────── 管理者 ─────────────

let adminState = false
let adminStarted = false
const adminListeners = new Set<() => void>()

function subscribeAdmin(fn: () => void) {
  adminListeners.add(fn)
  return () => {
    adminListeners.delete(fn)
  }
}

// 是不是管理者：整個網頁只問一次資料庫
export function useIsAdmin(): boolean {
  const v = useSyncExternalStore(subscribeAdmin, () => adminState, () => false)
  useEffect(() => {
    if (adminStarted) return
    adminStarted = true
    void supabase.rpc('is_admin').then(({ data, error }) => {
      if (error) {
        adminStarted = false
        return
      }
      adminState = data === true
      adminListeners.forEach((fn) => fn())
    })
  }, [])
  return v
}

function explain(message: string): string {
  if (message.includes('not allowed')) return '只有管理者可以修改。'
  if (message.includes('too long')) return '太長了（名稱 60 字、備註 300 字內）。'
  return '儲存失敗，請稍後再試。'
}

// 回傳 null＝成功，否則是錯誤說明。名稱與備註都空白＝刪除這筆覆蓋值。
export async function saveTermOverride(o: {
  termId: string
  bggName: string
  nameZh: string
  note: string
}): Promise<string | null> {
  const { error } = await supabase.rpc('admin_set_game_term', {
    p_term_id: o.termId,
    p_bgg_name: o.bggName,
    p_name_zh: o.nameZh,
    p_note: o.note,
  })
  return error ? explain(error.message) : null
}

export async function clearTermOverride(termId: string): Promise<string | null> {
  const { error } = await supabase.rpc('admin_clear_game_term', { p_term_id: termId })
  return error ? explain(error.message) : null
}

// 管理者匯出：交給 AI 併回 .ts
export function overridesJson(): string {
  return JSON.stringify([...overrides.values()], null, 2)
}
