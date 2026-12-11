create or replace function public.get_popular_dedicated_templates(
  p_bgg_name text,
  p_limit integer default 5
)
returns table(
  out_id uuid,
  out_use_count integer,
  out_last_used_at timestamp with time zone
)
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;
  if not (public.is_vip() or public.is_admin()) then
    raise exception 'vip only';
  end if;
  return query
    select t.id, t.use_count, t.last_used_at
    from public.score_templates t
    where t.bgg_name = p_bgg_name
      and t.is_shared
      and not t.is_official
      and not t.is_temp
      and t.owner_id <> auth.uid()
    order by t.use_count desc, t.last_used_at desc nulls last, t.created_at desc
    limit greatest(1, least(coalesce(p_limit, 5), 20));
end;
$function$;