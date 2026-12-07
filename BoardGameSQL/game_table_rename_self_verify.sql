-- 驗證 game_table_rename_self；預期三列依序是 1、false、true
select count(*)::text as result
  from pg_proc
 where proname = 'game_table_rename_self'
   and pronamespace = 'public'::regnamespace
union all
select has_function_privilege('anon', 'public.game_table_rename_self(uuid, text)', 'execute')::text
union all
select has_function_privilege('authenticated', 'public.game_table_rename_self(uuid, text)', 'execute')::text;
