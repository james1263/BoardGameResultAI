-- 名詞長按階段③：VIP／管理者提出名詞修正，管理者審核（採用＝寫進 game_terms）
-- 還原用：game_term_suggestions_rollback.sql（先存檔，不要執行）

create table if not exists public.game_term_suggestions (
  id uuid primary key default gen_random_uuid(),
  term_id text not null check (term_id ~ '^[a-z0-9-]+$' and char_length(term_id) <= 80),
  bgg_name text not null check (char_length(bgg_name) between 1 and 200),
  name_zh text not null default '' check (char_length(name_zh) <= 60),
  note text not null default '' check (char_length(note) <= 300),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reject_reason text not null default '' check (char_length(reject_reason) <= 100),
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users (id) on delete set null,
  check (name_zh <> '' or note <> '')
);

-- 每人每個名詞同時只能有 1 筆待審
create unique index if not exists game_term_suggestions_one_pending
  on public.game_term_suggestions (user_id, term_id) where status = 'pending';
create index if not exists game_term_suggestions_status_idx
  on public.game_term_suggestions (status);

alter table public.game_term_suggestions enable row level security;
revoke all on table public.game_term_suggestions from anon, authenticated;

-- 提出修正（VIP 與管理者；同一名詞再送＝覆蓋自己的待審那筆）
create or replace function public.submit_term_suggestion(
  p_term_id text, p_bgg_name text, p_name_zh text, p_note text
) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_name text := btrim(coalesce(p_name_zh, ''));
  v_note text := btrim(coalesce(p_note, ''));
begin
  if v_uid is null then raise exception 'not logged in'; end if;
  if not (public.is_admin() or public.is_vip()) then raise exception 'not vip'; end if;
  if p_term_id is null or p_term_id !~ '^[a-z0-9-]+$' or char_length(p_term_id) > 80 then
    raise exception 'bad term';
  end if;
  if p_bgg_name is null or btrim(p_bgg_name) = '' then raise exception 'empty'; end if;
  if char_length(v_name) > 60 or char_length(v_note) > 300 then raise exception 'too long'; end if;
  if v_name = '' and v_note = '' then raise exception 'empty'; end if;
  if (select count(*) from public.game_term_suggestions
       where user_id = v_uid and status = 'pending' and term_id <> p_term_id) >= 10 then
    raise exception 'too many';
  end if;
  insert into public.game_term_suggestions (term_id, bgg_name, name_zh, note, user_id)
  values (p_term_id, btrim(p_bgg_name), v_name, v_note, v_uid)
  on conflict (user_id, term_id) where status = 'pending'
  do update set bgg_name = excluded.bgg_name, name_zh = excluded.name_zh,
                note = excluded.note, created_at = now();
end $$;

-- 我的提出紀錄（只看自己的）
create or replace function public.get_my_term_suggestions()
returns table (id uuid, term_id text, bgg_name text, name_zh text, note text,
               status text, reject_reason text, created_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select s.id, s.term_id, s.bgg_name, s.name_zh, s.note, s.status, s.reject_reason, s.created_at
  from public.game_term_suggestions s
  where s.user_id = (select auth.uid())
  order by s.created_at desc
  limit 50;
$$;

-- 撤回自己的待審提出
create or replace function public.delete_my_term_suggestion(p_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare v_n int;
begin
  delete from public.game_term_suggestions
   where id = p_id and user_id = (select auth.uid()) and status = 'pending';
  get diagnostics v_n = row_count;
  if v_n = 0 then raise exception 'not found'; end if;
end $$;

-- 管理者：待審清單（含目前的覆蓋值，方便對照；不回傳提出者）
create or replace function public.admin_get_term_suggestions()
returns table (id uuid, term_id text, bgg_name text, name_zh text, note text,
               created_at timestamptz, current_name_zh text, current_note text)
language sql stable security definer set search_path = ''
as $$
  select s.id, s.term_id, s.bgg_name, s.name_zh, s.note, s.created_at,
         g.name_zh as current_name_zh, g.note as current_note
  from public.game_term_suggestions s
  left join public.game_terms g on g.term_id = s.term_id
  where public.is_admin() and s.status = 'pending'
  order by s.created_at;
$$;

-- 管理者：採用（寫進 game_terms）或退回（要寫原因）
create or replace function public.admin_review_term_suggestion(
  p_id uuid, p_approve boolean, p_reason text default ''
) returns void
language plpgsql security definer set search_path = ''
as $$
declare r public.game_term_suggestions;
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  select * into r from public.game_term_suggestions
   where id = p_id and status = 'pending' for update;
  if not found then raise exception 'not found'; end if;
  if p_approve then
    insert into public.game_terms (term_id, bgg_name, name_zh, note, updated_at, updated_by)
    values (r.term_id, r.bgg_name, r.name_zh, r.note, now(), (select auth.uid()))
    on conflict (term_id) do update
      set bgg_name = excluded.bgg_name, name_zh = excluded.name_zh, note = excluded.note,
          updated_at = now(), updated_by = (select auth.uid());
    update public.game_term_suggestions
       set status = 'approved', reviewed_at = now(), reviewed_by = (select auth.uid())
     where id = p_id;
  else
    if btrim(coalesce(p_reason, '')) = '' then raise exception 'reason required'; end if;
    if char_length(btrim(p_reason)) > 100 then raise exception 'too long'; end if;
    update public.game_term_suggestions
       set status = 'rejected', reject_reason = btrim(p_reason),
           reviewed_at = now(), reviewed_by = (select auth.uid())
     where id = p_id;
  end if;
end $$;

-- 權限：只有登入者可執行（函式內再各自判斷 VIP／管理者）
revoke all on function public.submit_term_suggestion(text, text, text, text) from public, anon;
revoke all on function public.get_my_term_suggestions() from public, anon;
revoke all on function public.delete_my_term_suggestion(uuid) from public, anon;
revoke all on function public.admin_get_term_suggestions() from public, anon;
revoke all on function public.admin_review_term_suggestion(uuid, boolean, text) from public, anon;
grant execute on function public.submit_term_suggestion(text, text, text, text) to authenticated;
grant execute on function public.get_my_term_suggestions() to authenticated;
grant execute on function public.delete_my_term_suggestion(uuid) to authenticated;
grant execute on function public.admin_get_term_suggestions() to authenticated;
grant execute on function public.admin_review_term_suggestion(uuid, boolean, text) to authenticated;

-- 管理中心紅點：待審數加上名詞修正（簽名不變，原權限不動）
create or replace function public.admin_pending_count()
 returns integer
 language plpgsql stable security definer set search_path to ''
as $function$
begin
  if not public.is_admin() then return 0; end if;
  return (select count(*) from public.game_errata where status = 'pending')::int
       + (select count(*) from public.rule_submissions where status = 'pending')::int
       + (select count(*) from public.game_term_suggestions where status = 'pending')::int;
end $function$;
