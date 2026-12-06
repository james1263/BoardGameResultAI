-- 還原 tool_rooms.sql（會刪掉所有小工具房間資料）
do $$
begin
  begin alter publication supabase_realtime drop table public.tool_room_seats; exception when undefined_object then null; end;
  begin alter publication supabase_realtime drop table public.tool_room_values; exception when undefined_object then null; end;
  begin alter publication supabase_realtime drop table public.tool_room_dice; exception when undefined_object then null; end;
end $$;
drop function if exists public.tool_room_close(uuid);
drop function if exists public.tool_room_roll(uuid, text, jsonb);
drop function if exists public.tool_room_set_value(uuid, integer, text, text, numeric);
drop function if exists public.tool_room_release_seat(uuid);
drop function if exists public.tool_room_claim_seat(uuid, integer);
drop function if exists public.tool_room_info(uuid);
drop function if exists public.tool_room_join(text);
drop function if exists public.tool_room_create(text, jsonb);
drop table if exists public.tool_room_dice;
drop table if exists public.tool_room_values;
drop table if exists public.tool_room_seats;
drop table if exists public.tool_rooms;
drop function if exists public.tool_room_can_read(uuid);
