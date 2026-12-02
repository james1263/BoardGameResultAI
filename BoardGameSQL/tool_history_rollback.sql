-- 還原 tool_history.sql（先把骰子紀錄刪掉才能拿回舊的 tool 限制；custom_name 欄位一併拿掉）
delete from public.score_templates where tool = 'dice';
alter table public.score_templates drop constraint if exists score_templates_tool_check;
alter table public.score_templates
  add constraint score_templates_tool_check check (tool = any (array['resource'::text, 'score'::text]));
alter table public.score_templates drop constraint if exists score_templates_custom_name_check;

drop function if exists public.save_score_template(uuid, text, text, jsonb, boolean, boolean, text, text);
drop function if exists public.get_score_templates(text);

CREATE OR REPLACE FUNCTION public.get_score_templates(p_bgg_name text DEFAULT NULL::text)
 RETURNS TABLE(out_id uuid, out_title text, out_bgg_name text, out_is_official boolean, out_is_shared boolean, out_mine boolean, out_rows jsonb, out_updated_at timestamp with time zone, out_tool text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if auth.uid() is null or not (public.is_vip() or public.is_admin()) then
    return;
  end if;
  return query
  select t.id, t.title, t.bgg_name, t.is_official, t.is_shared,
         (t.owner_id = auth.uid()), t.rows, t.updated_at, t.tool
  from public.score_templates t
  where (t.owner_id = auth.uid() or t.is_shared or t.is_official)
    and (p_bgg_name is null or t.bgg_name = p_bgg_name)
  order by t.is_official desc, (t.owner_id = auth.uid()) desc, t.updated_at desc;
end;
$function$;

CREATE OR REPLACE FUNCTION public.save_score_template(p_id uuid, p_title text, p_bgg_name text, p_rows jsonb, p_shared boolean, p_official boolean DEFAULT false, p_tool text DEFAULT 'score'::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid uuid := auth.uid();
  v_admin boolean;
  v_title text := btrim(coalesce(p_title, ''));
  v_bgg text := nullif(btrim(coalesce(p_bgg_name, '')), '');
  v_tool text := coalesce(nullif(btrim(coalesce(p_tool, '')), ''), 'score');
  v_row jsonb;
  v_owner uuid;
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'not signed in';
  end if;
  v_admin := public.is_admin();
  if not (v_admin or public.is_vip()) then
    raise exception 'vip only';
  end if;
  if v_tool not in ('resource', 'score') then
    raise exception 'bad tool';
  end if;
  if char_length(v_title) < 1 or char_length(v_title) > 40 then
    raise exception 'bad title';
  end if;
  if v_bgg is not null and char_length(v_bgg) > 200 then
    raise exception 'bad bgg_name';
  end if;
  if coalesce(p_official, false) and not v_admin then
    raise exception 'official is admin only';
  end if;
  if coalesce(p_official, false) and v_bgg is null then
    raise exception 'official template needs a game';
  end if;
  if p_rows is null
     or jsonb_typeof(p_rows) <> 'array'
     or jsonb_array_length(p_rows) > 30
     or length(p_rows::text) > 20000 then
    raise exception 'bad rows';
  end if;

  for v_row in select value from jsonb_array_elements(p_rows) loop
    if coalesce(jsonb_typeof(v_row), '') <> 'object' then
      raise exception 'bad row';
    end if;
    if coalesce(v_row->>'kind', '') not in ('count', 'hold', 'score') then
      raise exception 'bad kind';
    end if;
    if char_length(btrim(coalesce(v_row->>'name', ''))) not between 1 and 20 then
      raise exception 'bad name';
    end if;
    if char_length(coalesce(v_row->>'icon', '')) > 12 then
      raise exception 'bad icon';
    end if;
    if coalesce(v_row->>'sign', '') not in ('1', '-1') then
      raise exception 'bad sign';
    end if;
    if coalesce(jsonb_typeof(v_row->'mult'), '') <> 'number'
       or (v_row->>'mult')::numeric not between -1000 and 1000 then
      raise exception 'bad mult';
    end if;
    if coalesce(jsonb_typeof(v_row->'init'), '') <> 'number'
       or (v_row->>'init')::numeric not between 0 and 9999 then
      raise exception 'bad init';
    end if;
  end loop;

  if p_id is null then
    if (select count(*) from public.score_templates where owner_id = v_uid) >= 20 then
      raise exception 'template limit reached';
    end if;
    insert into public.score_templates (owner_id, title, bgg_name, is_official, is_shared, rows, tool)
    values (v_uid, v_title, v_bgg, coalesce(p_official, false) and v_admin,
            coalesce(p_shared, false), p_rows, v_tool)
    returning id into v_id;
  else
    select owner_id into v_owner from public.score_templates where id = p_id;
    if not found then
      raise exception 'not found';
    end if;
    if v_owner <> v_uid and not v_admin then
      raise exception 'forbidden';
    end if;
    update public.score_templates
       set title = v_title,
           bgg_name = v_bgg,
           rows = p_rows,
           tool = v_tool,
           is_shared = coalesce(p_shared, false),
           is_official = case when v_admin then coalesce(p_official, false) else is_official end,
           updated_at = now()
     where id = p_id
    returning id into v_id;
  end if;
  return v_id;
end;
$function$;
