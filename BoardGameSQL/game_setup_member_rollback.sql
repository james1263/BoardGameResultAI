-- 還原：拿掉第 3 步新增的三個函式，鎖時間改回 15 分鐘
drop function if exists public.game_setup_member_save(uuid, text, text, jsonb);
drop function if exists public.get_game_setup_locks(uuid, text);
drop function if exists public.game_setup_unlock(uuid, text, text);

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
      and l.locked_at > now() - interval '15 minutes'
  );
$function$;
