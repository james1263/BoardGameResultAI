import { useState } from 'react'
import { supabase } from './supabase'
import type { LibraryGame } from './libraryTypes'
import { cleanupGameData, cleanupMessage } from './gameCleanup'
import { makeCoverSlug } from './parseCsv'
import { rowToGame, type BoardGameRow } from './fetchBoardGames'

type GameRef = Pick<LibraryGame, 'bggName' | 'name'>
export type TrashAddInput = { name: string; bggName: string; reason: string; date: string }
type GamesUpdater = (updater: (games: LibraryGame[]) => LibraryGame[]) => void

export function useTrashActions(
  allGames: LibraryGame[],
  onGamesChange: GamesUpdater,
) {
  const [busyName, setBusyName] = useState<string | null>(null)

  async function setRemovedAt(
    game: GameRef,
    removedAt: string | null,
    removedReason: string | null,
  ): Promise<boolean> {
    setBusyName(game.bggName)
    const { data, error } = await supabase
      .from('board_games')
      .update({ removed_at: removedAt, removed_reason: removedReason })
      .eq('bgg_name', game.bggName)
      .select('bgg_name')
    setBusyName(null)

    if (error || !data || data.length === 0) {
      window.alert(
        '操作失敗：' + (error?.message ?? '沒有權限，或找不到這款遊戲。'),
      )
      return false
    }

    onGamesChange((list) =>
      list.map((item) =>
        item.bggName === game.bggName
          ? { ...item, removedAt, removedReason }
          : item,
      ),
    )
    return true
  }
  async function trashGame(game: GameRef): Promise<boolean> {
    const input = window.prompt(
      `要把「${game.name}」移到垃圾桶嗎？\n移到垃圾桶後只會保留封面與基本資料；這款的規則書 PDF 與搜尋索引、擴充、背景介紹、詞庫都會被刪除，無法復原。\n可填寫原因（例如：已售出、送人），也可以留空。\n按「取消」則不移動。`,
      '',
    )
    if (input === null) return false

    const reason = input.trim().slice(0, 200)
    const moved = await setRemovedAt(game, new Date().toISOString(), reason || null)
    if (moved) {
      setBusyName(game.bggName)
      const result = await cleanupGameData(game.bggName)
      setBusyName(null)
      const message = cleanupMessage(game.name, result)
      if (message) window.alert(message)
    }
    return moved
  }

  async function restoreGame(game: GameRef): Promise<boolean> {
    return setRemovedAt(game, null, null)
  }

  async function deleteForever(game: LibraryGame): Promise<boolean> {
    if (
      !window.confirm(
        `確定要永久刪除「${game.name}」嗎？\n遊戲資料、雲端封面與所有附屬資料（規則書、擴充、背景介紹、詞庫）會被刪除，無法復原。`,
      )
    ) {
      return false
    }

    setBusyName(game.bggName)
    // 先清附屬資料（含規則書 PDF）；檔案刪不掉就先不刪遊戲，避免留下孤兒檔
    const cleaned = await cleanupGameData(game.bggName)
    if (cleaned.errors.length > 0) {
      setBusyName(null)
      window.alert(
        '附屬資料清理失敗，沒有刪除遊戲：\n' + cleaned.errors.join('\n'),
      )
      return false
    }
    const { data, error } = await supabase
      .from('board_games')
      .delete()
      .eq('bgg_name', game.bggName)
      .select('bgg_name')

    if (error || !data || data.length === 0) {
      setBusyName(null)
      window.alert(
        '刪除失敗：' + (error?.message ?? '沒有權限，或找不到這款遊戲。'),
      )
      return false
    }

    // 其他遊戲還在用同一個封面代號時，不刪封面。
    const coverInUse = allGames.some(
      (item) =>
        item.bggName !== game.bggName && item.coverSlug === game.coverSlug,
    )
    if (game.coverSlug && !coverInUse) {
      const { error: removeError } = await supabase.storage
        .from('covers')
        .remove([`${game.coverSlug}.webp`])
      if (removeError) {
        window.alert('遊戲已刪除，但雲端封面刪除失敗：' + removeError.message)
      }
    }

    setBusyName(null)
    const leftover = cleanupMessage(game.name, cleaned)
    if (leftover) window.alert(leftover)
    onGamesChange((list) =>
      list.filter((item) => item.bggName !== game.bggName),
    )
    return true
  }

  // 直接新增一款「已移除」的遊戲（只有管理者）；回傳 null＝成功，字串＝要顯示給使用者的錯誤
  async function addTrashedGame(input: TrashAddInput): Promise<string | null> {
    const name = input.name.trim()
    const bggName = input.bggName.trim()
    const reason = input.reason.trim().slice(0, 200)
    if (!name || !bggName) return '遊戲名稱與 bggName 都要填。'
    if (allGames.some((item) => item.bggName.toLowerCase() === bggName.toLowerCase())) {
      return '收藏或垃圾桶裡已經有相同的 bggName。'
    }
    const when = new Date(`${input.date}T12:00:00`)
    const removedAt = (Number.isNaN(when.getTime()) ? new Date() : when).toISOString()

    setBusyName(bggName)
    const { data, error } = await supabase.rpc('admin_add_trashed_game', {
      p_name: name,
      p_bgg_name: bggName,
      p_cover_slug: makeCoverSlug(bggName),
      p_reason: reason || null,
      p_removed_at: removedAt,
    })
    setBusyName(null)

    if (error || !data) {
      const message = error?.message ?? ''
      if (message.includes('duplicate bgg_name')) return '資料庫已經有相同的 bggName。'
      if (message.includes('duplicate cover_slug')) return '封面代號和別款重複，請確認 bggName。'
      if (message.includes('admin only')) return '只有管理者可以新增。'
      return '新增失敗：' + (message || '沒有收到資料。')
    }

    const nextId = allGames.reduce((max, item) => Math.max(max, item.id), 0) + 1
    const game = rowToGame(data as BoardGameRow, nextId - 1)
    onGamesChange((list) => [...list, game])
    return null
  }

  async function editReason(game: LibraryGame): Promise<boolean> {
    const input = window.prompt(
      `修改「${game.name}」的移除原因（留空表示清除原因）：`,
      game.removedReason ?? '',
    )
    if (input === null) return false

    const reason = input.trim().slice(0, 200) || null

    setBusyName(game.bggName)
    const { data, error } = await supabase
      .from('board_games')
      .update({ removed_reason: reason })
      .eq('bgg_name', game.bggName)
      .select('bgg_name')
    setBusyName(null)

    if (error || !data || data.length === 0) {
      window.alert(
        '修改失敗：' + (error?.message ?? '沒有權限，或找不到這款遊戲。'),
      )
      return false
    }

    onGamesChange((list) =>
      list.map((item) =>
        item.bggName === game.bggName
          ? { ...item, removedReason: reason }
          : item,
      ),
    )
    return true
  }

  return { busyName, trashGame, restoreGame, deleteForever, editReason, addTrashedGame }
}
