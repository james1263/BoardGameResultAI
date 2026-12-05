-- 驗證：三個查詢都要有列
select column_name from information_schema.columns
 where table_schema = 'public' and table_name = 'gatherings' and column_name = 'ended_at';
select proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public' and proname in ('end_gathering_day', 'game_tables_midnight_clear') order by 1;
select jobname, schedule from cron.job where jobname = 'game-tables-midnight-clear';
