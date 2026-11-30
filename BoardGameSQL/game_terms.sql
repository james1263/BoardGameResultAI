-- 名詞長按階段②：管理者就地修改名詞譯名（只放覆蓋值；靜態 .ts 仍是預設值與備份）
-- 在 Supabase SQL Editor 執行。還原用 game_terms_rollback.sql。

create table if not exists public.game_terms (
  term_id    text primary key,
  bgg_name   text not null,
  name_zh    text not null default '',
  note       text not null default '',
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null,
  constraint game_terms_id_chk   check (term_id ~ '^[a-z0-9-]{1,80}$'),
  constraint game_terms_name_chk check (char_length(name_zh) <= 60),
  constraint game_terms_note_chk check (char_length(note) <= 300)
);

-- 不開任何直接讀寫：全部走下面三個函式
alter table public.game_terms enable row level security;
revoke all on public.game_terms from anon, authenticated;

-- 所有登入者可讀（名稱本來就顯示給所有人看；訪客沒有登入，維持顯示靜態預設名）
create or replace function public.get_game_terms()
returns table (
  term_id    text,
  bgg_name   text,
  name_zh    text,
  note       text,
  updated_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select t.term_id, t.bgg_name, t.name_zh, t.note, t.updated_at
  from public.game_terms t
  where (select auth.uid()) is not null;
$$;

-- 管理者新增或修改（名稱與備註都空白＝刪除這筆覆蓋值）
create or replace function public.admin_set_game_term(
  p_term_id  text,
  p_bgg_name text,
  p_name_zh  text,
  p_note     text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := btrim(coalesce(p_name_zh, ''));
  v_note text := btrim(coalesce(p_note, ''));
begin
  if not public.is_admin() then
    raise exception 'not allowed';
  end if;
  if p_term_id is null or p_term_id !~ '^[a-z0-9-]{1,80}$' then
    raise exception 'bad term id';
  end if;
  if char_length(v_name) > 60 or char_length(v_note) > 300 then
    raise exception 'too long';
  end if;

  if v_name = '' and v_note = '' then
    delete from public.game_terms where term_id = p_term_id;
    return;
  end if;

  insert into public.game_terms as t (term_id, bgg_name, name_zh, note, updated_at, updated_by)
  values (p_term_id, coalesce(btrim(p_bgg_name), ''), v_name, v_note, now(), (select auth.uid()))
  on conflict (term_id) do update
    set bgg_name   = excluded.bgg_name,
        name_zh    = excluded.name_zh,
        note       = excluded.note,
        updated_at = now(),
        updated_by = (select auth.uid());
end;
$$;

-- 管理者還原預設（刪除覆蓋值）
create or replace function public.admin_clear_game_term(p_term_id text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'not allowed';
  end if;
  delete from public.game_terms where term_id = p_term_id;
end;
$$;

revoke all on function public.get_game_terms()                             from public, anon;
revoke all on function public.admin_set_game_term(text, text, text, text)  from public, anon;
revoke all on function public.admin_clear_game_term(text)                  from public, anon;
grant execute on function public.get_game_terms()                            to authenticated;
grant execute on function public.admin_set_game_term(text, text, text, text) to authenticated;
grant execute on function public.admin_clear_game_term(text)                 to authenticated;
