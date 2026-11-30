-- 還原：先還原 admin_pending_count（舊版，只算 game_errata 與 rule_submissions），再刪函式與表
create or replace function public.admin_pending_count()
 returns integer
 language plpgsql stable security definer set search_path to ''
as $function$
begin
  if not public.is_admin() then return 0; end if;
  return (select count(*) from public.game_errata where status = 'pending')::int
       + (select count(*) from public.rule_submissions where status = 'pending')::int;
end $function$;

drop function if exists public.submit_term_suggestion(text, text, text, text);
drop function if exists public.get_my_term_suggestions();
drop function if exists public.delete_my_term_suggestion(uuid);
drop function if exists public.admin_get_term_suggestions();
drop function if exists public.admin_review_term_suggestion(uuid, boolean, text);
drop table if exists public.game_term_suggestions;
