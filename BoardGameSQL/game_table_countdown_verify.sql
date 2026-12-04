-- 驗證：應該回 4 列（2 個欄位、2 個函式）
select 'column' as kind, column_name as name from information_schema.columns
 where table_schema='public' and table_name='game_tables' and column_name in ('rounds_left','final_at')
union all
select 'function', proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace
 where n.nspname='public' and proname in ('game_table_set_rounds','game_table_next_round');
