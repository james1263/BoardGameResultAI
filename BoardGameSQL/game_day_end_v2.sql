-- 結束今天聚會第二版（2026-12-05）
-- 1) game_table_reset_play：「再來一局」歸零用。管理者才能叫；清每人數字與骰子結果、回合回到第 1 回合（保留玩家順序）；
--    上一局已存的終局分數改掛新的 table_id 留下來（game_table_save_final 是依 table_id 先刪再寫，不改的話第二局會蓋掉第一局的分數）。
-- 2) game_tables_midnight_clear 改成：聚會日已過、而且沒有「還沒結束也還沒打完」的桌才清；
--    有未結束桌的場次先留著，等管理者下次打開網站被提醒；超過 7 天仍沒處理就一樣清。

create or replace function public.game_table_reset_play(p_table uuid)
 returns void
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  if not coalesce(public.is_admin(), false) then raise exception 'admin only'; end if;
  perform 1 from public.game_tables where id = p_table for update;
  if not found then raise exception 'table not found'; end if;
  delete from public.game_table_values where table_id = p_table;
  delete from public.game_table_dice_rolls where table_id = p_table;
  update public.game_final_scores set table_id = gen_random_uuid() where table_id = p_table;
  update public.game_tables
     set turn_idx = 0, round_no = 1, rounds_left = null, final_at = null,
         turn_seq = turn_seq + 1, updated_at = now()
   where id = p_table;
end $function$;

revoke all on function public.game_table_reset_play(uuid) from public, anon;
grant execute on function public.game_table_reset_play(uuid) to authenticated;

create or replace function public.game_tables_midnight_clear()
 returns void
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  v_today date := (now() at time zone 'Asia/Taipei')::date;
  v_ids uuid[];
begin
  select coalesce(array_agg(g.id), '{}') into v_ids
  from public.gatherings g
  where g.gathered_on < v_today
    and (
      g.gathered_on < v_today - 7
      or not exists (
        select 1 from public.game_tables t
        where t.gathering_id = g.id and t.phase = 'play' and not t.closed and t.final_at is null
      )
    );
  delete from public.game_tables where gathering_id = any(v_ids);
  delete from public.room_timers where gathering_id = any(v_ids);
end $function$;

revoke all on function public.game_tables_midnight_clear() from public, anon, authenticated;
