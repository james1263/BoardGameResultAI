select count(*) as should_be_3 from pg_proc where proname in ('admin_edit_final_score','admin_delete_final_score','my_final_score_set_rank_hidden');
select column_name as should_list_rank_hidden_and_admin_edited from information_schema.columns
 where table_name='game_final_scores' and column_name in ('rank_hidden','admin_edited');
select count(*) as should_be_1 from information_schema.tables where table_name='game_final_score_audit';
select pg_get_function_result(p.oid) as should_contain_out_id_and_out_rank_hidden from pg_proc p where proname='get_my_gathering_scores';
