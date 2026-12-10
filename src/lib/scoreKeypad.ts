import { useSyncExternalStore } from 'react'

// 手機自製數字鍵盤的共用狀態（〔使用者決定 2026-12-10〕規則 195）。
// ScoreGrid（計分紙）開關鍵盤、記錄「我剛存了一格」；ScoreViz（賽馬）決定要不要把鍵盤換成賽道轉播，並把迷你賽況畫進 host。
// open：鍵盤開著；mode：keys＝數字鍵，race＝賽道轉播；host：轉播要畫進去的容器（只有 race 模式才有）；
// armedAt：我最近一次「離開有存分數的格子」的時間，ScoreViz 只在這之後的短時間內才把鍵盤換成轉播（別人填完不會打斷我打字）。

export type KeypadMode = 'keys' | 'race'
export type KeypadState = { open: boolean; mode: KeypadMode; host: HTMLElement | null; armedAt: number }

let state: KeypadState = { open: false, mode: 'keys', host: null, armedAt: 0 }
const subs = new Set<() => void>()

function set(patch: Partial<KeypadState>) {
  const next = { ...state, ...patch }
  if (next.open === state.open && next.mode === state.mode && next.host === state.host && next.armedAt === state.armedAt) return
  state = next
  subs.forEach((f) => f())
}

export function getKeypad(): KeypadState {
  return state
}

export function subscribeKeypad(f: () => void): () => void {
  subs.add(f)
  return () => {
    subs.delete(f)
  }
}

export function useKeypad(): KeypadState {
  return useSyncExternalStore(subscribeKeypad, getKeypad, getKeypad)
}

export function kpOpen() {
  set({ open: true, mode: 'keys', host: null })
}
export function kpClose() {
  set({ open: false, mode: 'keys', host: null })
}
export function kpShowKeys() {
  set({ mode: 'keys', host: null })
}
export function kpShowRace() {
  set({ mode: 'race' })
}
export function kpSetHost(el: HTMLElement | null) {
  set({ host: el })
}
export function kpArm() {
  set({ armedAt: Date.now() })
}
// 我離開格子後這麼久之內揭曉的項目，才算「我填完的」，鍵盤才換成轉播
export const KP_ARM_MS = 4000
export function kpArmed(): boolean {
  return state.open && Date.now() - state.armedAt < KP_ARM_MS
}
