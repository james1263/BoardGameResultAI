-- 還原 tool_room_config.sql：info 回到沒有 out_config 的舊版、移除 set_config 與 config 欄位、tool_rooms 移出 Realtime。
-- 注意：config 欄位裡的資料會一起刪掉（只是房間的工具清單，房間本來就 2 天後清除）。

drop function if exists public.tool_room_info(uuid);

create function public.tool_room_info(p_room uuid)
 returns table(out_title text, out_names jsonb, out_count integer, out_taken jsonb, out_my_seat integer,
               out_open boolean, out_closed boolean, out_is_owner boolean)
 language plpgsql
 stable security definer
 set search_path to ''
as $function$
declare
  v_uid uuid := auth.uid();
  r public.tool_rooms%rowtype;
begin
  if v_uid is null or not public.is_vip() then raise exception 'not vip'; end if;
  select * into r from public.tool_rooms t where t.id = p_room;
  if not found then raise exception 'no room'; end if;
  return query
  select r.title, r.names, r.player_count,
         coalesce((select jsonb_agg(s.seat order by s.seat) from public.tool_room_seats s where s.room_id = r.id), '[]'::jsonb),
         (select s.seat from public.tool_room_seats s where s.room_id = r.id and s.user_id = v_uid),
         (not r.closed and now() <= r.join_until),
         r.closed,
         (r.owner = v_uid);
end;
$function$;

revoke all on function public.tool_room_info(uuid) from public, anon;
grant execute on function public.tool_room_info(uuid) to authenticated;

drop function if exists public.tool_room_set_config(uuid, jsonb);

alter table public.tool_rooms drop column if exists config;

do $$
begin
  begin alter publication supabase_realtime drop table public.tool_rooms; exception when undefined_object then null; end;
end $$;
