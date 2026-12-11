-- 開桌流程：expansions 預設改成 null（null＝還沒問過擴充；空陣列＝問過、沒勾）
-- 既有桌子的 '{}' 不動（它們 start_done 都是 true，不會進流程）
-- 已在 Supabase 執行並驗證（2026-12-11，default_is_null = true）
alter table public.game_tables alter column expansions set default null;
