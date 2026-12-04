-- 終局分數自動存（2026-12-04）。執行前先跑 game_final_scores_verify.sql 最上面的「步驟 0」。
-- 還原用：game_final_scores_rollback.sql

-- 1. 資料表（前端不能直接讀寫，一律走函式）
create table if not exists public.game_final_scores (
  id uuid primary key default gen_random_uuid(),
  gathering_id uuid not null references public.gatherings(id) on delete cascade,
  table_id uuid not null,
  bgg_name text not null,
  played_on date not null,
  player_key text not null,
  user_id uuid references auth.users(id) on delete set null,
  player_name text not null,
  score numeric not null,
  rank integer not null,
  created_at timestamptz not null default now(),
  constraint gfs_unique unique (table_id, player_key),
  constraint gfs_name_len check (char_length(player_name) between 1 and 40),
  constraint gfs_score_range check (score between -1000000 and 1000000)
);
create index if not exists gfs_user_idx on public.game_final_scores (user_id);
create index if not exists gfs_bgg_idx on public.game_final_scores (bgg_name, played_on desc);

alter table public.game_final_scores enable row level security;
revoke all on public.game_final_scores from anon, authenticated;

-- 2. 管理者存分數（同一桌重存＝整桌覆蓋；名次在這裡算，同分同名次）
-- p_scores 格式：[{"k":"玩家格id","uid":"帳號id或null","name":"名稱","s":123}, ...]
create or replace function public.game_table_save_final(p_table uuid, p_bgg text, p_scores jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_gid uuid;
  v_day date;
  v_n integer;
begin
  if not public.is_admin() then
    raise exception 'not allowed';
  end if;
  if p_bgg is null or char_length(p_bgg) not between 1 and 200 then
    raise exception 'bad bgg';
  end if;
  if jsonb_typeof(p_scores) <> 'array' then
    raise exception 'bad scores';
  end if;
  v_n := jsonb_array_length(p_scores);
  if v_n < 1 or v_n > 12 then
    raise exception 'bad player count';
  end if;

  select t.gathering_id into v_gid from public.game_tables t where t.id = p_table;
  if v_gid is null then
    raise exception 'table not found';
  end if;
  select g.gathered_on into v_day from public.gatherings g where g.id = v_gid;
  if v_day is null then
    raise exception 'gathering not found';
  end if;

  delete from public.game_final_scores where table_id = p_table;

  insert into public.game_final_scores
    (gathering_id, table_id, bgg_name, played_on, player_key, user_id, player_name, score, rank)
  select
    v_gid, p_table, p_bgg, v_day, x.k,
    case when x.uid is not null and exists (select 1 from auth.users u where u.id = x.uid)
         then x.uid else null end,
    left(coalesce(nullif(btrim(x.name), ''), '玩家'), 40),
    x.s,
    1 + (select count(*) from jsonb_to_recordset(p_scores) as y(k text, s numeric) where y.s > x.s)
  from jsonb_to_recordset(p_scores) as x(k text, uid uuid, name text, s numeric);
end $$;

-- 3. 我的分數（只有 VIP／管理者，只回傳自己的）
create or replace function public.get_my_final_scores()
returns table (
  out_id uuid, out_played_on date, out_bgg_name text,
  out_score numeric, out_rank integer, out_players integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then return; end if;
  if not (public.is_vip() or public.is_admin()) then return; end if;
  return query
  select f.id, f.played_on, f.bgg_name, f.score, f.rank,
         (select count(*)::integer from public.game_final_scores f2 where f2.table_id = f.table_id)
  from public.game_final_scores f
  where f.user_id = auth.uid()
  order by f.played_on desc, f.created_at desc
  limit 500;
end $$;

-- 4. 歷史分數（統計中心遊戲榜；隱藏暱稱者顯示「匿名玩家」，管理者與本人除外）
create or replace function public.get_game_final_scores(p_bgg text default null)
returns table (
  out_id uuid, out_played_on date, out_bgg_name text, out_name text,
  out_score numeric, out_rank integer, out_players integer, out_me boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_admin boolean := public.is_admin();
begin
  if v_uid is null then return; end if;
  if not (v_admin or public.is_vip()) then return; end if;
  return query
  select f.id, f.played_on, f.bgg_name,
         case when v_admin or f.user_id = v_uid or f.user_id is null
                   or not coalesce(p.hide_in_lists, false)
              then f.player_name else '匿名玩家' end,
         f.score, f.rank,
         (select count(*)::integer from public.game_final_scores f2 where f2.table_id = f.table_id),
         (f.user_id is not null and f.user_id = v_uid)
  from public.game_final_scores f
  left join public.player_profiles p on p.id = f.user_id
  where p_bgg is null or f.bgg_name = p_bgg
  order by f.played_on desc, f.table_id, f.rank
  limit 500;
end $$;

-- 5. 權限：只有登入者
revoke all on function public.game_table_save_final(uuid, text, jsonb) from public, anon;
revoke all on function public.get_my_final_scores() from public, anon;
revoke all on function public.get_game_final_scores(text) from public, anon;
grant execute on function public.game_table_save_final(uuid, text, jsonb) to authenticated;
grant execute on function public.get_my_final_scores() to authenticated;
grant execute on function public.get_game_final_scores(text) to authenticated;

-- 6. 刪帳號：名稱改成「已刪除玩家」（user_id 由外鍵 set null），其餘照線上原樣
create or replace function public.admin_delete_member(p_user uuid)
 returns void
 language plpgsql
 security definer
 set search_path to ''
as $function$
begin
  if not public.is_admin() then
    raise exception 'not allowed';
  end if;
  if p_user = auth.uid() then
    raise exception '不能刪除自己';
  end if;
  if exists (select 1 from public.admin_users where user_id = p_user) then
    raise exception '不能刪除管理者';
  end if;

  delete from public.note_likes
   where note_id in (
     select id from public.game_notes where user_id = p_user
     union
     select id from public.gathering_notes where user_id = p_user
   );

  delete from public.room_timers
   where p_user::text = any (order_user_ids::text[])
      or remaining ? p_user::text
      or updated_by = p_user;

  -- 新增：終局分數去識別化
  update public.game_final_scores set player_name = '已刪除玩家' where user_id = p_user;

  delete from public.game_play_sessions where user_id = p_user;
  delete from public.game_ratings where user_id = p_user;
  delete from public.gathering_attendees where user_id = p_user;
  delete from public.loyalty_redemptions where user_id = p_user;
  delete from public.player_contacts where user_id = p_user;
  delete from public.user_game_status where user_id = p_user;
  delete from public.vip_members where user_id = p_user;
  delete from public.vip_attempts where user_id::text = p_user::text;

  delete from auth.users where id = p_user;
end;
$function$;

-- 7. 預覽面板：best＝我在這款遊戲的最高分（沒有紀錄為 null），其餘照線上原樣
create or replace function public.get_game_room_preview(p_gathering uuid, p_bgg text)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to ''
as $function$
declare
  v_uid uuid := auth.uid();
  v_admin boolean := public.is_admin();
begin
  if v_uid is null then return null; end if;
  if not v_admin and not exists (
    select 1 from public.gathering_attendees a
    where a.gathering_id = p_gathering and a.user_id = v_uid
  ) then
    return null;
  end if;

  return jsonb_build_object(
    'members', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'n', case
                 when v_admin or a.user_id = v_uid or not coalesce(p.hide_in_lists, false)
                   then coalesce(p.nickname, '（未命名）')
                 else '匿名玩家'
               end,
          'plays', coalesce(s.play_count, 0)
        )
        order by a.created_at
      )
      from public.gathering_attendees a
      left join public.player_profiles p on p.id = a.user_id
      left join public.user_game_status s on s.user_id = a.user_id and s.bgg_name = p_bgg
      where a.gathering_id = p_gathering
    ), '[]'::jsonb),
    'best', (
      select max(f.score) from public.game_final_scores f
      where f.user_id = v_uid and f.bgg_name = p_bgg
    )
  );
end $function$;
