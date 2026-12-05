-- game_setup_drafts：補上登入者的寫入權限
-- 原因：authenticated 只有 SELECT，寫入被擋（permission denied for table game_setup_drafts）。
-- 安全性：這張表已啟用 RLS，寫入的 policy 是「admin write setup draft」（is_admin()），
-- 所以只有管理者寫得進去；一般成員仍然只能讀（helper read setup draft）。
grant insert, update, delete on public.game_setup_drafts to authenticated;

-- 驗證：應該看到 authenticated 有 SELECT、INSERT、UPDATE、DELETE
select grantee, privilege_type
from information_schema.role_table_grants
where table_schema = 'public' and table_name = 'game_setup_drafts' and grantee = 'authenticated'
order by privilege_type;
