-- 還原 admin_add_trashed_game.sql：只刪掉這個函式。
-- 已用它新增的遊戲不會被刪；要刪請在網站垃圾桶用「永久刪除」。
drop function if exists public.admin_add_trashed_game(text, text, text, text, timestamptz);
