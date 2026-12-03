drop function if exists public.game_table_clear_rolls(uuid);
drop function if exists public.game_table_roll(uuid, text, jsonb);
alter publication supabase_realtime drop table public.game_table_dice_rolls;
drop table if exists public.game_table_dice_rolls;
