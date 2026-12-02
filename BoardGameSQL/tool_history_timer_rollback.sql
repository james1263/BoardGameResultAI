-- 還原 tool_history_timer.sql：拿掉 timer
-- 共 2 段，一段一段執行。

-- ① 先刪掉已存的計時器（不刪的話，下面改約束會失敗）
delete from public.score_templates where tool = 'timer';

alter table public.score_templates drop constraint if exists score_templates_tool_check;
alter table public.score_templates
  add constraint score_templates_tool_check
  check (tool = any (array['resource'::text, 'score'::text, 'dice'::text]));

-- ② 儲存函式還原：把 tool_history.sql 的「② 儲存函式」那一整段（從 drop function 到 $function$; 結束）再執行一次，
--    就會換回沒有 timer 的版本。
