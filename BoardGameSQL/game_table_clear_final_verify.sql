-- 預期：fn_exists = 1、anon_can_run = false、auth_can_run = true
select
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'game_table_clear_final') as fn_exists,
  has_function_privilege('anon', 'public.game_table_clear_final(uuid)', 'execute') as anon_can_run,
  has_function_privilege('authenticated', 'public.game_table_clear_final(uuid)', 'execute') as auth_can_run;
