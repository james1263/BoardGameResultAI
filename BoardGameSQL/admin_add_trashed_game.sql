-- 垃圾桶直接新增（規則 89）：管理者直接在資料庫建一筆「已移除」的遊戲，不必先上傳再刪除。
-- 還原：admin_add_trashed_game_rollback.sql　驗證：admin_add_trashed_game_verify.sql
-- 只動 board_games 新增一列；不改既有資料、不改既有函式。
create or replace function public.admin_add_trashed_game(
  p_name        text,
  p_bgg_name    text,
  p_cover_slug  text,
  p_reason      text        default null,
  p_removed_at  timestamptz default now()
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name   text := btrim(coalesce(p_name, ''));
  v_bgg    text := btrim(coalesce(p_bgg_name, ''));
  v_slug   text := btrim(coalesce(p_cover_slug, ''));
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_row    jsonb;
begin
  if not public.is_admin() then
    raise exception 'admin only';
  end if;
  if v_name = '' or v_bgg = '' or v_slug = '' then
    raise exception 'name, bgg_name and cover_slug are required';
  end if;
  if char_length(v_name) > 100 or char_length(v_bgg) > 150 or char_length(v_slug) > 150 then
    raise exception 'too long';
  end if;
  if v_reason is not null and char_length(v_reason) > 200 then
    raise exception 'reason too long';
  end if;
  if exists (select 1 from public.board_games where lower(bgg_name) = lower(v_bgg)) then
    raise exception 'duplicate bgg_name';
  end if;
  if exists (select 1 from public.board_games where cover_slug = v_slug) then
    raise exception 'duplicate cover_slug';
  end if;

  insert into public.board_games (
    bgg_name, name, cover_slug,
    link_bgg, link_rulebook_zh, link_rulebook_en, link_faq,
    category, best_players, recommend_players,
    like_emoji, speed_emoji, communication_emoji, unique_emoji,
    player_impact_emoji, complexity_emoji, change_emoji,
    description, removed_at, removed_reason, created_at
  ) values (
    v_bgg, v_name, v_slug,
    '', '', '', '',
    '{}', '{}', '{}',
    '', '', '', '',
    '', '', '',
    '', coalesce(p_removed_at, now()), v_reason, now()
  )
  returning to_jsonb(board_games.*) into v_row;

  return v_row;
end;
$$;

revoke all on function public.admin_add_trashed_game(text, text, text, text, timestamptz) from public;
revoke all on function public.admin_add_trashed_game(text, text, text, text, timestamptz) from anon;
grant execute on function public.admin_add_trashed_game(text, text, text, text, timestamptz) to authenticated;
