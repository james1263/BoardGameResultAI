-- 官方工具（規則 147）：game_tables 新增 official 欄位，記錄這桌套用了哪些官方工具。
-- 值只能是 resource / score / dice。game_table_save_setup 多一個 p_official（預設 null＝不動）。
-- 在 Supabase SQL 編輯器一次執行整份。

alter table public.game_tables
  add column if not exists official text[] not null default '{}';

-- 參數清單變了，不能 create or replace，先 drop 舊版（8 個參數）再建新版（9 個參數）
drop function if exists public.game_table_save_setup(uuid, text, boolean, text[], text[], jsonb, jsonb, text[]);

create or replace function public.game_table_save_setup(
  p_table uuid, p_phase text, p_closed boolean, p_tools text[], p_disabled text[],
  p_res_rows jsonb, p_score_rows jsonb, p_hold_sets text[],
  p_official text[] default null
)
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
  if p_official is not null
     and not (p_official <@ array['resource', 'score', 'dice']) then
    raise exception 'bad official';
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
         hold_sets = coalesce(p_hold_sets, '{}'),
         official = coalesce(p_official, official),
         updated_at = now()
   where id = p_table;
  if not found then raise exception 'table not found'; end if;
end $function$;

-- 只給登入者執行，匿名不行
revoke all on function public.game_table_save_setup(uuid, text, boolean, text[], text[], jsonb, jsonb, text[], text[]) from public, anon;
grant execute on function public.game_table_save_setup(uuid, text, boolean, text[], text[], jsonb, jsonb, text[], text[]) to authenticated;
