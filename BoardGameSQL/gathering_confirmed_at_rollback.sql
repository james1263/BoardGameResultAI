drop function if exists public.get_my_gatherings();
create or replace function public.get_my_gatherings()
 returns table(id uuid, gathered_on date, title text, note text, attendee_count bigint)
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
         (select count(*) from public.gathering_attendees a2 where a2.gathering_id = g.id)
  from public.gatherings g
  where v_admin
     or exists (select 1 from public.gathering_attendees a
                where a.gathering_id = g.id and a.user_id = v_uid)
  order by g.gathered_on desc, g.created_at desc;
end $function$;
