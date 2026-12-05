-- 還原 gathering_ended_list.sql：回到沒有 ended_at 的 get_my_gatherings
-- 注意：前端已經讀 ended_at，還原後「結束今天聚會」的場次會又出現在今日聚會，先確認要還原再跑。
drop function if exists public.get_my_gatherings();

create or replace function public.get_my_gatherings()
 returns table(id uuid, gathered_on date, title text, note text, attendee_count bigint, confirmed_at timestamp with time zone)
 language plpgsql
 stable security definer
 set search_path to ''
as $function$
declare
  v_uid uuid := auth.uid();
  v_admin boolean := public.is_admin();
begin
  if v_uid is null then raise exception 'not logged in'; end if;
  return query
  select g.id, g.gathered_on, g.title, g.note,
         (select count(*) from public.gathering_attendees a2 where a2.gathering_id = g.id),
         g.confirmed_at
  from public.gatherings g
  where v_admin
     or (g.confirmed_at is not null
         and exists (select 1 from public.gathering_attendees a
                     where a.gathering_id = g.id and a.user_id = v_uid))
  order by g.gathered_on desc, g.created_at desc;
end $function$;

revoke all on function public.get_my_gatherings() from public, anon;
grant execute on function public.get_my_gatherings() to authenticated;
