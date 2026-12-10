drop trigger if exists trg_gatherings_before_delete_scores on public.gatherings;
drop function if exists public.gatherings_before_delete_scores();
alter table public.game_final_scores drop constraint game_final_scores_gathering_id_fkey;
alter table public.game_final_scores
  add constraint game_final_scores_gathering_id_fkey
  foreign key (gathering_id) references public.gatherings(id) on delete cascade;