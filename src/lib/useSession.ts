import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './supabase'

// 全站共用一份 session：新元件掛載時直接拿到目前值，不會先變成 null 再變回來
let cached: Session | null = null
// 這次開網站，Supabase 是不是已經回報過登入狀態（沒回報前的 null 不代表沒登入）
let ready = false
let started = false
const listeners = new Set<(s: Session | null) => void>()
const readyListeners = new Set<(r: boolean) => void>()

function publish(s: Session | null) {
  cached = s
  listeners.forEach((fn) => fn(s))
}

function markReady() {
  if (ready) return
  ready = true
  readyListeners.forEach((fn) => fn(true))
}

function start() {
  if (started) return
  started = true
  supabase.auth
    .getSession()
    .then(({ data }) => {
      publish(data.session)
      markReady()
    })
    .catch(() => markReady())
  supabase.auth.onAuthStateChange((event, newSession) => {
    // 只有明確登出才接受 null；其他事件帶 null 一律忽略，避免回到頁面時誤判成訪客
    if (!newSession && event !== 'SIGNED_OUT') return
    publish(newSession)
    markReady()
  })
}

export function useSession(): Session | null {
  const [session, setSession] = useState<Session | null>(cached)

  useEffect(() => {
    start()
    listeners.add(setSession)
    setSession(cached)
    return () => {
      listeners.delete(setSession)
    }
  }, [])

  return session
}

// true＝已經確認過登入狀態。false 時 useSession() 的 null 還不能當成「沒登入」（登入按鈕要等它再決定）
export function useSessionReady(): boolean {
  const [isReady, setIsReady] = useState(ready)

  useEffect(() => {
    start()
    readyListeners.add(setIsReady)
    setIsReady(ready)
    return () => {
      readyListeners.delete(setIsReady)
    }
  }, [])

  return isReady
}
