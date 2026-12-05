-- 每款遊戲一份的「預設工具」。貼到 Supabase SQL Editor 執行一次。
create table public.game_tool_defaults (
  bgg_name   text primary key check (char_length(bgg_name) between 1 and 200),
  tools      text[] not null default '{}'
             check (tools <@ array['resource','score','dice','timer','round']::text[]),
  res_rows   jsonb not null default '[]'::jsonb
             check (jsonb_typeof(res_rows) = 'array' and jsonb_array_length(res_rows) <= 30),
  score_rows jsonb not null default '[]'::jsonb
             check (jsonb_typeof(score_rows) = 'array' and jsonb_array_length(score_rows) <= 30),
  dice       jsonb not null default '[]'::jsonb
             check (jsonb_typeof(dice) = 'array' and jsonb_array_length(dice) <= 8),
  updated_by uuid default auth.uid() references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

alter table public.game_tool_defaults enable row level security;
revoke all on public.game_tool_defaults from anon, authenticated;
grant select, insert, update, delete on public.game_tool_defaults to authenticated;

-- 只有管理者能讀寫
create policy "game tool defaults admin" on public.game_tool_defaults
  for all to authenticated
  using (coalesce(public.is_admin(), false))
  with check (coalesce(public.is_admin(), false));

-- 驗證：應該只有一列，rls = true、policies = 1、anon_can_read = false
select c.relrowsecurity as rls,
       (select count(*) from pg_policies where schemaname = 'public' and tablename = 'game_tool_defaults') as policies,
       has_table_privilege('anon', 'public.game_tool_defaults', 'select') as anon_can_read
  from pg_class c
 where c.oid = 'public.game_tool_defaults'::regclass;
