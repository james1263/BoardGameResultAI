-- 還原 game_final_items.sql：函式回到沒有 items 的版本（欄位保留不刪，避免丟資料）
create or replace function public.game_table_save_final(p_table uuid, p_bgg text, p_scores jsonb)
 returns void
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  v_gid uuid;
  v_day date;
  v_n integer;
  v_title text;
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
  select g.gathered_on, g.title into v_day, v_title from public.gatherings g where g.id = v_gid;
  if v_day is null then
    raise exception 'gathering not found';
  end if;

  if btrim(coalesce(v_title, '')) like '測試%' then
    delete from public.game_final_scores where table_id = p_table;
    return;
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
end $function$;

drop function if exists public.get_my_gathering_scores();
create function public.get_my_gathering_scores()
 returns table(out_gathering uuid, out_bgg_name text, out_score numeric, out_rank integer, out_players integer)
 language plpgsql
 stable security definer
 set search_path to ''
as $function$
begin
  if auth.uid() is null then return; end if;
  if not (public.is_vip() or public.is_admin()) then return; end if;
  return query
  select f.gathering_id, f.bgg_name, f.score, f.rank,
         (select count(*)::integer from public.game_final_scores f2 where f2.table_id = f.table_id)
  from public.game_final_scores f
  where f.user_id = auth.uid()
    and f.gathering_id is not null
  order by f.created_at
  limit 1000;
end $function$;
revoke all on function public.get_my_gathering_scores() from public, anon;
grant execute on function public.get_my_gathering_scores() to authenticated;

drop function if exists public.get_game_final_scores(text);
create function public.get_game_final_scores(p_bgg text default null::text)
 returns table(out_id uuid, out_played_on date, out_bgg_name text, out_name text, out_score numeric, out_rank integer, out_players integer, out_me boolean)
 language plpgsql
 stable security definer
 set search_path to ''
as $function$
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
end $function$;
revoke all on function public.get_game_final_scores(text) from public, anon;
grant execute on function public.get_game_final_scores(text) to authenticated;
