-- 結束今天聚會＋半夜自動清（2026-12-05）
-- 1) gatherings 加「已結束」時間：有值＝這場聚會已移到歷史聚會（前端要跟著改）
-- 2) end_gathering_day：管理者按「結束今天聚會」時呼叫；清空這場所有遊戲桌的進行中資料與房間計時器，終局分數保留
-- 3) game_tables_midnight_clear：台北時間每天 00:05，清掉聚會日已過的場次（沒按結束的也一樣）
-- 刪 game_tables 會連動刪 game_table_players／game_table_values／game_table_dice_rolls；
-- game_final_scores 的 table_id 沒有外鍵，只跟 gatherings 連動，所以終局分數不會被刪。

alter table public.gatherings add column if not exists ended_at timestamptz;

create or replace function public.end_gathering_day(p_gathering uuid)
 returns void
 language plpgsql
 security definer
 set search_path to ''
as $function$
begin
  if not coalesce(public.is_admin(), false) then
    raise exception 'admin only';
  end if;
  update public.gatherings set ended_at = coalesce(ended_at, now()) where id = p_gathering;
  if not found then
    raise exception 'gathering not found';
  end if;
  delete from public.game_tables where gathering_id = p_gathering;
  delete from public.room_timers where gathering_id = p_gathering;
end $function$;

revoke all on function public.end_gathering_day(uuid) from public, anon;
grant execute on function public.end_gathering_day(uuid) to authenticated;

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

-- 台北 00:05＝UTC 16:05
select cron.schedule('game-tables-midnight-clear', '5 16 * * *', $$select public.game_tables_midnight_clear()$$);
