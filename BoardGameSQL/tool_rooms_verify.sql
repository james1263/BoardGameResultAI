-- 驗證：四張表、九個函式都在、RLS 開著、anon 不能執行（存在時一定有列）
select
  (select count(*) from pg_tables where schemaname = 'public' and tablename like 'tool\_room%' and rowsecurity) as tables_with_rls_should_be_4,
  (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname like 'tool\_room\_%') as functions_should_be_9,
  has_function_privilege('anon', 'public.tool_room_create(text, jsonb)', 'execute') as anon_can_create_should_be_false,
  has_function_privilege('authenticated', 'public.tool_room_create(text, jsonb)', 'execute') as auth_can_create_should_be_true,
  (select count(*) from pg_publication_tables where pubname = 'supabase_realtime' and tablename like 'tool\_room%') as realtime_tables_should_be_3;
