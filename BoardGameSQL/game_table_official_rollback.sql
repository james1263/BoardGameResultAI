-- 還原 game_table_official.sql：函式換回 8 個參數的舊版；official 欄位保留不刪（刪欄位會丟資料）。

drop function if exists public.game_table_save_setup(uuid, text, boolean, text[], text[], jsonb, jsonb, text[], text[]);

create or replace function public.game_table_save_setup(p_table uuid, p_phase text, p_closed boolean, p_tools text[], p_disabled text[], p_res_rows jsonb, p_score_rows jsonb, p_hold_sets text[])
 returns void
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare v_all text[] := array['resource', 'score', 'dice', 'timer', 'round'];
begin
  if not coalesce(public.is_admin(), false) then raise exception 'admin only'; end if;
  if p_phase not in ('setup', 'play') then raise exception 'bad phase'; end if;
  if not (coalesce(p_tools, '{}') <@ v_all) or not (coalesce(p_disabled, '{}') <@ v_all) then
    raise exception 'bad tools';
  end if;
  if jsonb_typeof(p_res_rows) <> 'array' or jsonb_array_length(p_res_rows) > 30
     or jsonb_typeof(p_score_rows) <> 'array' or jsonb_array_length(p_score_rows) > 30 then
    raise exception 'bad rows';
  end if;
  if coalesce(array_length(p_hold_sets, 1), 0) > 20 then raise exception 'bad sets'; end if;
  update public.game_tables
     set phase = p_phase, closed = coalesce(p_closed, false),
         tools = coalesce(p_tools, '{}'), disabled = coalesce(p_disabled, '{}'),
         res_rows = p_res_rows, score_rows = p_score_rows,
         hold_sets = coalesce(p_hold_sets, '{}'), updated_at = now()
   where id = p_table;
  if not found then raise exception 'table not found'; end if;
end $function$;

revoke all on function public.game_table_save_setup(uuid, text, boolean, text[], text[], jsonb, jsonb, text[]) from public, anon;
grant execute on function public.game_table_save_setup(uuid, text, boolean, text[], text[], jsonb, jsonb, text[]) to authenticated;
