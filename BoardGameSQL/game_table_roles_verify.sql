-- 預期依序回 1、1、1、false、true
select
  (select count(*) from information_schema.columns
    where table_schema = 'public' and table_name = 'game_table_players' and column_name = 'role_key') as col,
  (select count(*) from pg_indexes
    where schemaname = 'public' and indexname = 'game_table_players_role_uniq') as idx,
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'game_table_set_role') as fn,
  has_function_privilege('anon', 'public.game_table_set_role(uuid,text)', 'execute') as anon_can,
  has_function_privilege('authenticated', 'public.game_table_set_role(uuid,text)', 'execute') as auth_can;
