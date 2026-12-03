-- 驗證（合成一個查詢，SQL Editor 一次只顯示最後一段結果）：預期 tables=2、functions=6、policies=2、realtime=2
select
  (select count(*) from information_schema.tables where table_schema='public' and table_name in ('game_setup_drafts','game_setup_locks')) as tables,
  (select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in ('game_setup_can_help','game_setup_locked_by_other','game_setup_save','game_setup_lock','game_setup_unlock','game_setup_delete')) as functions,
  (select count(*) from pg_policies where schemaname='public' and tablename in ('game_setup_drafts','game_setup_locks')) as policies,
  (select count(*) from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename in ('game_setup_drafts','game_setup_locks')) as realtime;
