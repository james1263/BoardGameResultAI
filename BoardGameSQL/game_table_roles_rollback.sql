-- 還原 game_table_roles.sql（會刪掉所有已選的角色）
drop function if exists public.game_table_set_role(uuid, text);
drop index if exists public.game_table_players_role_uniq;
alter table public.game_table_players drop column if exists role_key;
