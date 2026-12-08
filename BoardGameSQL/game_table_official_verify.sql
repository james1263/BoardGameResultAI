-- 驗證 game_table_official.sql：預期三列結果 1、1、false、true（共四個值，見註解）。
-- 存在時一定有列：用 count 與 bool 回傳。

-- ① official 欄位存在：預期 1
select count(*) as official_column
from information_schema.columns
where table_schema = 'public' and table_name = 'game_tables' and column_name = 'official';

-- ② game_table_save_setup 只剩 9 個參數的版本：預期 1
select count(*) as save_setup_versions
from pg_proc
where pronamespace = 'public'::regnamespace
  and proname = 'game_table_save_setup'
  and pronargs = 9;

-- ③ 匿名不能執行（預期 false）、登入者可以（預期 true）
select
  has_function_privilege('anon', 'public.game_table_save_setup(uuid,text,boolean,text[],text[],jsonb,jsonb,text[],text[])', 'execute') as anon_can,
  has_function_privilege('authenticated', 'public.game_table_save_setup(uuid,text,boolean,text[],text[],jsonb,jsonb,text[],text[])', 'execute') as auth_can;
