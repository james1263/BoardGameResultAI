-- 歷史工具：骰子可存、不在遊戲庫的自訂名稱、同款同工具只留一份（再存＝取代）
-- 在 Supabase SQL Editor 一段一段執行（共 5 段，每段執行完看有沒有紅字再跑下一段）。
-- 還原用：tool_history_rollback.sql

-- ① 資料表：加 custom_name，tool 允許 dice
alter table public.score_templates add column if not exists custom_name text;
alter table public.score_templates drop constraint if exists score_templates_custom_name_check;
alter table public.score_templates
  add constraint score_templates_custom_name_check
  check (custom_name is null or char_length(custom_name) between 1 and 40);
alter table public.score_templates drop constraint if exists score_templates_tool_check;
alter table public.score_templates
  add constraint score_templates_tool_check
  check (tool = any (array['resource'::text, 'score'::text, 'dice'::text]));

-- ② 儲存函式（換成多一個 p_custom_name；舊簽名先刪，不然呼叫會「函式不唯一」）
drop function if exists public.save_score_template(uuid, text, text, jsonb, boolean, boolean, text);

create or replace function public.save_score_template(
  p_id uuid,
  p_title text,
  p_bgg_name text,
  p_rows jsonb,
  p_shared boolean,
  p_official boolean default false,
  p_tool text default 'score',
  p_custom_name text default null
) returns uuid
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_uid uuid := auth.uid();
  v_admin boolean;
  v_title text := btrim(coalesce(p_title, ''));
  v_bgg text := nullif(btrim(coalesce(p_bgg_name, '')), '');
  v_custom text := nullif(btrim(coalesce(p_custom_name, '')), '');
  v_tool text := coalesce(nullif(btrim(coalesce(p_tool, '')), ''), 'score');
  v_row jsonb;
  v_face jsonb;
  v_qty numeric;
  v_owner uuid;
  v_target uuid := p_id;
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'not signed in';
  end if;
  v_admin := public.is_admin();
  if not (v_admin or public.is_vip()) then
    raise exception 'vip only';
  end if;
  if v_tool not in ('resource', 'score', 'dice') then
    raise exception 'bad tool';
  end if;
  if char_length(v_title) < 1 or char_length(v_title) > 40 then
    raise exception 'bad title';
  end if;
  if v_bgg is not null and char_length(v_bgg) > 200 then
    raise exception 'bad bgg_name';
  end if;
  if v_custom is not null and char_length(v_custom) > 40 then
    raise exception 'bad custom_name';
  end if;
  if v_bgg is not null then
    v_custom := null; -- 有對應遊戲庫的遊戲就不用自訂名稱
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

  if v_tool = 'dice' then
    -- 骰子：最多 8 組；每組 1～10 顆、1～20 個骰面（label 1～6 字、qty 1～20，總和 ≤ 20）
    if jsonb_array_length(p_rows) not between 1 and 8 then
      raise exception 'bad rows';
    end if;
    for v_row in select value from jsonb_array_elements(p_rows) loop
      if coalesce(jsonb_typeof(v_row), '') <> 'object' then
        raise exception 'bad row';
      end if;
      if char_length(coalesce(v_row->>'name', '')) > 12 then
        raise exception 'bad name';
      end if;
      if char_length(coalesce(v_row->>'icon', '')) > 12 then
        raise exception 'bad icon';
      end if;
      if coalesce(jsonb_typeof(v_row->'count'), '') <> 'number' then
        raise exception 'bad count';
      end if;
      if (v_row->>'count')::numeric not between 1 and 10 then
        raise exception 'bad count';
      end if;
      if coalesce(jsonb_typeof(v_row->'faces'), '') <> 'array' then
        raise exception 'bad faces';
      end if;
      if jsonb_array_length(v_row->'faces') not between 1 and 20 then
        raise exception 'bad faces';
      end if;
      v_qty := 0;
      for v_face in select value from jsonb_array_elements(v_row->'faces') loop
        if coalesce(jsonb_typeof(v_face), '') <> 'object' then
          raise exception 'bad face';
        end if;
        if char_length(btrim(coalesce(v_face->>'label', ''))) not between 1 and 6 then
          raise exception 'bad face';
        end if;
        if coalesce(jsonb_typeof(v_face->'qty'), '') <> 'number' then
          raise exception 'bad face';
        end if;
        if (v_face->>'qty')::numeric not between 1 and 20 then
          raise exception 'bad face';
        end if;
        v_qty := v_qty + (v_face->>'qty')::numeric;
      end loop;
      if v_qty > 20 then
        raise exception 'bad faces';
      end if;
    end loop;
  else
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
  end if;

  -- 同一個人、同一款遊戲、同一種工具只留一份：再存就取代舊的
  if v_target is null and v_bgg is not null and not coalesce(p_official, false) then
    select id into v_target
      from public.score_templates
     where owner_id = v_uid and bgg_name = v_bgg and tool = v_tool and not is_official
     order by updated_at desc
     limit 1;
  end if;

  if v_target is null then
    if (select count(*) from public.score_templates where owner_id = v_uid) >= 20 then
      raise exception 'template limit reached';
    end if;
    -- 不在遊戲庫的自訂名稱：每人最多 5 份
    if v_bgg is null and v_custom is not null
       and (select count(*) from public.score_templates
             where owner_id = v_uid and bgg_name is null and custom_name is not null) >= 5 then
      raise exception 'custom limit reached';
    end if;
    insert into public.score_templates (owner_id, title, bgg_name, custom_name, is_official, is_shared, rows, tool)
    values (v_uid, v_title, v_bgg, v_custom, coalesce(p_official, false) and v_admin,
            coalesce(p_shared, false), p_rows, v_tool)
    returning id into v_id;
  else
    select owner_id into v_owner from public.score_templates where id = v_target;
    if not found then
      raise exception 'not found';
    end if;
    if v_owner <> v_uid and not v_admin then
      raise exception 'forbidden';
    end if;
    update public.score_templates
       set title = v_title,
           bgg_name = v_bgg,
           custom_name = v_custom,
           rows = p_rows,
           tool = v_tool,
           is_shared = coalesce(p_shared, false),
           is_official = case when v_admin then coalesce(p_official, false) else is_official end,
           updated_at = now()
     where id = v_target
    returning id into v_id;
  end if;
  return v_id;
end;
$function$;

-- ③ 讀取函式：多回傳 custom_name（回傳欄位變了，要先刪再建；仍然不回傳作者）
drop function if exists public.get_score_templates(text);

create or replace function public.get_score_templates(p_bgg_name text default null)
returns table(
  out_id uuid, out_title text, out_bgg_name text, out_is_official boolean, out_is_shared boolean,
  out_mine boolean, out_rows jsonb, out_updated_at timestamp with time zone, out_tool text,
  out_custom_name text
)
language plpgsql
stable security definer
set search_path to ''
as $function$
begin
  if auth.uid() is null or not (public.is_vip() or public.is_admin()) then
    return;
  end if;
  return query
  select t.id, t.title, t.bgg_name, t.is_official, t.is_shared,
         (t.owner_id = auth.uid()), t.rows, t.updated_at, t.tool, t.custom_name
  from public.score_templates t
  where (t.owner_id = auth.uid() or t.is_shared or t.is_official)
    and (p_bgg_name is null or t.bgg_name = p_bgg_name)
  order by t.is_official desc, (t.owner_id = auth.uid()) desc, t.updated_at desc;
end;
$function$;

-- ④ 權限：只給登入者（跟原本一樣，anon 不能呼叫）
revoke all on function public.save_score_template(uuid, text, text, jsonb, boolean, boolean, text, text) from public, anon;
grant execute on function public.save_score_template(uuid, text, text, jsonb, boolean, boolean, text, text) to authenticated;
revoke all on function public.get_score_templates(text) from public, anon;
grant execute on function public.get_score_templates(text) to authenticated;

-- ⑤ 驗證：應該回 2 列，且 save 的參數有 p_custom_name
select p.proname, pg_get_function_identity_arguments(p.oid)
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.proname in ('save_score_template', 'get_score_templates');
