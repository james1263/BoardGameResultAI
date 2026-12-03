-- 驗證 1：應列出 4 個函式（game_setup_locked_by_other、game_setup_unlock、get_game_setup_locks、game_setup_member_save）
select proname, pg_get_function_arguments(oid) as args
from pg_proc
where pronamespace = 'public'::regnamespace
  and proname in ('game_setup_locked_by_other', 'game_setup_unlock', 'get_game_setup_locks', 'game_setup_member_save')
order by proname;

-- 驗證 2：應回傳 true（鎖時間已改 5 分鐘）
select pg_get_functiondef('public.game_setup_locked_by_other(uuid,text,text)'::regprocedure) like '%5 minutes%' as is_five_minutes;
