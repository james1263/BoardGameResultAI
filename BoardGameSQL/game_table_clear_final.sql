-- 取消結束／結束時選「不存分數」：刪掉這桌已存的終局分數（只有管理者）
create or replace function public.game_table_clear_final(p_table uuid)
 returns void
 language plpgsql
 security definer
 set search_path to ''
as $function$
begin
  if not coalesce(public.is_admin(), false) then
    raise exception 'admin only';
  end if;
  delete from public.game_final_scores where table_id = p_table;
end $function$;

revoke all on function public.game_table_clear_final(uuid) from public, anon;
grant execute on function public.game_table_clear_final(uuid) to authenticated;
