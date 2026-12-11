-- 規則 208 第①批：開桌流程（擴充、順位、起始能力）所需欄位與函式
-- 一次執行整段。還原用 game_table_start_flow_rollback.sql，驗證用 game_table_start_flow_verify.sql

alter table public.game_tables
  add column if not exists expansions text[] not null default '{}',
  add column if not exists start_done boolean not null default true;

-- 管理者設定這桌勾選的擴充
create or replace function public.game_table_set_expansions(
  p_table public.game_tables.id%type,
  p_expansions text[]
) returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'not admin';
  end if;
  update public.game_tables
     set expansions = coalesce(p_expansions, '{}'),
         updated_at = now()
   where id = p_table;
end;
$$;

-- 管理者標記開桌流程是否完成（false＝還在問擴充／順位／起始能力，true＝已完成）
create or replace function public.game_table_set_start_done(
  p_table public.game_tables.id%type,
  p_done boolean
) returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'not admin';
  end if;
  update public.game_tables
     set start_done = coalesce(p_done, true),
         updated_at = now()
   where id = p_table;
end;
$$;

revoke all on function public.game_table_set_expansions(public.game_tables.id%type, text[]) from public, anon;
revoke all on function public.game_table_set_start_done(public.game_tables.id%type, boolean) from public, anon;
grant execute on function public.game_table_set_expansions(public.game_tables.id%type, text[]) to authenticated;
grant execute on function public.game_table_set_start_done(public.game_tables.id%type, boolean) to authenticated;
