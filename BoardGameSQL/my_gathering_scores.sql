-- 我的聚會：顯示我在每場聚會、每款遊戲的終局分數（新增函式，不動既有的 get_my_final_scores）
create or replace function public.get_my_gathering_scores()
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
