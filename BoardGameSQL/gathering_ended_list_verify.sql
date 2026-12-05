-- 驗證：要有一列，欄位清單最後是 ended_at
select pg_get_function_result(p.oid) as 回傳欄位
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.proname = 'get_my_gatherings';
