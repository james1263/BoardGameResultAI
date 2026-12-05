-- 驗證：要有兩列
select proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public' and proname in ('game_table_reset_play', 'game_tables_midnight_clear') order by 1;
