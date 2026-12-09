-- 小工具房間自動入座（規則 178 ④）：房主建房＝第 1 格，掃碼的 VIP 依序自動拿下一格，上限 8。
-- 取代規則 68 的「選玩家 N」：tool_room_claim_seat 刪除；tool_room_create、tool_room_join、tool_room_info 換簽章。
-- 離開的人格子保留（left_at），房主可移除；名字存在座位上（暱稱、可自己改）。
-- 還原：tool_room_auto_seat_rollback.sql；驗證：tool_room_auto_seat_verify.sql。
-- 順序：先跑這支 SQL，馬上 push 前端（舊前端呼叫舊簽章會報錯）；沒關的舊房間 2 天內會被清掉。

-- 1. 表
alter table public.tool_room_seats add column if not exists name text not null default '';
alter table public.tool_room_seats add column if not exists left_at timestamptz;

do $$
declare c text;
begin
  select conname into c from pg_constraint
   where conrelid = 'public.tool_rooms'::regclass and contype = 'c'
     and pg_get_constraintdef(oid) like '%player_count%';
  if c is not null then execute format('alter table public.tool_rooms drop constraint %I', c); end if;
  alter table public.tool_rooms add constraint tool_rooms_player_count_check check (player_count between 1 and 15);
end $$;

-- 舊房間補房主座位（第 0 格沒人坐、房主也沒座位才補）
insert into public.tool_room_seats (room_id, seat, user_id)
select r.id, 0, r.owner from public.tool_rooms r
where not r.closed
  and not exists (select 1 from public.tool_room_seats s where s.room_id = r.id and s.seat = 0)
  and not exists (select 1 from public.tool_room_seats s where s.room_id = r.id and s.user_id = r.owner);

-- 2. 讀取權限：房主或「沒離開」的入座者
create or replace function public.tool_room_can_read(p_room uuid)
 returns boolean
 language sql
 stable security definer
 set search_path to ''
as $function$
  select exists (select 1 from public.tool_rooms r where r.id = p_room and r.owner = (select auth.uid()))
      or exists (select 1 from public.tool_room_seats s where s.room_id = p_room and s.user_id = (select auth.uid()) and s.left_at is null);
$function$;

-- 3. 建房：只給標題與房主暱稱；房主自動占第 1 格；一開始 1 人（單機）
drop function if exists public.tool_room_create(text, jsonb);
create or replace function public.tool_room_create(p_title text, p_name text)
 returns table(out_room uuid, out_token text)
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  v_uid uuid := auth.uid();
  v_token text;
  v_id uuid;
begin
  if v_uid is null then raise exception 'not logged in'; end if;
  if not public.is_vip() then raise exception 'not vip'; end if;
  delete from public.tool_rooms where created_at < now() - interval '2 days';
  if (select count(*) from public.tool_rooms where owner = v_uid and not closed) >= 10 then
    raise exception 'too many rooms';
  end if;
  v_token := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  insert into public.tool_rooms (owner, token, title, names, player_count)
  values (v_uid, v_token, left(coalesce(p_title, ''), 40), '[]'::jsonb, 1)
  returning id into v_id;
  insert into public.tool_room_seats (room_id, seat, user_id, name)
  values (v_id, 0, v_uid, left(btrim(coalesce(p_name, '')), 20));
  return query select v_id, v_token;
end;
$function$;

-- 4. 掃碼加入＋自動入座（一次完成，取代 tool_room_join 與 tool_room_claim_seat）
drop function if exists public.tool_room_join(text);
create or replace function public.tool_room_join(p_token text, p_name text)
 returns table(out_status text, out_room uuid, out_seat integer)
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  v_uid uuid := auth.uid();
  r public.tool_rooms%rowtype;
  v_seat integer;
  v_left timestamptz;
  v_has boolean;
begin
  if v_uid is null then
    return query select 'not_logged_in'::text, null::uuid, null::integer;
    return;
  end if;
  select * into r from public.tool_rooms t where t.token = btrim(coalesce(p_token, '')) for update;
  if not found then
    return query select 'invalid'::text, null::uuid, null::integer;
    return;
  end if;
  if not public.is_vip() then
    return query select 'not_vip'::text, r.id, null::integer;
    return;
  end if;
  select s.seat, s.left_at, true into v_seat, v_left, v_has
    from public.tool_room_seats s where s.room_id = r.id and s.user_id = v_uid;
  if r.owner = v_uid then
    return query select 'owner'::text, r.id, v_seat;
    return;
  end if;
  if r.closed then
    return query select 'closed'::text, r.id, null::integer;
    return;
  end if;
  if coalesce(v_has, false) then
    if v_left is not null then
      update public.tool_room_seats s set left_at = null where s.room_id = r.id and s.user_id = v_uid;
    end if;
    return query select 'already'::text, r.id, v_seat;
    return;
  end if;
  if now() > r.join_until then
    return query select 'ended'::text, r.id, null::integer;
    return;
  end if;
  select min(g) into v_seat from generate_series(0, 7) g
   where not exists (select 1 from public.tool_room_seats s where s.room_id = r.id and s.seat = g);
  if v_seat is null then
    return query select 'full'::text, r.id, null::integer;
    return;
  end if;
  insert into public.tool_room_seats (room_id, seat, user_id, name)
  values (r.id, v_seat, v_uid, left(btrim(coalesce(p_name, '')), 20));
  update public.tool_rooms set player_count = greatest(player_count, v_seat + 1), updated_at = now() where id = r.id;
  return query select 'ok'::text, r.id, v_seat;
end;
$function$;

-- 5. 離開：座位保留、標記 left_at（房主不能離開自己的房間）
create or replace function public.tool_room_release_seat(p_room uuid)
 returns boolean
 language plpgsql
 security definer
 set search_path to ''
as $function$
begin
  if auth.uid() is null then raise exception 'not logged in'; end if;
  update public.tool_room_seats s set left_at = now()
   where s.room_id = p_room and s.user_id = auth.uid()
     and not exists (select 1 from public.tool_rooms r where r.id = p_room and r.owner = auth.uid());
  return true;
end;
$function$;

-- 6. 改自己這一格的名字（房主也是自己那格）
create or replace function public.tool_room_rename_seat(p_room uuid, p_name text)
 returns boolean
 language plpgsql
 security definer
 set search_path to ''
as $function$
begin
  if auth.uid() is null then raise exception 'not logged in'; end if;
  update public.tool_room_seats s set name = left(btrim(coalesce(p_name, '')), 20)
   where s.room_id = p_room and s.user_id = auth.uid() and s.left_at is null;
  return found;
end;
$function$;

-- 7. 房主移除某一格（不能移除自己那格）；順手刪那格的數字，並重算人數
create or replace function public.tool_room_remove_seat(p_room uuid, p_seat integer)
 returns boolean
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'not logged in'; end if;
  if not exists (select 1 from public.tool_rooms r where r.id = p_room and r.owner = v_uid) then
    raise exception 'not allowed';
  end if;
  delete from public.tool_room_seats s where s.room_id = p_room and s.seat = p_seat and s.user_id <> v_uid;
  if not found then return false; end if;
  delete from public.tool_room_values v where v.room_id = p_room and v.seat = p_seat;
  update public.tool_rooms set
    player_count = greatest(1, coalesce((select max(s.seat) + 1 from public.tool_room_seats s where s.room_id = p_room), 1)),
    updated_at = now()
   where id = p_room;
  return true;
end;
$function$;

-- 8. 入座頁資料：名字依座位、已入座（沒離開）、已離開
drop function if exists public.tool_room_info(uuid);
create or replace function public.tool_room_info(p_room uuid)
 returns table(out_title text, out_names jsonb, out_count integer, out_taken jsonb, out_left jsonb,
               out_my_seat integer, out_open boolean, out_closed boolean, out_is_owner boolean, out_config jsonb)
 language plpgsql
 stable security definer
 set search_path to ''
as $function$
declare
  v_uid uuid := auth.uid();
  r public.tool_rooms%rowtype;
begin
  if v_uid is null or not public.is_vip() then raise exception 'not vip'; end if;
  select * into r from public.tool_rooms t where t.id = p_room;
  if not found then raise exception 'no room'; end if;
  return query
  select r.title,
         coalesce((select jsonb_agg(coalesce(
                     (select s.name from public.tool_room_seats s where s.room_id = r.id and s.seat = g), '') order by g)
                   from generate_series(0, r.player_count - 1) g), '[]'::jsonb),
         r.player_count,
         coalesce((select jsonb_agg(s.seat order by s.seat) from public.tool_room_seats s where s.room_id = r.id and s.left_at is null), '[]'::jsonb),
         coalesce((select jsonb_agg(s.seat order by s.seat) from public.tool_room_seats s where s.room_id = r.id and s.left_at is not null), '[]'::jsonb),
         (select s.seat from public.tool_room_seats s where s.room_id = r.id and s.user_id = v_uid and s.left_at is null),
         (not r.closed and now() <= r.join_until),
         r.closed,
         (r.owner = v_uid),
         r.config;
end;
$function$;

-- 9. 改數字、擲骰：離開的人不能再寫
create or replace function public.tool_room_set_value(p_room uuid, p_seat integer, p_tool text, p_row text, p_value numeric)
 returns boolean
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  v_uid uuid := auth.uid();
  r public.tool_rooms%rowtype;
begin
  if v_uid is null then raise exception 'not logged in'; end if;
  select * into r from public.tool_rooms t where t.id = p_room;
  if not found then raise exception 'no room'; end if;
  if r.closed then raise exception 'closed'; end if;
  if p_seat < 0 or p_seat >= r.player_count then raise exception 'bad seat'; end if;
  if r.owner <> v_uid and not exists (
    select 1 from public.tool_room_seats s where s.room_id = p_room and s.seat = p_seat and s.user_id = v_uid and s.left_at is null
  ) then
    raise exception 'not allowed';
  end if;
  if length(coalesce(p_tool, '')) = 0 or length(p_tool) > 20 or length(coalesce(p_row, '')) = 0 or length(p_row) > 60 then
    raise exception 'bad key';
  end if;
  if p_value is null or abs(p_value) > 1000000 then raise exception 'bad value'; end if;
  insert into public.tool_room_values (room_id, seat, tool_key, row_key, value, updated_by, updated_at)
  values (p_room, p_seat, p_tool, p_row, p_value, v_uid, now())
  on conflict (room_id, seat, tool_key, row_key)
  do update set value = excluded.value, updated_by = excluded.updated_by, updated_at = now();
  update public.tool_rooms set updated_at = now() where id = p_room;
  return true;
end;
$function$;

create or replace function public.tool_room_roll(p_room uuid, p_who text, p_parts jsonb)
 returns boolean
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  v_uid uuid := auth.uid();
  r public.tool_rooms%rowtype;
begin
  if v_uid is null then raise exception 'not logged in'; end if;
  select * into r from public.tool_rooms t where t.id = p_room;
  if not found then raise exception 'no room'; end if;
  if r.closed then raise exception 'closed'; end if;
  if r.owner <> v_uid and not exists (
    select 1 from public.tool_room_seats s where s.room_id = p_room and s.user_id = v_uid and s.left_at is null
  ) then
    raise exception 'not allowed';
  end if;
  if p_parts is null or jsonb_typeof(p_parts) <> 'array' or jsonb_array_length(p_parts) > 50 then
    raise exception 'bad parts';
  end if;
  insert into public.tool_room_dice (room_id, user_id, who, parts)
  values (p_room, v_uid, left(coalesce(p_who, ''), 20), p_parts);
  delete from public.tool_room_dice d
  where d.room_id = p_room
    and d.id in (
      select x.id from public.tool_room_dice x where x.room_id = p_room
      order by x.created_at desc offset 20
    );
  return true;
end;
$function$;

-- 10. 選座函式作廢
drop function if exists public.tool_room_claim_seat(uuid, integer);

-- 11. 權限
revoke all on function public.tool_room_create(text, text) from public, anon;
revoke all on function public.tool_room_join(text, text) from public, anon;
revoke all on function public.tool_room_rename_seat(uuid, text) from public, anon;
revoke all on function public.tool_room_remove_seat(uuid, integer) from public, anon;
revoke all on function public.tool_room_info(uuid) from public, anon;
grant execute on function public.tool_room_create(text, text) to authenticated;
grant execute on function public.tool_room_join(text, text) to authenticated;
grant execute on function public.tool_room_rename_seat(uuid, text) to authenticated;
grant execute on function public.tool_room_remove_seat(uuid, integer) to authenticated;
grant execute on function public.tool_room_info(uuid) to authenticated;
