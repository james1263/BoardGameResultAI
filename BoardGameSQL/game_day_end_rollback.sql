-- 還原 game_day_end.sql（已清掉的資料不會回來）
select cron.unschedule('game-tables-midnight-clear');
drop function if exists public.game_tables_midnight_clear();
drop function if exists public.end_gathering_day(uuid);
alter table public.gatherings drop column if exists ended_at;
