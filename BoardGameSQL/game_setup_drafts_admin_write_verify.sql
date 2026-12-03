-- 驗證：應該列出 2 條政策（helper read setup draft、admin write setup draft）
select policyname, cmd from pg_policies where schemaname='public' and tablename='game_setup_drafts' order by policyname;
