-- 驗證：每一列都一定有結果
select 'seats 新欄位（要 2 列）' as 項目, count(*)::text as 結果
  from information_schema.columns
 where table_schema = 'public' and table_name = 'tool_room_seats' and column_name in ('name', 'left_at')
union all
select '人數限制（要含 between 1 and 15）', pg_get_constraintdef(oid)
  from pg_constraint where conrelid = 'public.tool_rooms'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%player_count%'
union all
select '新函式（要 4 列：create、join、rename_seat、remove_seat）', count(*)::text
  from pg_proc where pronamespace = 'public'::regnamespace
   and proname in ('tool_room_create', 'tool_room_join', 'tool_room_rename_seat', 'tool_room_remove_seat')
union all
select '舊選座函式（要 0）', count(*)::text from pg_proc where pronamespace = 'public'::regnamespace and proname = 'tool_room_claim_seat'
union all
select 'join 參數', pg_get_function_arguments(oid) from pg_proc where pronamespace = 'public'::regnamespace and proname = 'tool_room_join'
union all
select '沒有房主座位的未結束房間（要 0）', count(*)::text from public.tool_rooms r
 where not r.closed and not exists (select 1 from public.tool_room_seats s where s.room_id = r.id and s.user_id = r.owner);
