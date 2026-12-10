-- 管理員改分／刪除、使用者隱藏自己的名次（game_final_scores）
alter table public.game_final_scores add column if not exists rank_hidden boolean not null default false;
alter table public.game_final_scores add column if not exists admin_edited boolean not null default false;

create table if not exists public.game_final_score_audit (
  id uuid primary key default gen_random_uuid(),
  score_id uuid,
  table_id uuid,
  bgg_name text,
  player_name text,
  action text not null,
  old_score numeric,
  new_score numeric,
  reason text,
  admin_id uuid,
  created_at timestamptz not null default now()
);
alter table public.game_final_score_audit enable row level security;  -- 無 policy：前端不能讀寫

-- 我的聚會分數：多回 out_id、out_rank_hidden（回傳欄位變了，要先 drop）
drop function if exists public.get_my_gathering_scores();
create function public.get_my_gathering_scores()
 returns table(out_id uuid, out_gathering uuid, out_bgg_name text, out_score numeric, out_rank integer,
               out_players integer, out_items jsonb, out_rank_hidden boolean)
 language plpgsql stable security definer set search_path to ''
as $function$
begin
  if auth.uid() is null then return; end if;
  if not (public.is_vip() or public.is_admin()) then return; end if;
  return query
  select f.id, f.gathering_id, f.bgg_name, f.score, f.rank,
         (select count(*)::integer from public.game_final_scores f2 where f2.table_id = f.table_id),
         f.items, f.rank_hidden
  from public.game_final_scores f
  where f.user_id = auth.uid() and f.gathering_id is not null
  order by f.created_at
  limit 1000;
end $function$;

-- 本人隱藏／顯示自己那一筆的名次（只影響我的聚會）
create or replace function public.my_final_score_set_rank_hidden(p_id uuid, p_hidden boolean)
 returns void language plpgsql security definer set search_path to ''
as $function$
begin
  if auth.uid() is null then raise exception 'not logged in'; end if;
  update public.game_final_scores set rank_hidden = coalesce(p_hidden, false)
   where id = p_id and user_id = auth.uid();
  if not found then raise exception 'not found'; end if;
end $function$;

-- 管理員改總分：各項分數加一列「管理員賽後改分」（a=true），同桌名次重算
create or replace function public.admin_edit_final_score(p_id uuid, p_score numeric, p_reason text default null)
 returns void language plpgsql security definer set search_path to ''
as $function$
declare
  r public.game_final_scores%rowtype;
  v_base jsonb; v_total numeric; v_diff numeric; v_items jsonb;
begin
  if not coalesce(public.is_admin(), false) then raise exception 'admin only'; end if;
  if p_score is null or p_score < -1000000 or p_score > 1000000 then raise exception 'bad score'; end if;
  select * into r from public.game_final_scores where id = p_id for update;
  if not found then raise exception 'not found'; end if;

  if r.items is not null and jsonb_typeof(r.items) = 'array' then
    select coalesce(jsonb_agg(e), '[]'::jsonb) into v_base
      from jsonb_array_elements(r.items) e
     where coalesce((e->>'a')::boolean, false) = false;
  else
    v_base := '[]'::jsonb;
  end if;
  if jsonb_array_length(v_base) = 0 then
    v_base := jsonb_build_array(jsonb_build_object('n','原始分數','i','','v',abs(r.score),'g',case when r.score < 0 then -1 else 1 end));
  end if;
  select coalesce(sum((e->>'v')::numeric * (e->>'g')::numeric), 0) into v_total from jsonb_array_elements(v_base) e;
  v_diff := p_score - v_total;
  v_items := v_base;
  if v_diff <> 0 then
    v_items := v_items || jsonb_build_array(jsonb_build_object('n','管理員賽後改分','i','🛠','v',abs(v_diff),'g',case when v_diff < 0 then -1 else 1 end,'a',true));
  end if;

  update public.game_final_scores set score = p_score, items = v_items, admin_edited = true where id = p_id;
  update public.game_final_scores t set rank = x.rk
    from (select id, rank() over (order by score desc)::integer as rk from public.game_final_scores where table_id = r.table_id) x
   where t.id = x.id and t.table_id = r.table_id;
  insert into public.game_final_score_audit(score_id, table_id, bgg_name, player_name, action, old_score, new_score, reason, admin_id)
  values (r.id, r.table_id, r.bgg_name, r.player_name, 'edit', r.score, p_score, p_reason, auth.uid());
end $function$;

-- 管理員刪單一玩家的一筆
create or replace function public.admin_delete_final_score(p_id uuid, p_reason text default null)
 returns void language plpgsql security definer set search_path to ''
as $function$
declare r public.game_final_scores%rowtype;
begin
  if not coalesce(public.is_admin(), false) then raise exception 'admin only'; end if;
  select * into r from public.game_final_scores where id = p_id for update;
  if not found then raise exception 'not found'; end if;
  insert into public.game_final_score_audit(score_id, table_id, bgg_name, player_name, action, old_score, reason, admin_id)
  values (r.id, r.table_id, r.bgg_name, r.player_name, 'delete', r.score, p_reason, auth.uid());
  delete from public.game_final_scores where id = p_id;
  update public.game_final_scores t set rank = x.rk
    from (select id, rank() over (order by score desc)::integer as rk from public.game_final_scores where table_id = r.table_id) x
   where t.id = x.id and t.table_id = r.table_id;
end $function$;

revoke all on function public.my_final_score_set_rank_hidden(uuid, boolean) from public, anon;
revoke all on function public.admin_edit_final_score(uuid, numeric, text) from public, anon;
revoke all on function public.admin_delete_final_score(uuid, text) from public, anon;
grant execute on function public.my_final_score_set_rank_hidden(uuid, boolean) to authenticated;
grant execute on function public.admin_edit_final_score(uuid, numeric, text) to authenticated;
grant execute on function public.admin_delete_final_score(uuid, text) to authenticated;
