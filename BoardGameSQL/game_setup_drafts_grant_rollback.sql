-- 還原 game_setup_drafts_grant.sql：收回登入者的寫入權限（SELECT 保留）
revoke insert, update, delete on public.game_setup_drafts from authenticated;
