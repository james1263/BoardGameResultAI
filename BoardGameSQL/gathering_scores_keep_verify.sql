select pg_get_constraintdef(oid) as fk_should_contain_SET_NULL
from pg_constraint where conname = 'game_final_scores_gathering_id_fkey';

select is_nullable as should_be_YES
from information_schema.columns
where table_name = 'game_final_scores' and column_name = 'gathering_id';

select tgname as should_have_1_row
from pg_trigger where tgname = 'trg_gatherings_before_delete_scores';

select count(*) as should_be_0
from public.game_final_scores f
join public.gatherings g on g.id = f.gathering_id
where btrim(coalesce(g.title,'')) like '測試%';