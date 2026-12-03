-- 成員協助設定第 2 步：讓管理者能新增、修改、刪除開桌草稿（game_setup_drafts）
-- 讀取政策 "helper read setup draft" 已存在（管理者或已按加入的受邀成員可讀），這裡不動。
-- 成員的寫入留到第 3 步（要搭配鎖定，用函式限制成員只能改自己持有鎖的部分）。
-- upsert 需要 insert 與 update 權限，所以用 for all（含 delete）。

drop policy if exists "admin write setup draft" on public.game_setup_drafts;

create policy "admin write setup draft"
  on public.game_setup_drafts
  for all
  to authenticated
  using (coalesce(public.is_admin(), false))
  with check (coalesce(public.is_admin(), false));
