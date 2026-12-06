-- 小工具房間（規則 64）：建房後分享連結／QR Code，掃的人選「玩家 N」入座，只能改自己那位的數字。
-- 全部只能透過函式寫入；表只開 select（且受 RLS 限制：房主或已入座的人才讀得到）。
-- 還原用 tool_rooms_rollback.sql，驗證用 tool_rooms_verify.sql。

create table if not exists public.tool_rooms (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null,
  token text not null unique,
  title text not null default '',
  names jsonb not null default '[]'::jsonb,
  player_count integer not null check (player_count between 2 and 15),
  join_until timestamptz not null default (now() + interval '30 minutes'),
  closed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.tool_room_seats (
  room_id uuid not null references public.tool_rooms(id) on delete cascade,
  seat integer not null check (seat >= 0 and seat < 15),
  user_id uuid not null,
  joined_at timestamptz not null default now(),
  primary key (room_id, seat),
  unique (room_id, user_id)
);

create table if not exists public.tool_room_values (
  room_id uuid not null references public.tool_rooms(id) on delete cascade,
  seat integer not null check (seat >= 0 and seat < 15),
  tool_key text not null,
  row_key text not null,
  value numeric not null default 0,
  updated_by uuid,
  updated_at timestamptz not null default now(),
  primary key (room_id, seat, tool_key, row_key)
);

create table if not exists public.tool_room_dice (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.tool_rooms(id) on delete cascade,
  user_id uuid not null,
  who text not null default '',
  parts jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists tool_rooms_owner_idx on public.tool_rooms (owner);
create index if not exists tool_room_dice_room_idx on public.tool_room_dice (room_id, created_at desc);

-- 讀取權限：房主或已入座的人
create or replace function public.tool_room_can_read(p_room uuid)
 returns boolean
 language sql
 stable security definer
 set search_path to ''
as $function$
  select exists (select 1 from public.tool_rooms r where r.id = p_room and r.owner = (select auth.uid()))
      or exists (select 1 from public.tool_room_seats s where s.room_id = p_room and s.user_id = (select auth.uid()));
$function$;

alter table public.tool_rooms enable row level security;
alter table public.tool_room_seats enable row level security;
alter table public.tool_room_values enable row level security;
alter table public.tool_room_dice enable row level security;

drop policy if exists tool_rooms_read on public.tool_rooms;
create policy tool_rooms_read on public.tool_rooms for select to authenticated
  using (owner = (select auth.uid()) or public.tool_room_can_read(id));
drop policy if exists tool_room_seats_read on public.tool_room_seats;
create policy tool_room_seats_read on public.tool_room_seats for select to authenticated
  using (public.tool_room_can_read(room_id));
drop policy if exists tool_room_values_read on public.tool_room_values;
create policy tool_room_values_read on public.tool_room_values for select to authenticated
  using (public.tool_room_can_read(room_id));
drop policy if exists tool_room_dice_read on public.tool_room_dice;
create policy tool_room_dice_read on public.tool_room_dice for select to authenticated
  using (public.tool_room_can_read(room_id));

revoke all on public.tool_rooms, public.tool_room_seats, public.tool_room_values, public.tool_room_dice from anon, authenticated;
grant select on public.tool_rooms, public.tool_room_seats, public.tool_room_values, public.tool_room_dice to authenticated;

-- 建房：只有 VIP／管理者；玩家 2～15 人；每人最多 10 間進行中；順手清掉 2 天前的舊房
create or replace function public.tool_room_create(p_title text, p_names jsonb)
 returns table(out_room uuid, out_token text)
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  v_uid uuid := auth.uid();
  v_n integer;
  v_token text;
  v_id uuid;
begin
  if v_uid is null then raise exception 'not logged in'; end if;
  if not public.is_vip() then raise exception 'not vip'; end if;
  if p_names is null or jsonb_typeof(p_names) <> 'array' then raise exception 'bad names'; end if;
  v_n := jsonb_array_length(p_names);
  if v_n < 2 or v_n > 15 then raise exception 'bad player count'; end if;
  delete from public.tool_rooms where created_at < now() - interval '2 days';
  if (select count(*) from public.tool_rooms where owner = v_uid and not closed) >= 10 then
    raise exception 'too many rooms';
  end if;
  v_token := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  insert into public.tool_rooms (owner, token, title, names, player_count)
  values (v_uid, v_token, left(coalesce(p_title, ''), 40), p_names, v_n)
  returning id into v_id;
  return query select v_id, v_token;
end;
$function$;

-- 掃連結：回狀態與房間 id（入座另外用 tool_room_claim_seat）
create or replace function public.tool_room_join(p_token text)
 returns table(out_status text, out_room uuid)
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  v_uid uuid := auth.uid();
  r public.tool_rooms%rowtype;
begin
  if v_uid is null then
    return query select 'not_logged_in'::text, null::uuid;
    return;
  end if;
  select * into r from public.tool_rooms t where t.token = btrim(coalesce(p_token, ''));
  if not found then
    return query select 'invalid'::text, null::uuid;
    return;
  end if;
  if not public.is_vip() then
    return query select 'not_vip'::text, r.id;
    return;
  end if;
  if r.owner = v_uid then
    return query select 'owner'::text, r.id;
    return;
  end if;
  if exists (select 1 from public.tool_room_seats s where s.room_id = r.id and s.user_id = v_uid) then
    return query select 'already'::text, r.id;
    return;
  end if;
  if r.closed then
    return query select 'closed'::text, r.id;
    return;
  end if;
  if now() > r.join_until then
    return query select 'ended'::text, r.id;
    return;
  end if;
  return query select 'ok'::text, r.id;
end;
$function$;

-- 入座頁要顯示的資料：名字、人數、已被選走的座位、我坐哪（VIP 才能看）
create or replace function public.tool_room_info(p_room uuid)
 returns table(out_title text, out_names jsonb, out_count integer, out_taken jsonb, out_my_seat integer,
               out_open boolean, out_closed boolean, out_is_owner boolean)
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
  select r.title, r.names, r.player_count,
         coalesce((select jsonb_agg(s.seat order by s.seat) from public.tool_room_seats s where s.room_id = r.id), '[]'::jsonb),
         (select s.seat from public.tool_room_seats s where s.room_id = r.id and s.user_id = v_uid),
         (not r.closed and now() <= r.join_until),
         r.closed,
         (r.owner = v_uid);
end;
$function$;

-- 選／換玩家 N：被別人選走回 taken；連結過期後新的人不能加入，已入座的人仍可換
create or replace function public.tool_room_claim_seat(p_room uuid, p_seat integer)
 returns text
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  v_uid uuid := auth.uid();
  r public.tool_rooms%rowtype;
  v_has boolean;
begin
  if v_uid is null then return 'not_logged_in'; end if;
  if not public.is_vip() then return 'not_vip'; end if;
  select * into r from public.tool_rooms t where t.id = p_room;
  if not found then return 'no_room'; end if;
  if r.closed then return 'closed'; end if;
  if p_seat < 0 or p_seat >= r.player_count then return 'bad_seat'; end if;
  v_has := exists (select 1 from public.tool_room_seats s where s.room_id = p_room and s.user_id = v_uid);
  if not v_has and now() > r.join_until then return 'ended'; end if;
  if exists (select 1 from public.tool_room_seats s where s.room_id = p_room and s.seat = p_seat and s.user_id <> v_uid) then
    return 'taken';
  end if;
  begin
    delete from public.tool_room_seats s where s.room_id = p_room and s.user_id = v_uid;
    insert into public.tool_room_seats (room_id, seat, user_id) values (p_room, p_seat, v_uid);
  exception when unique_violation then
    return 'taken';
  end;
  return 'ok';
end;
$function$;

create or replace function public.tool_room_release_seat(p_room uuid)
 returns boolean
 language plpgsql
 security definer
 set search_path to ''
as $function$
begin
  if auth.uid() is null then raise exception 'not logged in'; end if;
  delete from public.tool_room_seats s where s.room_id = p_room and s.user_id = auth.uid();
  return true;
end;
$function$;

-- 改數字：只能改自己那位；房主可改全部。tool_key 例如 res／score，row_key 是列 id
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
    select 1 from public.tool_room_seats s where s.room_id = p_room and s.seat = p_seat and s.user_id = v_uid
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

-- 擲骰：房主或已入座的人；只留最近 20 筆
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
    select 1 from public.tool_room_seats s where s.room_id = p_room and s.user_id = v_uid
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

create or replace function public.tool_room_close(p_room uuid)
 returns boolean
 language plpgsql
 security definer
 set search_path to ''
as $function$
begin
  if auth.uid() is null then raise exception 'not logged in'; end if;
  update public.tool_rooms set closed = true, updated_at = now() where id = p_room and owner = auth.uid();
  return found;
end;
$function$;

-- 函式只給登入者
revoke all on function public.tool_room_can_read(uuid) from public, anon;
revoke all on function public.tool_room_create(text, jsonb) from public, anon;
revoke all on function public.tool_room_join(text) from public, anon;
revoke all on function public.tool_room_info(uuid) from public, anon;
revoke all on function public.tool_room_claim_seat(uuid, integer) from public, anon;
revoke all on function public.tool_room_release_seat(uuid) from public, anon;
revoke all on function public.tool_room_set_value(uuid, integer, text, text, numeric) from public, anon;
revoke all on function public.tool_room_roll(uuid, text, jsonb) from public, anon;
revoke all on function public.tool_room_close(uuid) from public, anon;
grant execute on function public.tool_room_can_read(uuid) to authenticated;
grant execute on function public.tool_room_create(text, jsonb) to authenticated;
grant execute on function public.tool_room_join(text) to authenticated;
grant execute on function public.tool_room_info(uuid) to authenticated;
grant execute on function public.tool_room_claim_seat(uuid, integer) to authenticated;
grant execute on function public.tool_room_release_seat(uuid) to authenticated;
grant execute on function public.tool_room_set_value(uuid, integer, text, text, numeric) to authenticated;
grant execute on function public.tool_room_roll(uuid, text, jsonb) to authenticated;
grant execute on function public.tool_room_close(uuid) to authenticated;

-- Realtime：只開入座、數字、骰子三張
do $$
begin
  begin alter publication supabase_realtime add table public.tool_room_seats; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.tool_room_values; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.tool_room_dice; exception when duplicate_object then null; end;
end $$;
