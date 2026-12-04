-- 6-2 起始玩家與順位：game_tables 加 seat_info，三個函式（只有登入者能呼叫）
-- seat_info 形狀：{ "open": bool, "done": bool, "start": 玩家格id 或 null, "picks": { 玩家格id: 順位數字 } }
-- 還原用 game_table_seats_rollback.sql，驗證用 game_table_seats_verify.sql

alter table public.game_tables add column if not exists seat_info jsonb;

-- 管理者開始選順位（p_start 有值＝爬梯子抽出的起始玩家，順位固定 1；null＝不抽，大家都選）。重抽或重選也呼叫它（會清掉所有人的順位）
create or replace function public.game_table_set_start(p_table uuid, p_start uuid)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if not coalesce(public.is_admin(), false) then raise exception 'admin only'; end if;
  if exists (select 1 from public.game_tables where id = p_table and closed) then raise exception 'table closed'; end if;
  if p_start is not null and not exists (
    select 1 from public.game_table_players p
    where p.id::text = p_start::text and p.table_id::text = p_table::text and p.user_id is not null
  ) then raise exception 'bad start'; end if;
  update public.game_tables
     set seat_info = jsonb_build_object(
           'open', true, 'done', false, 'start', p_start,
           'picks', case when p_start is null then '{}'::jsonb else jsonb_build_object(p_start::text, 1) end),
         updated_at = now()
   where id = p_table;
  if not found then raise exception 'table not found'; end if;
end $function$;

-- 玩家選自己的順位（綁定那一格的本人或管理者）；p_n 為 null＝取消選擇；同一桌數字不可重複
create or replace function public.game_table_pick_seat(p_table uuid, p_player uuid, p_n integer)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_info jsonb;
  v_n integer;
  v_uid uuid;
  v_picks jsonb;
  v_start text;
begin
  select seat_info into v_info from public.game_tables where id = p_table and not closed for update;
  if not found then raise exception 'table not found'; end if;
  if v_info is null or not coalesce((v_info ->> 'open')::boolean, false) or coalesce((v_info ->> 'done')::boolean, false) then
    raise exception 'seat closed';
  end if;
  select user_id into v_uid from public.game_table_players
   where id::text = p_player::text and table_id::text = p_table::text;
  if not found or v_uid is null then raise exception 'bad player'; end if;
  if not (coalesce(public.is_admin(), false) or v_uid = auth.uid()) then raise exception 'not allowed'; end if;
  v_start := v_info ->> 'start';
  if v_start is not null and v_start = p_player::text then raise exception 'start fixed'; end if;
  select count(*) into v_n from public.game_table_players
   where table_id::text = p_table::text and user_id is not null;
  v_picks := coalesce(v_info -> 'picks', '{}'::jsonb);
  if p_n is null then
    v_picks := v_picks - p_player::text;
  else
    if p_n < 1 or p_n > v_n then raise exception 'bad seat'; end if;
    if v_start is not null and p_n = 1 then raise exception 'seat taken'; end if;
    if exists (
      select 1 from jsonb_each_text(v_picks) e
      where e.key <> p_player::text and e.value::integer = p_n
    ) then raise exception 'seat taken'; end if;
    v_picks := v_picks || jsonb_build_object(p_player::text, p_n);
  end if;
  update public.game_tables
     set seat_info = jsonb_set(v_info, '{picks}', v_picks), updated_at = now()
   where id = p_table;
end $function$;

-- 管理者確定順位：每位有綁帳號的玩家都選了、至少 2 位
create or replace function public.game_table_seat_done(p_table uuid)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_info jsonb;
  v_n integer;
  v_picked integer;
begin
  if not coalesce(public.is_admin(), false) then raise exception 'admin only'; end if;
  select seat_info into v_info from public.game_tables where id = p_table and not closed for update;
  if not found then raise exception 'table not found'; end if;
  if v_info is null or not coalesce((v_info ->> 'open')::boolean, false) then raise exception 'seat closed'; end if;
  select count(*) into v_n from public.game_table_players
   where table_id::text = p_table::text and user_id is not null;
  select count(*) into v_picked from public.game_table_players p
   where p.table_id::text = p_table::text and p.user_id is not null
     and (v_info -> 'picks') ? p.id::text;
  if v_n < 2 or v_picked <> v_n then raise exception 'seats incomplete'; end if;
  update public.game_tables
     set seat_info = jsonb_set(v_info, '{done}', 'true'::jsonb), updated_at = now()
   where id = p_table;
end $function$;

revoke all on function public.game_table_set_start(uuid, uuid) from public, anon;
revoke all on function public.game_table_pick_seat(uuid, uuid, integer) from public, anon;
revoke all on function public.game_table_seat_done(uuid) from public, anon;
grant execute on function public.game_table_set_start(uuid, uuid) to authenticated, service_role;
grant execute on function public.game_table_pick_seat(uuid, uuid, integer) to authenticated, service_role;
grant execute on function public.game_table_seat_done(uuid) to authenticated, service_role;
