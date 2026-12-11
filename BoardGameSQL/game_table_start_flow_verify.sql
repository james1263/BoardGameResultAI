-- 驗證規則 208 第①批：應回 4 列，且 ok 全為 true
select 'column expansions' as item,
       exists (select 1 from information_schema.columns
                where table_schema='public' and table_name='game_tables'
                  and column_name='expansions' and data_type='ARRAY') as ok
union all
select 'column start_done default true',
       exists (select 1 from information_schema.columns
                where table_schema='public' and table_name='game_tables'
                  and column_name='start_done' and column_default='true')
union all
select 'game_table_set_expansions (security definer, anon 不可執行)',
       exists (select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
                where n.nspname='public' and p.proname='game_table_set_expansions'
                  and p.prosecdef
                  and not has_function_privilege('anon', p.oid, 'execute'))
union all
select 'game_table_set_start_done (security definer, anon 不可執行)',
       exists (select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
                where n.nspname='public' and p.proname='game_table_set_start_done'
                  and p.prosecdef
                  and not has_function_privilege('anon', p.oid, 'execute'));
