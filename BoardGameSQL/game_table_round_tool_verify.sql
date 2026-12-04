-- 驗證：應回傳 true（函式內含 'round'）
select position('''round''' in pg_get_functiondef(p.oid)) > 0 as has_round
from pg_proc p
where p.pronamespace = 'public'::regnamespace and p.proname = 'game_table_save_setup';
