-- 回合計數器：玩家順序＋輪到誰＋倒數回合（取代上一版的 game_table_set_rounds／game_table_next_round）
-- 欄位 rounds_left、final_at 上一版已經加了；這裡加順序相關欄位。
-- turn_order：這桌玩家 id 依輪流順序排列（空陣列＝沒開回合計數器）；turn_idx：目前輪到第幾位（0 起算）
-- round_no：第幾回合；turn_seq：每換一次人就 +1（手機靠它知道「輪到你了」）
-- rounds_left：倒數回合數，null＝只換人不倒數；數字包含「目前進行中的這一輪」；減到 0 就記下 final_at（終局）
alter table public.game_tables add column if not exists turn_order uuid[] not null default '{}';
alter table public.game_tables add column if not exists turn_idx integer not null default 0;
alter table public.game_tables add column if not exists round_no integer not null default 1;
alter table public.game_tables add column if not exists turn_seq integer not null default 0;

drop function if exists public.game_table_set_rounds(uuid, integer);
drop function if exists public.game_table_next_round(uuid);

-- 管理者設定：順序、現在輪到第幾位、倒數回合（null＝不倒數；0＝馬上終局）
create or replace function public.game_table_round_setup(p_table uuid, p_order uuid[], p_current integer, p_rounds integer)
 returns void
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare v_n integer := coalesce(array_length(p_order, 1), 0);
begin
  if not coalesce(public.is_admin(), false) then raise exception 'admin only'; end if;
  if exists (select 1 from public.game_tables where id = p_table and closed) then raise exception 'table closed'; end if;
  if v_n < 1 or v_n > 12 then raise exception 'bad order'; end if;
  if (select count(distinct x) from unnest(p_order) x) <> v_n then raise exception 'bad order'; end if;
  if exists (
    select 1 from unnest(p_order) x
    where not exists (select 1 from public.game_table_players p where p.id::text = x::text and p.table_id::text = p_table::text)
  ) then raise exception 'bad order'; end if;
  if p_current is null or p_current < 0 or p_current >= v_n then raise exception 'bad current'; end if;
  if p_rounds is not null and (p_rounds < 0 or p_rounds > 99) then raise exception 'bad rounds'; end if;
  update public.game_tables
     set turn_order = p_order, turn_idx = p_current, round_no = 1, turn_seq = turn_seq + 1,
         rounds_left = p_rounds, final_at = case when p_rounds = 0 then now() else null end,
         updated_at = now()
   where id = p_table;
  if not found then raise exception 'table not found'; end if;
end $function$;

-- 「我的回合結束」：現在輪到的人（綁定帳號）或管理者可以按；換下一位，最後一位按完＝一回合結束
create or replace function public.game_table_end_turn(p_table uuid)
 returns void
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  t public.game_tables%rowtype;
  v_n integer;
  v_user uuid;
  v_next integer;
  v_left integer;
begin
  select * into t from public.game_tables where id = p_table for update;
  if not found then raise exception 'table not found'; end if;
  if t.closed then raise exception 'table closed'; end if;
  v_n := coalesce(array_length(t.turn_order, 1), 0);
  if v_n = 0 then raise exception 'no order'; end if;
  if t.final_at is not null then raise exception 'already final'; end if;
  select user_id into v_user from public.game_table_players where id::text = t.turn_order[t.turn_idx + 1]::text;
  if not (coalesce(public.is_admin(), false) or (v_user is not null and v_user = auth.uid())) then
    raise exception 'not your turn';
  end if;
  v_next := t.turn_idx + 1;
  v_left := t.rounds_left;
  if v_next >= v_n then
    v_next := 0;
    if v_left is not null and v_left > 0 then v_left := v_left - 1; end if;
    update public.game_tables
       set turn_idx = 0, round_no = round_no + 1, turn_seq = turn_seq + 1, rounds_left = v_left,
           final_at = case when v_left is not null and v_left = 0 then now() else null end,
           updated_at = now()
     where id = p_table;
  else
    update public.game_tables set turn_idx = v_next, turn_seq = turn_seq + 1, updated_at = now() where id = p_table;
  end if;
end $function$;

-- 終局後管理者「再來 N 回合」（保留順序與目前輪到誰）
create or replace function public.game_table_round_again(p_table uuid, p_rounds integer)
 returns void
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  if not coalesce(public.is_admin(), false) then raise exception 'admin only'; end if;
  if p_rounds is null or p_rounds < 1 or p_rounds > 99 then raise exception 'bad rounds'; end if;
  update public.game_tables set rounds_left = p_rounds, final_at = null, turn_seq = turn_seq + 1, updated_at = now()
   where id = p_table and not closed;
  if not found then raise exception 'table not found'; end if;
end $function$;

-- 關閉回合計數器
create or replace function public.game_table_round_clear(p_table uuid)
 returns void
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  if not coalesce(public.is_admin(), false) then raise exception 'admin only'; end if;
  update public.game_tables
     set turn_order = '{}', turn_idx = 0, round_no = 1, rounds_left = null, final_at = null, turn_seq = turn_seq + 1, updated_at = now()
   where id = p_table;
  if not found then raise exception 'table not found'; end if;
end $function$;

grant execute on function public.game_table_round_setup(uuid, uuid[], integer, integer) to authenticated;
grant execute on function public.game_table_end_turn(uuid) to authenticated;
grant execute on function public.game_table_round_again(uuid, integer) to authenticated;
grant execute on function public.game_table_round_clear(uuid) to authenticated;
