import { useEffect, useRef } from 'react'

// 視窗標題列的 ×：先讓最裡面一層（骰面編輯、歷史工具的編輯等）自己退一層，沒人接手才由工作區處理。
// p 越大越優先（骰面編輯 2、歷史工具 1）。
export type BackStack = { current: Array<{ p: number; fn: () => boolean }> }

export function useInnerBack(stack: BackStack | undefined, active: boolean, p: number, fn: () => boolean) {
  const ref = useRef(fn)
  ref.current = fn
  useEffect(() => {
    if (!stack || !active) return
    const item = { p, fn: () => ref.current() }
    stack.current.push(item)
    return () => {
      stack.current = stack.current.filter((x) => x !== item)
    }
  }, [stack, active, p])
}

export function runInnerBack(stack: BackStack): boolean {
  const top = [...stack.current].sort((a, b) => b.p - a.p)[0]
  return top ? top.fn() : false
}
