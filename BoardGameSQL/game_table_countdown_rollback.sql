drop function if exists public.game_table_next_round(uuid);
drop function if exists public.game_table_set_rounds(uuid, integer);
alter table public.game_tables drop constraint if exists game_tables_rounds_left_check;
alter table public.game_tables drop column if exists final_at;
alter table public.game_tables drop column if exists rounds_left;
