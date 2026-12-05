-- 驗證：函式內容要出現「測試%」
select position('測試%' in pg_get_functiondef(p.oid)) > 0 as 已加測試場判斷
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.proname = 'game_table_save_final';
