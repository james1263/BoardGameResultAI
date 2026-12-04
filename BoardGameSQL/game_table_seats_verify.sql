-- 應該回 4 列：欄位 1 列、三個函式各 1 列（proacl 不可含 anon，應有 authenticated）
select 'column' as kind, column_name as name, data_type as info
  from information_schema.columns
 where table_schema = 'public' and table_name = 'game_tables' and column_name = 'seat_info'
union all
select 'function', p.proname, coalesce(p.proacl::text, '(null)')
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public'
   and p.proname in ('game_table_set_start', 'game_table_pick_seat', 'game_table_seat_done');
