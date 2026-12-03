-- 遊戲房間邀請：管理者點封面選好這款要玩的成員後寫入，被邀請的人看到提示並按「加入」
-- 獨立的新表與新函式，不動 game_tables／game_table_players 與任何既有函式
-- 還原用：game_room_invites_rollback.sql

create table if not exists public.game_room_invites (
  gathering_id uuid not null references public.gatherings(id) on delete cascade,
  bgg_name text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  accepted_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (gathering_id, bgg_name, user_id)
);

create index if not exists game_room_invites_user_pending_idx
  on public.game_room_invites (user_id) where accepted_at is null;

alter table public.game_room_invites enable row level security;

-- 只開放讀取：本人看自己的、管理者看全部；寫入一律走下面三個函式
drop policy if exists "read own or admin invites" on public.game_room_invites;
create policy "read own or admin invites"
  on public.game_room_invites
  for select
  using (user_id = auth.uid() or coalesce(public.is_admin(), false));

-- 管理者：設定這款遊戲要邀請的成員（只能邀請這場的出席者，不邀請自己）
-- 名單外、還沒按「加入」的舊邀請會被收回；已按「加入」的保留；已存在的邀請不會被重設
create or replace function public.invite_to_game(p_gathering uuid, p_bgg text, p_users uuid[])
returns integer
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_uid uuid := auth.uid();
  v_new integer := 0;
begin
  if v_uid is null or not coalesce(public.is_admin(), false) then
    raise exception '只有管理者可以邀請成員';
  end if;
  if p_bgg is null or btrim(p_bgg) = '' then
    raise exception '缺少遊戲';
  end if;

  delete from public.game_room_invites i
  where i.gathering_id = p_gathering
    and i.bgg_name = p_bgg
    and i.accepted_at is null
    and not (i.user_id = any (coalesce(p_users, '{}'::uuid[])));

  insert into public.game_room_invites (gathering_id, bgg_name, user_id)
  select p_gathering, p_bgg, u
  from unnest(coalesce(p_users, '{}'::uuid[])) as u
  where u <> v_uid
    and exists (
      select 1 from public.gathering_attendees a
      where a.gathering_id = p_gathering and a.user_id = u
    )
  on conflict do nothing;
  get diagnostics v_new = row_count;
  return v_new;
end $function$;

-- 被邀請的本人：按「加入」
create or replace function public.accept_game_invite(p_gathering uuid, p_bgg text)
returns boolean
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then return false; end if;
  update public.game_room_invites i
     set accepted_at = now()
   where i.gathering_id = p_gathering
     and i.bgg_name = p_bgg
     and i.user_id = v_uid
     and i.accepted_at is null;
  return found;
end $function$;

-- 我的邀請（今天以後、已確認的聚會）；accepted_at 為空＝還沒回應
create or replace function public.get_my_game_invites()
returns table(out_gathering_id uuid, out_bgg_name text, out_gathered_on date, out_title text, out_accepted_at timestamptz, out_created_at timestamptz)
language plpgsql
stable
security definer
set search_path to ''
as $function$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then return; end if;
  return query
  select i.gathering_id, i.bgg_name, g.gathered_on, g.title, i.accepted_at, i.created_at
  from public.game_room_invites i
  join public.gatherings g on g.id = i.gathering_id
  where i.user_id = v_uid
    and g.gathered_on >= (timezone('Asia/Taipei', now()))::date
    and g.confirmed_at is not null
    and exists (
      select 1 from public.gathering_attendees a
      where a.gathering_id = i.gathering_id and a.user_id = v_uid
    )
  order by i.created_at;
end $function$;

revoke all on function public.invite_to_game(uuid, text, uuid[]) from public, anon;
revoke all on function public.accept_game_invite(uuid, text) from public, anon;
revoke all on function public.get_my_game_invites() from public, anon;
grant execute on function public.invite_to_game(uuid, text, uuid[]) to authenticated;
grant execute on function public.accept_game_invite(uuid, text) to authenticated;
grant execute on function public.get_my_game_invites() to authenticated;
