-- 預期：default_is_null 是 true
select column_name, column_default, (column_default is null) as default_is_null
from information_schema.columns
where table_schema='public' and table_name='game_tables' and column_name='expansions';
