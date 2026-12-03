-- 成員協助設定與鎖定 第 1 步：設定草稿表、鎖定表、寫入函式
-- 全是新物件，沒動 game_tables／game_table_players／game_table_values 與任何既有函式。
-- 一場聚會的一款遊戲只有一份草稿（gathering_id + bgg_name）。
-- 讀取：管理者，或「已按加入這款遊戲」的成員。寫入：一律走函式。
-- 鎖定：每個工具（resource／score／dice／timer）一把鎖；超過 15 分鐘沒續鎖視為自動解開；管理者可強制解鎖。

create table if not exists public.game_setup_drafts (
  gathering_id uuid not null references public.gatherings(id) on delete cascade,
  bgg_name text not null check (char_length(bgg_name) between 1 and 120),
  title text not null default '' check (char_length(title) <= 40),
  tools text[] not null default '{resource,score}',
  res_rows jsonb not null default '[]'::jsonb,
  score_rows jsonb not null default '[]'::jsonb,
  dice jsonb not null default '[]'::jsonb,
  players jsonb not null default '[]'::jsonb,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (gathering_id, bgg_name)
);

create table if not exists public.game_setup_locks (
  gathering_id uuid not null,
  bgg_name text not null,
  tool text not null check (tool in ('resource', 'score', 'dice', 'timer')),
  user_id uuid not null references auth.users(id) on delete cascade,
  locked_at timestamptz not null default now(),
  primary key (gathering_id, bgg_name, tool),
  foreign key (gathering_id, bgg_name)
    references public.game_setup_drafts (gathering_id, bgg_name) on delete cascade
);

-- 我能不能看／協助這份草稿：管理者，或已按加入這款遊戲的成員
create or replace function public.game_setup_can_help(p_gathering uuid, p_bgg text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(public.is_admin(), false)
      or exists (
        select 1 from public.game_room_invites i
        where i.gathering_id = p_gathering and i.bgg_name = p_bgg
          and i.user_id = auth.uid() and i.accepted_at is not null
      );
$$;
revoke all on function public.game_setup_can_help(uuid, text) from public, anon;
grant execute on function public.game_setup_can_help(uuid, text) to authenticated;

alter table public.game_setup_drafts enable row level security;
alter table public.game_setup_locks enable row level security;

drop policy if exists "helper read setup draft" on public.game_setup_drafts;
create policy "helper read setup draft" on public.game_setup_drafts
  for select to authenticated using (public.game_setup_can_help(gathering_id, bgg_name));

drop policy if exists "helper read setup locks" on public.game_setup_locks;
create policy "helper read setup locks" on public.game_setup_locks
  for select to authenticated using (public.game_setup_can_help(gathering_id, bgg_name));

revoke all on public.game_setup_drafts, public.game_setup_locks from anon, authenticated;
grant select on public.game_setup_drafts, public.game_setup_locks to authenticated;

alter table public.game_setup_drafts replica identity full;
alter table public.game_setup_locks replica identity full;

do $$
declare t text;
begin
  foreach t in array array['game_setup_drafts', 'game_setup_locks'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- 這把鎖現在是不是別人在用（15 分鐘內有續鎖才算）
create or replace function public.game_setup_locked_by_other(p_gathering uuid, p_bgg text, p_tool text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.game_setup_locks l
    where l.gathering_id = p_gathering and l.bgg_name = p_bgg and l.tool = p_tool
      and l.user_id <> auth.uid()
      and l.locked_at > now() - interval '15 minutes'
  );
$$;
revoke all on function public.game_setup_locked_by_other(uuid, text, text) from public, anon;
grant execute on function public.game_setup_locked_by_other(uuid, text, text) to authenticated;

-- 存草稿。管理者可改全部（包含別人鎖住的，視同強制）；
-- 成員只能改自己「持有鎖」的工具內容（資源→res_rows、計分→score_rows、骰子→dice），
-- 標題、工具勾選、玩家名單只有管理者能改；成員不能新建草稿。
create or replace function public.game_setup_save(
  p_gathering uuid, p_bgg text, p_title text, p_tools text[],
  p_res_rows jsonb, p_score_rows jsonb, p_dice jsonb, p_players jsonb
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_all text[] := array['resource', 'score', 'dice', 'timer'];
  v_admin boolean := coalesce(public.is_admin(), false);
  v_old public.game_setup_drafts%rowtype;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if not public.game_setup_can_help(p_gathering, p_bgg) then raise exception 'not allowed'; end if;
  if not (coalesce(p_tools, '{}') <@ v_all) then raise exception 'bad tools'; end if;
  if jsonb_typeof(p_res_rows) <> 'array' or jsonb_array_length(p_res_rows) > 30
     or jsonb_typeof(p_score_rows) <> 'array' or jsonb_array_length(p_score_rows) > 30
     or jsonb_typeof(p_dice) <> 'array' or jsonb_array_length(p_dice) > 8
     or jsonb_typeof(p_players) <> 'array' or jsonb_array_length(p_players) > 12 then
    raise exception 'bad rows';
  end if;
  if char_length(coalesce(p_title, '')) > 40 then raise exception 'bad title'; end if;

  select * into v_old from public.game_setup_drafts
   where gathering_id = p_gathering and bgg_name = p_bgg;

  if v_admin then
    insert into public.game_setup_drafts
      (gathering_id, bgg_name, title, tools, res_rows, score_rows, dice, players, updated_by)
    values
      (p_gathering, p_bgg, coalesce(p_title, ''), coalesce(p_tools, '{}'),
       p_res_rows, p_score_rows, p_dice, p_players, auth.uid())
    on conflict (gathering_id, bgg_name) do update
      set title = excluded.title, tools = excluded.tools,
          res_rows = excluded.res_rows, score_rows = excluded.score_rows,
          dice = excluded.dice, players = excluded.players,
          updated_by = auth.uid(), updated_at = now();
    return;
  end if;

  if not found then raise exception 'draft not found'; end if;
  -- 成員：內容有變的工具，必須是自己持有的鎖（且在 15 分鐘內）
  if p_res_rows is distinct from v_old.res_rows and not exists (
    select 1 from public.game_setup_locks l
    where l.gathering_id = p_gathering and l.bgg_name = p_bgg and l.tool = 'resource'
      and l.user_id = auth.uid() and l.locked_at > now() - interval '15 minutes'
  ) then raise exception 'resource locked'; end if;
  if p_score_rows is distinct from v_old.score_rows and not exists (
    select 1 from public.game_setup_locks l
    where l.gathering_id = p_gathering and l.bgg_name = p_bgg and l.tool = 'score'
      and l.user_id = auth.uid() and l.locked_at > now() - interval '15 minutes'
  ) then raise exception 'score locked'; end if;
  if p_dice is distinct from v_old.dice and not exists (
    select 1 from public.game_setup_locks l
    where l.gathering_id = p_gathering and l.bgg_name = p_bgg and l.tool = 'dice'
      and l.user_id = auth.uid() and l.locked_at > now() - interval '15 minutes'
  ) then raise exception 'dice locked'; end if;

  update public.game_setup_drafts
     set res_rows = p_res_rows, score_rows = p_score_rows, dice = p_dice,
         updated_by = auth.uid(), updated_at = now()
   where gathering_id = p_gathering and bgg_name = p_bgg;
end $$;

-- 進入設定（上鎖）或續鎖：同一個人重複呼叫就是續鎖；別人 15 分鐘內持有則拒絕。
-- 管理者也要先上鎖才會顯示「設定中」，但不會被別人的鎖擋住（直接接手）。
create or replace function public.game_setup_lock(p_gathering uuid, p_bgg text, p_tool text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if p_tool not in ('resource', 'score', 'dice', 'timer') then raise exception 'bad tool'; end if;
  if not public.game_setup_can_help(p_gathering, p_bgg) then raise exception 'not allowed'; end if;
  if not exists (select 1 from public.game_setup_drafts where gathering_id = p_gathering and bgg_name = p_bgg) then
    raise exception 'draft not found';
  end if;
  if not coalesce(public.is_admin(), false)
     and public.game_setup_locked_by_other(p_gathering, p_bgg, p_tool) then
    raise exception 'locked by other';
  end if;
  insert into public.game_setup_locks (gathering_id, bgg_name, tool, user_id, locked_at)
  values (p_gathering, p_bgg, p_tool, auth.uid(), now())
  on conflict (gathering_id, bgg_name, tool)
  do update set user_id = auth.uid(), locked_at = now();
end $$;

-- 退出設定（解鎖）：自己的鎖自己解；管理者可以解任何人的鎖（強制解鎖）
create or replace function public.game_setup_unlock(p_gathering uuid, p_bgg text, p_tool text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if coalesce(public.is_admin(), false) then
    delete from public.game_setup_locks
     where gathering_id = p_gathering and bgg_name = p_bgg and tool = p_tool;
  else
    delete from public.game_setup_locks
     where gathering_id = p_gathering and bgg_name = p_bgg and tool = p_tool and user_id = auth.uid();
  end if;
end $$;

-- 刪草稿（開始這桌之後，或管理者放棄設定）；鎖跟著 cascade 刪
create or replace function public.game_setup_delete(p_gathering uuid, p_bgg text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not coalesce(public.is_admin(), false) then raise exception 'admin only'; end if;
  delete from public.game_setup_drafts where gathering_id = p_gathering and bgg_name = p_bgg;
end $$;

do $$
declare r record;
begin
  for r in
    select p.oid::regprocedure as sig
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in (
      'game_setup_save', 'game_setup_lock', 'game_setup_unlock', 'game_setup_delete'
    )
  loop
    execute format('revoke all on function %s from public, anon', r.sig);
    execute format('grant execute on function %s to authenticated', r.sig);
  end loop;
end $$;
