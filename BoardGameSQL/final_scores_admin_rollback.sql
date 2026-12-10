drop function if exists public.admin_delete_final_score(uuid, text);
drop function if exists public.admin_edit_final_score(uuid, numeric, text);
drop function if exists public.my_final_score_set_rank_hidden(uuid, boolean);
drop function if exists public.get_my_gathering_scores();
create function public.get_my_gathering_scores()
 returns table(out_gathering uuid, out_bgg_name text, out_score numeric, out_rank integer, out_players integer, out_items jsonb)
 language plpgsql stable security definer set search_path to ''
as $function$
begin
  if auth.uid() is null then return; end if;
  if not (public.is_vip() or public.is_admin()) then return; end if;
  return query
  select f.gathering_id, f.bgg_name, f.score, f.rank,
         (select count(*)::integer from public.game_final_scores f2 where f2.table_id = f.table_id), f.items
  from public.game_final_scores f
  where f.user_id = auth.uid() and f.gathering_id is not null
  order by f.created_at limit 1000;
end $function$;
-- 欄位 rank_hidden、admin_edited 與 game_final_score_audit 表保留（刪了會丟資料）；要刪再另外下指令
