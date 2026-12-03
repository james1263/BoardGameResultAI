-- 還原：game_setup_drafts.sql 建的全是新物件，直接 drop，不影響其他表與函式
drop function if exists public.game_setup_delete(uuid, text);
drop function if exists public.game_setup_unlock(uuid, text, text);
drop function if exists public.game_setup_lock(uuid, text, text);
drop function if exists public.game_setup_save(uuid, text, text, text[], jsonb, jsonb, jsonb, jsonb);
drop function if exists public.game_setup_locked_by_other(uuid, text, text);
drop function if exists public.game_setup_can_help(uuid, text);
drop table if exists public.game_setup_locks;
drop table if exists public.game_setup_drafts;
