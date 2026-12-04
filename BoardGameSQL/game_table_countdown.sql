-- 遊戲桌「倒數 N 回合」：管理者設定回合數，每按一次箭頭 -1，歸 0 時記下 final_at，所有手機（Realtime）跳出終局記分板
-- rounds_left：null＝沒有倒數；0～99。final_at：終局時間，null＝還沒到終局。
alter table public.game_tables add column if not exists rounds_left integer;
alter table public.game_tables add column if not exists final_at timestamptz;
alter table public.game_tables drop constraint if exists game_tables_rounds_left_check;
alter table public.game_tables add constraint game_tables_rounds_left_check
  check (rounds_left is null or (rounds_left >= 0 and rounds_left <= 99));

-- 設定回合數：p_rounds 為 null＝取消倒數；0＝馬上終局；其他＝重新開始倒數（清掉 final_at）
create or replace function public.game_table_set_rounds(p_table uuid, p_rounds integer)
 returns void
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  if not coalesce(public.is_admin(), false) then raise exception 'admin only'; end if;
  if p_rounds is not null and (p_rounds < 0 or p_rounds > 99) then raise exception 'bad rounds'; end if;
  if exists (select 1 from public.game_tables where id = p_table and closed) then raise exception 'table closed'; end if;
  update public.game_tables
     set rounds_left = p_rounds,
         final_at = case when p_rounds = 0 then now() else null end,
         updated_at = now()
   where id = p_table;
  if not found then raise exception 'table not found'; end if;
end $function$;

-- 按一次箭頭：回合數 -1；減到 0 就記下 final_at。回傳減完之後的回合數
create or replace function public.game_table_next_round(p_table uuid)
 returns integer
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare v integer;
begin
  if not coalesce(public.is_admin(), false) then raise exception 'admin only'; end if;
  select rounds_left into v from public.game_tables where id = p_table and not closed for update;
  if not found then raise exception 'table not found'; end if;
  if v is null then raise exception 'no countdown'; end if;
  if v = 0 then return 0; end if;
  v := v - 1;
  update public.game_tables
     set rounds_left = v, final_at = case when v = 0 then now() else null end, updated_at = now()
   where id = p_table;
  return v;
end $function$;

grant execute on function public.game_table_set_rounds(uuid, integer) to authenticated;
grant execute on function public.game_table_next_round(uuid) to authenticated;
