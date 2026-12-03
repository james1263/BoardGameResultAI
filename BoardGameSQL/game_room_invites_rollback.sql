-- 還原：移除遊戲房間邀請（game_room_invites.sql 建立的東西）
drop function if exists public.get_my_game_invites();
drop function if exists public.accept_game_invite(uuid, text);
drop function if exists public.invite_to_game(uuid, text, uuid[]);
drop table if exists public.game_room_invites;
