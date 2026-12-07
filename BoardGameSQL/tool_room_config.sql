-- 小工具房間第 3-A 批：房間要讓掃碼的人拿到「有哪些資源列」。
-- 1) tool_rooms 加 config 欄位（房主寫入的工具清單與資源列定義）
-- 2) tool_room_set_config：只有房主能寫、房間沒關、config 必須是物件且不超過 20000 字
-- 3) tool_room_info 多回傳 out_config（改回傳欄位要先 drop 再 create；舊前端會略過新欄位）
-- 4) tool_rooms 加進 Realtime（房主改表格，掃碼的人即時看到；RLS 仍只讓房主與已入座的人讀）
-- config 形狀（前端自己組，資料庫只檢查大小與型別）：
--   {"v":1,"tools":[{"key":"res","kind":"resource","title":"…","rows":[{"id":"…","name":"…","icon":"…","kind":"count","init":0}]}]}
-- 還原用 tool_room_config_rollback.sql，驗證用 tool_room_config_verify.sql。

alter table public.tool_rooms add column if not exists config jsonb not null default '{}'::jsonb;

create or replace function public.tool_room_set_config(p_room uuid, p_config jsonb)
 returns boolean
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  v_uid uuid := auth.uid();
  r public.tool_rooms%rowtype;
begin
  if v_uid is null then raise exception 'not logged in'; end if;
  select * into r from public.tool_rooms t where t.id = p_room;
  if not found then raise exception 'no room'; end if;
  if r.owner <> v_uid then raise exception 'not allowed'; end if;
  if r.closed then raise exception 'closed'; end if;
  if p_config is null or jsonb_typeof(p_config) <> 'object' then raise exception 'bad config'; end if;
  if length(p_config::text) > 20000 then raise exception 'config too large'; end if;
  update public.tool_rooms set config = p_config, updated_at = now() where id = p_room;
  return true;
end;
$function$;

drop function if exists public.tool_room_info(uuid);

create function public.tool_room_info(p_room uuid)
 returns table(out_title text, out_names jsonb, out_count integer, out_taken jsonb, out_my_seat integer,
               out_open boolean, out_closed boolean, out_is_owner boolean, out_config jsonb)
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
         (r.owner = v_uid),
         r.config;
end;
$function$;

revoke all on function public.tool_room_set_config(uuid, jsonb) from public, anon;
revoke all on function public.tool_room_info(uuid) from public, anon;
grant execute on function public.tool_room_set_config(uuid, jsonb) to authenticated;
grant execute on function public.tool_room_info(uuid) to authenticated;

do $$
begin
  begin alter publication supabase_realtime add table public.tool_rooms; exception when duplicate_object then null; end;
end $$;
