drop function if exists public.get_score_template_stats();
drop function if exists public.mark_score_template_temp(uuid);
drop function if exists public.use_score_template(uuid);
alter table public.score_templates drop column if exists use_count;
alter table public.score_templates drop column if exists last_used_at;
alter table public.score_templates drop column if exists is_temp;
