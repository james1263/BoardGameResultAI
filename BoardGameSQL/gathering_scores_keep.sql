alter table public.game_final_scores alter column gathering_id drop not null;

alter table public.game_final_scores drop constraint game_final_scores_gathering_id_fkey;
alter table public.game_final_scores
  add constraint game_final_scores_gathering_id_fkey
  foreign key (gathering_id) references public.gatherings(id) on delete set null;

create or replace function public.gatherings_before_delete_scores()
returns trigger language plpgsql security definer set search_path to '' as $$
begin
  if btrim(coalesce(old.title, '')) like '測試%' then
    delete from public.game_final_scores where gathering_id = old.id;
  end if;
  return old;
end $$;

drop trigger if exists trg_gatherings_before_delete_scores on public.gatherings;
create trigger trg_gatherings_before_delete_scores
  before delete on public.gatherings
  for each row execute function public.gatherings_before_delete_scores();

-- 一次性：清掉現有測試場的舊分數
delete from public.game_final_scores
where gathering_id in (
  select id from public.gatherings where btrim(coalesce(title,'')) like '測試%'
);