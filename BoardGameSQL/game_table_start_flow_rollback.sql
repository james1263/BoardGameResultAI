-- 還原規則 208 第①批
do $$
declare r record;
begin
  for r in
    select p.oid::regprocedure as sig
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and p.proname in ('game_table_set_expansions', 'game_table_set_start_done')
  loop
    execute 'drop function ' || r.sig;
  end loop;
end $$;

alter table public.game_tables
  drop column if exists expansions,
  drop column if exists start_done;
