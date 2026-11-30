-- 還原 game_terms.sql（會刪掉所有名詞覆蓋值，先確認不需要再執行）
drop function if exists public.get_game_terms();
drop function if exists public.admin_set_game_term(text, text, text, text);
drop function if exists public.admin_clear_game_term(text);
drop table if exists public.game_terms;
