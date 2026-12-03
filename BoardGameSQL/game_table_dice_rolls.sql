-- 骰子結果同步：每桌只留最近 5 筆擲骰結果，本桌玩家（綁定帳號）或管理者可寫，出席者可看

create table if not exists public.game_table_dice_rolls (
  id uuid primary key default gen_random_uuid(),
  table_id uuid not null references public.game_tables(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  who text not null check (char_length(who) between 1 and 20),
  parts jsonb not null,
  created_at timestamptz not null default now()
);
create index if not exists game_table_dice_rolls_table_idx
  on public.game_table_dice_rolls (table_id, created_at desc);

alter table public.game_table_dice_rolls enable row level security;

drop policy if exists "attendee read dice rolls" on public.game_table_dice_rolls;
create policy "attendee read dice rolls" on public.game_table_dice_rolls
  for select to authenticated using (public.game_table_visible(table_id));

revoke all on public.game_table_dice_rolls from anon, authenticated;
grant select on public.game_table_dice_rolls to authenticated;

-- 刪除事件也要帶得出桌子 id，Realtime 才能依桌過濾
alter table public.game_table_dice_rolls replica identity full;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'game_table_dice_rolls'
  ) then
    alter publication supabase_realtime add table public.game_table_dice_rolls;
  end if;
end $$;

-- 擲骰：桌子沒結束，而且是這桌綁定帳號的玩家或管理者；寫入後只留最近 5 筆
create or replace function public.game_table_roll(p_table uuid, p_who text, p_parts jsonb)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_closed boolean;
  v_name text;
  v_id uuid;
  v_admin boolean := coalesce(public.is_admin(), false);
begin
  if v_uid is null then raise exception 'not signed in'; end if;
  select closed into v_closed from public.game_tables where id = p_table;
  if not found then raise exception 'table not found'; end if;
  if v_closed then raise exception 'table closed'; end if;
  select name into v_name from public.game_table_players
    where table_id = p_table and user_id = v_uid limit 1;
  if v_name is null and not v_admin then raise exception 'not your slot'; end if;
  if jsonb_typeof(p_parts) is distinct from 'array' then raise exception 'bad parts'; end if;
  if jsonb_array_length(p_parts) < 1 or jsonb_array_length(p_parts) > 8 or length(p_parts::text) > 3000 then
    raise exception 'bad parts';
  end if;
  v_name := coalesce(v_name, nullif(left(trim(coalesce(p_who, '')), 20), ''), '管理者');
  insert into public.game_table_dice_rolls (table_id, user_id, who, parts)
    values (p_table, v_uid, v_name, p_parts)
    returning id into v_id;
  delete from public.game_table_dice_rolls
    where table_id = p_table
      and id not in (
        select id from public.game_table_dice_rolls
        where table_id = p_table
        order by created_at desc, id desc
        limit 5
      );
  return v_id;
end;
$$;
revoke all on function public.game_table_roll(uuid, text, jsonb) from public, anon;
grant execute on function public.game_table_roll(uuid, text, jsonb) to authenticated;

-- 清除這桌的擲骰紀錄（只有管理者）
create or replace function public.game_table_clear_rolls(p_table uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if not coalesce(public.is_admin(), false) then raise exception 'admin only'; end if;
  delete from public.game_table_dice_rolls where table_id = p_table;
end;
$$;
revoke all on function public.game_table_clear_rolls(uuid) from public, anon;
grant execute on function public.game_table_clear_rolls(uuid) to authenticated;
