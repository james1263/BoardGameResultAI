-- game_table_save_final：這桌若有管理員改過的分數，拒絕重存（避免改分被蓋掉）
-- 只在「delete from public.game_final_scores where table_id = p_table;」（正式場那一行）前面加一段
create or replace function public.game_table_save_final(p_table uuid, p_bgg text, p_scores jsonb)
 returns void language plpgsql security definer set search_path to ''
as $function$
declare
  v_gid uuid; v_day date; v_n integer; v_title text;
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  if p_bgg is null or char_length(p_bgg) not between 1 and 200 then raise exception 'bad bgg'; end if;
  if jsonb_typeof(p_scores) <> 'array' then raise exception 'bad scores'; end if;
  v_n := jsonb_array_length(p_scores);
  if v_n < 1 or v_n > 12 then raise exception 'bad player count'; end if;
  if exists (
    select 1 from jsonb_to_recordset(p_scores) as z(items jsonb)
    where z.items is not null
      and (jsonb_typeof(z.items) <> 'array' or jsonb_array_length(z.items) > 60 or char_length(z.items::text) > 8000)
  ) then raise exception 'bad items'; end if;

  select t.gathering_id into v_gid from public.game_tables t where t.id = p_table;
  if v_gid is null then raise exception 'table not found'; end if;
  select g.gathered_on, g.title into v_day, v_title from public.gatherings g where g.id = v_gid;
  if v_day is null then raise exception 'gathering not found'; end if;

  if btrim(coalesce(v_title, '')) like '測試%' then
    delete from public.game_final_scores where table_id = p_table;
    return;
  end if;

  if exists (select 1 from public.game_final_scores where table_id = p_table and admin_edited) then
    raise exception 'admin edited';
  end if;

  delete from public.game_final_scores where table_id = p_table;

  insert into public.game_final_scores
    (gathering_id, table_id, bgg_name, played_on, player_key, user_id, player_name, score, rank, items)
  select
    v_gid, p_table, p_bgg, v_day, x.k,
    case when x.uid is not null and exists (select 1 from auth.users u where u.id = x.uid) then x.uid else null end,
    left(coalesce(nullif(btrim(x.name), ''), '玩家'), 40),
    x.s,
    1 + (select count(*) from jsonb_to_recordset(p_scores) as y(k text, s numeric) where y.s > x.s),
    x.items
  from jsonb_to_recordset(p_scores) as x(k text, uid uuid, name text, s numeric, items jsonb);
end $function$;
