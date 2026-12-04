drop function if exists public.game_table_seat_done(uuid);
drop function if exists public.game_table_pick_seat(uuid, uuid, integer);
drop function if exists public.game_table_set_start(uuid, uuid);
alter table public.game_tables drop column if exists seat_info;
