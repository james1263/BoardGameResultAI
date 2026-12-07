-- game_table_rename_self：成員改「這桌自己那一格」的玩家名（規則 83 第 1 項）
-- 只有登入的 VIP／管理者；只能改 user_id 等於自己帳號的那一格；桌子已結束不能改
-- 只改 name，不動 user_id、sort_order；原本只有管理者能用的 game_table_update_player 不動

create or replace function public.game_table_rename_self(p_player uuid, p_name text)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare v_t uuid; v_u uuid; v_closed boolean;
begin
  if auth.uid() is null or not coalesce(public.is_vip(), false) then
    raise exception 'vip only';
  end if;
  select p.table_id, p.user_id, t.closed into v_t, v_u, v_closed
    from public.game_table_players p
    join public.game_tables t on t.id = p.table_id
   where p.id = p_player;
  if v_t is null then raise exception 'player not found'; end if;
  if v_u is distinct from auth.uid() then raise exception 'not your seat'; end if;
  if coalesce(v_closed, false) then raise exception 'table closed'; end if;
  if char_length(btrim(coalesce(p_name, ''))) not between 1 and 20 then
    raise exception 'bad name';
  end if;
  update public.game_table_players set name = btrim(p_name) where id = p_player;
  update public.game_tables set updated_at = now() where id = v_t;
end $function$;

revoke all on function public.game_table_rename_self(uuid, text) from public;
revoke all on function public.game_table_rename_self(uuid, text) from anon;
grant execute on function public.game_table_rename_self(uuid, text) to authenticated;
