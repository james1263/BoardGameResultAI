-- 角色／家族選擇：每一格玩家可以選一個角色（旭日的氏族、羅倫佐的家族…）
-- 角色清單放前端資料檔，資料庫只存代號 role_key（小寫英數與 -，最長 60 字）
-- 同一桌不能有兩格選同一個角色；桌子結束後不能改；「再來一局」不清角色（game_table_reset_play 沒動）

alter table public.game_table_players add column if not exists role_key text;

create unique index if not exists game_table_players_role_uniq
  on public.game_table_players (table_id, role_key)
  where role_key is not null;

create or replace function public.game_table_set_role(p_player uuid, p_role text)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare v_t uuid; v_u uuid; v_closed boolean; v_role text := nullif(btrim(coalesce(p_role, '')), '');
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if not (coalesce(public.is_vip(), false) or coalesce(public.is_admin(), false)) then
    raise exception 'vip only';
  end if;
  select p.table_id, p.user_id, t.closed into v_t, v_u, v_closed
    from public.game_table_players p
    join public.game_tables t on t.id = p.table_id
   where p.id = p_player;
  if v_t is null then raise exception 'player not found'; end if;
  if not coalesce(public.is_admin(), false) and v_u is distinct from auth.uid() then
    raise exception 'not your seat';
  end if;
  if coalesce(v_closed, false) then raise exception 'table closed'; end if;
  if v_role is not null and (char_length(v_role) > 60 or v_role !~ '^[a-z0-9-]+$') then
    raise exception 'bad role';
  end if;
  begin
    update public.game_table_players set role_key = v_role where id = p_player;
  exception when unique_violation then
    raise exception 'role taken';
  end;
  update public.game_tables set updated_at = now() where id = v_t;
end $function$;

revoke all on function public.game_table_set_role(uuid, text) from public;
revoke all on function public.game_table_set_role(uuid, text) from anon;
grant execute on function public.game_table_set_role(uuid, text) to authenticated;
