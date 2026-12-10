import { useSyncExternalStore } from 'react'

// 賽馬音效與震動：預設關閉，存這支手機的瀏覽器（boardgame-race-sound）。
// 手機瀏覽器要使用者點過一下才能出聲：按右上角的喇叭鈕就是那一下。震動只有 Android 有效（iOS 不支援）。
const KEY = 'boardgame-race-sound'
function load(): boolean {
  try {
    return localStorage.getItem(KEY) === '1'
  } catch {
    return false
  }
}
let on = load()
const listeners = new Set<() => void>()
export function useRaceSound(): boolean {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => {
        listeners.delete(cb)
      }
    },
    () => on,
  )
}

let ctx: AudioContext | null = null
function ac(): AudioContext | null {
  try {
    if (!ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!AC) return null
      ctx = new AC()
    }
    if (ctx.state === 'suspended') void ctx.resume()
    return ctx
  } catch {
    return null
  }
}

export type FxKind = 'banana' | 'jump' | 'boost' | 'lap' | 'win' | 'photo'

// 一個音：頻率從 f0 滑到 f1，t0 秒後開始、持續 dur 秒
function tone(c: AudioContext, type: OscillatorType, f0: number, f1: number, t0: number, dur: number, vol = 0.12) {
  const o = c.createOscillator()
  const g = c.createGain()
  const t = c.currentTime + t0
  o.type = type
  o.frequency.setValueAtTime(f0, t)
  o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur)
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(vol, t + 0.015)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  o.connect(g)
  g.connect(c.destination)
  o.start(t)
  o.stop(t + dur + 0.02)
}

function buzz(p: number | number[]) {
  try {
    navigator.vibrate?.(p)
  } catch {
    // 不支援就算了
  }
}

// delayMs：跟動畫對時（例如香蕉皮要等馬踩到才響）
export function playFx(kind: FxKind, delayMs = 0) {
  if (!on) return
  window.setTimeout(() => {
    if (!on) return
    const c = ac()
    if (kind === 'banana') {
      buzz(35)
      if (!c) return
      tone(c, 'triangle', 520, 90, 0, 0.22, 0.16) // 啵
      tone(c, 'sine', 180, 60, 0.12, 0.2, 0.1)
    } else if (kind === 'jump') {
      buzz(20)
      if (!c) return
      tone(c, 'sawtooth', 220, 1100, 0, 0.3, 0.07) // 咻
      tone(c, 'sine', 880, 1320, 0.28, 0.12, 0.08)
    } else if (kind === 'boost') {
      if (!c) return
      tone(c, 'sawtooth', 300, 700, 0, 0.18, 0.05)
    } else if (kind === 'lap') {
      buzz([15, 40, 15])
      if (!c) return
      ;[784, 988, 1175].forEach((f, i) => tone(c, 'triangle', f, f, i * 0.09, 0.16, 0.09))
    } else if (kind === 'photo') {
      if (!c) return
      tone(c, 'square', 1800, 1200, 0, 0.05, 0.05)
    } else {
      buzz([40, 60, 40, 60, 80])
      if (!c) return
      ;[523, 659, 784, 1047].forEach((f, i) => tone(c, 'triangle', f, f, i * 0.13, i === 3 ? 0.5 : 0.18, 0.11))
    }
  }, delayMs)
}

export function setRaceSound(v: boolean) {
  on = v
  try {
    localStorage.setItem(KEY, v ? '1' : '0')
  } catch {
    // 存不了就算了
  }
  listeners.forEach((f) => f())
  if (v) {
    ac() // 這一下點擊解鎖聲音
    playFx('boost')
  }
}
