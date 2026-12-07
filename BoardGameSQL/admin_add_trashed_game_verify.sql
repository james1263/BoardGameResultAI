-- 預期一列：1、false、true、0、true
select
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'admin_add_trashed_game')                       as fn_count,
  has_function_privilege('anon',
    'public.admin_add_trashed_game(text,text,text,text,timestamptz)', 'execute')               as anon_exec,
  has_function_privilege('authenticated',
    'public.admin_add_trashed_game(text,text,text,text,timestamptz)', 'execute')               as auth_exec,
  -- 函式沒有填到、又必填且沒有預設值的欄位（要 0 個，否則新增時會被資料庫擋）
  (select count(*) from information_schema.columns
    where table_schema = 'public' and table_name = 'board_games'
      and is_nullable = 'NO' and column_default is null
      and column_name not in (
        'bgg_name','name','cover_slug','link_bgg','link_rulebook_zh','link_rulebook_en','link_faq',
        'category','best_players','recommend_players','like_emoji','speed_emoji','communication_emoji',
        'unique_emoji','player_impact_emoji','complexity_emoji','change_emoji',
        'description','removed_at','removed_reason','created_at'))                             as uncovered_required,
  -- category、best_players、recommend_players 都是陣列型別
  (select count(*) = 3 from information_schema.columns
    where table_schema = 'public' and table_name = 'board_games'
      and column_name in ('category','best_players','recommend_players')
      and data_type = 'ARRAY')                                                                  as arrays_ok;
