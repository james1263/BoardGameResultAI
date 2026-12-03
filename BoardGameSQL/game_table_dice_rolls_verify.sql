select
  (select count(*) from information_schema.tables where table_schema='public' and table_name='game_table_dice_rolls') as table_ok,
  (select count(*) from pg_proc where proname in ('game_table_roll','game_table_clear_rolls')) as fn_count_should_be_2,
  (select count(*) from pg_publication_tables where pubname='supabase_realtime' and tablename='game_table_dice_rolls') as realtime_ok,
  (select count(*) from pg_policies where tablename='game_table_dice_rolls') as policy_ok;
