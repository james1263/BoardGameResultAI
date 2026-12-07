import { useSyncExternalStore } from 'react'

// 小工具暫存：關掉小工具視窗後再打開，同一種工具可以接著用。
// 只存在記憶體（重新整理網頁就清掉）；首頁小工具圖示靠 useHasToolDraft 顯示紅點。
const drafts = new Map<string, unknown>()
const listeners = new Set<() => void>()
let version = 0

function emit(): void {
  version += 1
  listeners.forEach((fn) => fn())
}

export function getToolDraft<T>(key: string): T | null {
  return (drafts.get(key) as T | undefined) ?? null
}

export function setToolDraft(key: string, value: unknown): void {
  drafts.set(key, value)
  emit()
}

export function deleteToolDraft(key: string): void {
  if (drafts.delete(key)) emit()
}

export function hasToolDraft(): boolean {
  return drafts.size > 0
}

function subscribe(fn: () => void): () => void {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

// 有沒有任何一種小工具還有暫存（首頁小工具圖示紅點、右上「⋯」紅點用）
export function useHasToolDraft(): boolean {
  useSyncExternalStore(subscribe, () => version, () => 0)
  return drafts.size > 0
}
