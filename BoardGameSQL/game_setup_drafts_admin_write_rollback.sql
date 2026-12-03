-- 還原：拿掉管理者寫入政策（回到只有讀取政策）
drop policy if exists "admin write setup draft" on public.game_setup_drafts;
