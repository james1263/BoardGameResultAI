-- 還原 game_table_rename_self（只刪這一個新函式，其他不動）
drop function if exists public.game_table_rename_self(uuid, text);
