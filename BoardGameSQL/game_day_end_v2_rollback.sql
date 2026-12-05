-- 還原 game_day_end_v2.sql：拿掉歸零函式，半夜清回到第一版（聚會日已過就整場清）
drop function if exists public.game_table_reset_play(uuid);

create or replace function public.game_tables_midnight_clear()
 returns void
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  v_today date := (now() at time zone 'Asia/Taipei')::date;
begin
  delete from public.game_tables
   where gathering_id in (select g.id from public.gatherings g where g.gathered_on < v_today);
  delete from public.room_timers
   where gathering_id in (select g.id from public.gatherings g where g.gathered_on < v_today);
end $function$;

revoke all on function public.game_tables_midnight_clear() from public, anon, authenticated;
