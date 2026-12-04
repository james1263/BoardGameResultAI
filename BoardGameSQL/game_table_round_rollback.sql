drop function if exists public.game_table_round_clear(uuid);
drop function if exists public.game_table_round_again(uuid, integer);
drop function if exists public.game_table_end_turn(uuid);
drop function if exists public.game_table_round_setup(uuid, uuid[], integer, integer);
alter table public.game_tables drop column if exists turn_seq;
alter table public.game_tables drop column if exists round_no;
alter table public.game_tables drop column if exists turn_idx;
alter table public.game_tables drop column if exists turn_order;
