-- 驗證：每一列都一定有結果
select
  (select count(*) from information_schema.columns where table_schema='public' and table_name='game_final_scores' and column_name='items') as items欄位_應為1,
  (select count(*) from pg_proc where proname='get_my_gathering_scores' and pg_get_function_result(oid) like '%out_items%') as 我的分數函式_應為1,
  (select count(*) from pg_proc where proname='get_game_final_scores' and pg_get_function_result(oid) like '%out_items%') as 歷史分數函式_應為1,
  (select count(*) from pg_proc where proname='game_table_save_final' and pg_get_functiondef(oid) like '%bad items%') as 存分數函式_應為1;
