-- 第 14 項：這款遊戲的臨時專屬工具（重用 score_templates，不動原本三個函式）
-- 只加欄位與三個新函式；還原見 game_template_meta_rollback.sql
alter table public.score_templates add column if not exists use_count integer not null default 0;
alter table public.score_templates add column if not exists last_used_at timestamptz;
alter table public.score_templates add column if not exists is_temp boolean not null default false;

-- 讀：我看得到的範本的使用統計（自己的＋別人分享的＋官方），只有 VIP／管理者
drop function if exists public.get_score_template_stats();
create or replace function public.get_score_template_stats()
returns table (
  out_id uuid,
  out_use_count integer,
  out_last_used_at timestamptz,
  out_is_temp boolean,
  out_created_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;
  if not (public.is_vip() or public.is_admin()) then
    raise exception 'vip only';
  end if;
  return query
    select t.id, t.use_count, t.last_used_at, t.is_temp, t.created_at
    from public.score_templates t
    where t.owner_id = auth.uid() or t.is_shared or t.is_official;
end;
$$;

-- 寫：把我自己的、已綁遊戲的範本標成「臨時專屬工具」
drop function if exists public.mark_score_template_temp(uuid);
create or replace function public.mark_score_template_temp(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;
  if not (public.is_vip() or public.is_admin()) then
    raise exception 'vip only';
  end if;
  update public.score_templates
     set is_temp = true
   where id = p_id
     and owner_id = auth.uid()
     and bgg_name is not null
     and not is_official;
end;
$$;

-- 寫：使用一次就 +1（只有看得到這份的人才算）
drop function if exists public.use_score_template(uuid);
create or replace function public.use_score_template(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;
  if not (public.is_vip() or public.is_admin()) then
    raise exception 'vip only';
  end if;
  update public.score_templates
     set use_count = least(use_count + 1, 1000000),
         last_used_at = now()
   where id = p_id
     and (owner_id = auth.uid() or is_shared or is_official);
end;
$$;

revoke all on function public.get_score_template_stats() from public, anon;
revoke all on function public.mark_score_template_temp(uuid) from public, anon;
revoke all on function public.use_score_template(uuid) from public, anon;
grant execute on function public.get_score_template_stats() to authenticated, service_role;
grant execute on function public.mark_score_template_temp(uuid) to authenticated, service_role;
grant execute on function public.use_score_template(uuid) to authenticated, service_role;
