-- 驗證 tool_room_config.sql（一定回一列）。預期：1、1、1、1、false、true、true
select
  (select count(*) from information_schema.columns
    where table_schema = 'public' and table_name = 'tool_rooms' and column_name = 'config') as has_config,
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'tool_room_set_config') as fn_set_config,
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'tool_room_info'
      and pg_get_function_result(p.oid) like '%out_config%') as info_has_config,
  (select count(*) from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'tool_rooms') as rt_tool_rooms,
  has_function_privilege('anon', 'public.tool_room_set_config(uuid, jsonb)', 'execute') as anon_can_exec,
  has_function_privilege('authenticated', 'public.tool_room_set_config(uuid, jsonb)', 'execute') as auth_can_exec_set,
  has_function_privilege('authenticated', 'public.tool_room_info(uuid)', 'execute') as auth_can_exec_info;
