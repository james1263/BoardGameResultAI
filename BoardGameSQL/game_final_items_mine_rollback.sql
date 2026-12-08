-- 還原 get_my_final_scores 成沒有 out_items 的版本（不刪 items 欄位）
drop function if exists public.get_my_final_scores();

create function public.get_my_final_scores()
 returns table(out_id uuid, out_played_on date, out_bgg_name text, out_score numeric, out_rank integer, out_players integer)
 language plpgsql
 stable security definer
 set search_path to ''
as $function$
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
end $function$;

revoke all on function public.get_my_final_scores() from public, anon;
grant execute on function public.get_my_final_scores() to authenticated;
