-- 聚會視窗封面預覽：這場聚會的成員，各人玩過這款幾次（user_game_status.play_count）
-- 只有這場的出席者與管理者讀得到；暱稱顯示規則和 get_gathering_detail 一樣（隱藏暱稱者顯示「匿名玩家」）
-- best（歷史最高分）先固定回傳 null：計分表的總分是前端算的（rowPoints），資料庫沒存總分，之後在「結束遊戲」那批再補
create or replace function public.get_game_room_preview(p_gathering uuid, p_bgg text)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to ''
as $function$
declare
  v_uid uuid := auth.uid();
  v_admin boolean := public.is_admin();
begin
  if v_uid is null then return null; end if;
  if not v_admin and not exists (
    select 1 from public.gathering_attendees a
    where a.gathering_id = p_gathering and a.user_id = v_uid
  ) then
    return null;
  end if;

  return jsonb_build_object(
    'members', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'n', case
                 when v_admin or a.user_id = v_uid or not coalesce(p.hide_in_lists, false)
                   then coalesce(p.nickname, '（未命名）')
                 else '匿名玩家'
               end,
          'plays', coalesce(s.play_count, 0)
        )
        order by a.created_at
      )
      from public.gathering_attendees a
      left join public.player_profiles p on p.id = a.user_id
      left join public.user_game_status s on s.user_id = a.user_id and s.bgg_name = p_bgg
      where a.gathering_id = p_gathering
    ), '[]'::jsonb),
    'best', null
  );
end $function$;
