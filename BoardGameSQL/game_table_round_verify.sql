-- 驗證：應該回 8 列（4 個欄位、4 個函式）；舊的 set_rounds／next_round 應該不在了
select 'column' as kind, column_name as name from information_schema.columns
 where table_schema='public' and table_name='game_tables' and column_name in ('turn_order','turn_idx','round_no','turn_seq')
union all
select 'function', proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace
 where n.nspname='public' and proname in ('game_table_round_setup','game_table_end_turn','game_table_round_again','game_table_round_clear');
