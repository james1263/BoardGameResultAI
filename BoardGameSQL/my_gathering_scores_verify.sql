-- 預期依序：1、false、true
select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public' and p.proname = 'get_my_gathering_scores';
select has_function_privilege('anon', 'public.get_my_gathering_scores()', 'execute');
select has_function_privilege('authenticated', 'public.get_my_gathering_scores()', 'execute');
