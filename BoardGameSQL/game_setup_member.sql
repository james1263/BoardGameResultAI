-- 成員協助設定第 3 步（資料庫）：鎖改 5 分鐘、解鎖、鎖定狀態讀取、成員寫入
-- 前提：game_setup_drafts／game_setup_locks 與 game_setup_lock、game_setup_can_help 已存在。
-- 規則：成員（已按加入）只能改自己持有「未過期的鎖」的那個工具欄位（資源 res_rows、計分 score_rows、骰子 dice）；
-- 標題、工具勾選、玩家名單只有管理者能改（走原本的 admin write setup draft 政策）。

-- 1) 鎖 5 分鐘沒動作就視為過期（原本 15 分鐘）；前端編輯中每 60 秒呼叫 game_setup_lock 續約
create or replace function public.game_setup_locked_by_other(p_gathering uuid, p_bgg text, p_tool text)
 returns boolean
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  select exists (
    select 1 from public.game_setup_locks l
    where l.gathering_id = p_gathering and l.bgg_name = p_bgg and l.tool = p_tool
      and l.user_id <> auth.uid()
      and l.locked_at > now() - interval '5 minutes'
  );
$function$;

-- 2) 解鎖：本人放自己的鎖；管理者可強制放任何人的鎖。p_tool 為 null＝這款所有工具
create or replace function public.game_setup_unlock(p_gathering uuid, p_bgg text, p_tool text default null)
 returns void
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if coalesce(public.is_admin(), false) then
    delete from public.game_setup_locks
    where gathering_id = p_gathering and bgg_name = p_bgg
      and (p_tool is null or tool = p_tool);
  else
    delete from public.game_setup_locks
    where gathering_id = p_gathering and bgg_name = p_bgg
      and user_id = auth.uid()
      and (p_tool is null or tool = p_tool);
  end if;
end $function$;

-- 3) 讀這款遊戲目前有效的鎖：[{tool, name, mine, at}]；名字規則同 get_game_room_preview
create or replace function public.get_game_setup_locks(p_gathering uuid, p_bgg text)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to ''
as $function$
declare
  v_uid uuid := auth.uid();
  v_admin boolean := coalesce(public.is_admin(), false);
begin
  if v_uid is null then return '[]'::jsonb; end if;
  if not public.game_setup_can_help(p_gathering, p_bgg) then return '[]'::jsonb; end if;
  return coalesce((
    select jsonb_agg(
      jsonb_build_object(
        'tool', l.tool,
        'name', case
                  when v_admin or l.user_id = v_uid or not coalesce(p.hide_in_lists, false)
                    then coalesce(p.nickname, '（未命名）')
                  else '匿名玩家'
                end,
        'mine', l.user_id = v_uid,
        'at', l.locked_at
      )
      order by l.tool
    )
    from public.game_setup_locks l
    left join public.player_profiles p on p.id = l.user_id
    where l.gathering_id = p_gathering and l.bgg_name = p_bgg
      and l.locked_at > now() - interval '5 minutes'
  ), '[]'::jsonb);
end $function$;

-- 4) 成員存這個工具的內容：要持有未過期的鎖；順便把鎖續約
--    p_tool: resource → res_rows、score → score_rows、dice → dice；p_data 必須是 JSON 陣列
create or replace function public.game_setup_member_save(p_gathering uuid, p_bgg text, p_tool text, p_data jsonb)
 returns void
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'not signed in'; end if;
  if p_tool not in ('resource', 'score', 'dice') then raise exception 'bad tool'; end if;
  if not public.game_setup_can_help(p_gathering, p_bgg) then raise exception 'not allowed'; end if;
  if p_data is null or jsonb_typeof(p_data) <> 'array' then raise exception 'bad data'; end if;
  if octet_length(p_data::text) > 200000 then raise exception 'data too large'; end if;
  if p_tool = 'dice' and jsonb_array_length(p_data) > 8 then raise exception 'too many dice groups'; end if;
  if p_tool <> 'dice' and jsonb_array_length(p_data) > 100 then raise exception 'too many rows'; end if;
  if not exists (select 1 from public.game_setup_drafts where gathering_id = p_gathering and bgg_name = p_bgg) then
    raise exception 'draft not found';
  end if;
  if not exists (
    select 1 from public.game_setup_locks l
    where l.gathering_id = p_gathering and l.bgg_name = p_bgg and l.tool = p_tool
      and l.user_id = v_uid and l.locked_at > now() - interval '5 minutes'
  ) then
    raise exception 'lock not held';
  end if;

  update public.game_setup_drafts
  set res_rows   = case when p_tool = 'resource' then p_data else res_rows end,
      score_rows = case when p_tool = 'score' then p_data else score_rows end,
      dice       = case when p_tool = 'dice' then p_data else dice end,
      updated_by = v_uid,
      updated_at = now()
  where gathering_id = p_gathering and bgg_name = p_bgg;

  update public.game_setup_locks
  set locked_at = now()
  where gathering_id = p_gathering and bgg_name = p_bgg and tool = p_tool and user_id = v_uid;
end $function$;

-- 只有登入者能呼叫
revoke all on function public.game_setup_unlock(uuid, text, text) from public;
revoke all on function public.get_game_setup_locks(uuid, text) from public;
revoke all on function public.game_setup_member_save(uuid, text, text, jsonb) from public;
grant execute on function public.game_setup_unlock(uuid, text, text) to authenticated;
grant execute on function public.get_game_setup_locks(uuid, text) to authenticated;
grant execute on function public.game_setup_member_save(uuid, text, text, jsonb) to authenticated;
