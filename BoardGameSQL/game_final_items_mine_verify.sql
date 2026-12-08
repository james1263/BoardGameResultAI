-- 預期：has_items = 1、anon_can_run = false、auth_can_run = true
select
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'get_my_final_scores'
      and pg_get_function_result(p.oid) like '%out_items%') as has_items,
  has_function_privilege('anon', 'public.get_my_final_scores()', 'execute') as anon_can_run,
  has_function_privilege('authenticated', 'public.get_my_final_scores()', 'execute') as auth_can_run;
