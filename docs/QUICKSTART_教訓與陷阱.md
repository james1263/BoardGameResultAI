# QUICKSTART_教訓與陷阱.md — 通用教訓與技術陷阱（拆自 `QUICKSTART.md` 第 6、7 節）

> 2026-11-30 第二十九次重生拆檔：章節編號沿用原檔、沒有改；各檔放哪幾節見 `QUICKSTART.md` 第 0 節「檔案拆分對照」。
> 用途：AI 動手改程式、改 .md、改資料庫前讀；使用者要傳它（不放 claude.ai 專案也可以，開工時拖進聊天室）。

## 6.（續）與使用者合作的規則：通用教訓
- 通用教訓：
  1. 檢查換行格式用 Python 讀位元組；用 Python 改交付檔時讀寫都要 `newline=''` 保持 CRLF，交付前檢查 `\r\n` 數量；`git diff --stat` 某檔大量變動先用 `--ignore-space-at-eol` 判斷是不是換行字元，仍大量增刪就是別聊天室的實質修改，不要 `git add`、刪行比加行多的檔要看內容、不確定就問、不要自己 `git restore`。
  2. 先覆蓋新檔才 commit 時，核對每個交付檔是否在該次 commit；commit 前查已 push 的檔案有沒有 import 未提交的新檔；使用者重貼的檔案可能是舊版，用 `Select-String` 驗證「新字串存在」並涵蓋「該刪掉的」，括號要和檔案一致（`［］`與`〔〕`不同）。
  3. 「讀取時算」的資料先查實際函式定義；大檔一次只交一個小功能；一次回覆塞太多檔案容易中途用完額度，交付後請他貼 `git status`。
  4. Bilibili 這類第三方站封鎖雲端機房 IP；SQL Editor 整批執行後段出錯時前段也可能回滾；SQL Editor 沒有登入身分，`is_admin()` 會失敗，管理者函式要拆「內部核心＋管理者包裝」才能測。
  5. `Select-String -Path` 不能直接遞迴，要 `Get-ChildItem src -Recurse -Include *.tsx | Select-String ...`；終端機會把長行切斷，判斷以檔案內容為準。
  6. 深色覆蓋寫死色碼前先看實際 DOM；全站有 `h2`、`label` 等深色字規則，新視窗用自己的固定配色、選擇器帶範圍前綴；`--gm-*` 變數只在 `.game-modal.gm-v2` 內有效，新元件要給 fallback；`position: sticky` 加向上 `box-shadow` 會蓋住上方文字。
  7. 改「刪除路徑」類函式時回頭檢查呼叫端（如 `gameCleanup.ts`）；改「刪掉功能」的檔案後一定要 build；「換掉 N 行」要把緊接的舊行一併列出（TS2451 重複宣告）；給「找這行換成這行」前先數清楚有幾處。
  8. 驗證指令跑出「還在」時先確認檔案已存檔；驗證寫入類功能要實際觸發一次；試跑新流程時先看輸出能不能被下一步吃進去（AI 輸出不含 `｜` 格式會匯入 0 筆，所以匯出結尾附【輸出要求】）。
  9. 新資料表要同步 `privacy.html`、刪帳號函式與垃圾桶清理，SQL 欄位假設先查 `information_schema.columns`；文件裡的外部上限數字標〔未驗證〕，要用時再查官方頁並標日期。
  10. 專案裡的 `.md` 副本可能是舊版，改 `生成後.md` 前先看副本的更新次數與日期，對不上以使用者貼的 `git log` 為準。
  11. 同一詞重搜會吃前端 `cache`，測搜尋要先 F5；規則助手改動要區分搜尋端與顯示端。
  12. 新檔案放錯資料夾會造成 TS2307 連鎖錯誤：交付新檔後請使用者 `Get-ChildItem` 確認路徑，build 一次出現大量 `implicitly has an 'any'` 通常只是 import 找不到，先修最前面的 TS2307；全站覆蓋式樣式要確認是 `App.tsx` 最後一個 import。
  13. 各聊天室的設計可能互相矛盾：合併時先查哪一版已 push，兩邊都標出來請使用者決定；交付新管理功能時若沒看過 `AdminPanel.tsx`，先放頁尾獨立元件；`GameQa.tsx` 這類 AI 沒看過的檔案不要憑空改。
  14. 規則書內容類教訓與合作交付教訓（來源標註、文件矛盾、檔名不等於內容、FAQ 出處、同款兩聊天室、詞庫清單、限流、回報數量用腳本數、`present_files` 沒收到、幫忙 push 等）全部在 `快速複習.md` 第 3 節。
  15. 文件合併重生時要核對 `快速複習.md` 4.A 有沒有漏款（第十五次發現姬路城、沙丘、布拉格、阿亞爾只在 `生成後.md` 3.3 有紀錄，已補進 4.B.1）。
  16. 合併重生逾期（更新次數超過 3）時，下次開工先做重生，不要再疊增補；重生前不要把更新次數歸零。第十六次重生一次清掉逐款待辦與流水帳（所有款都已 push），保留各款待回答清單。第十七次重生也是逾期（更新次數 4）才做；第十八次在更新次數剛滿 3 時就做，並先 push 完爬梯子那批再重生；第十九次又逾期（更新次數 5）才做；第二十次在更新次數剛滿 3 時就做，使用者先要求更新 `生成後.md`、再要求重生。
  17. 使用者描述與截圖對不上時，先說出截圖看到的數字並請他再截圖確認，不要照敘述找原因；程式用字（「已過期」）可能和使用者說的（「已到期」）不同，先請他貼原文再搜；沒有實測資料時不要連續猜卡頓原因，請他用 Chrome Performance（CPU 6x slowdown、手機寬度）錄製並截最長的 Long task。
  18. 改資料庫函式前先請使用者匯出線上定義並存成備份檔；驗證「要有資料才看得到」的規則用 `do $$ ... raise exception ... $$` 回滾測試、不留假資料；改完用前後快照比對所有人的數字；SQL 要貼到 Supabase SQL Editor，不是 PowerShell。
  19. 搜尋指令別用 `-Include *.ts`（訊息格式會吃掉星號），改用 `Get-ChildItem src -Recurse -File | Where-Object { $_.Extension -in '.ts','.tsx' } | Select-String ...`；搜「join=」會誤中 `strokeLinejoin=`；刪按鈕時連只給它用的函式一起刪（TS6133），刪頁尾入口前確認別處有同功能入口；React hook 要放在元件提前 return 之前；「看過就消失」的規則存在瀏覽器（`seenNew`），改成強制顯示要明確繞過；給 `git add` 前先確認實際路徑（`LoyaltyAdmin.tsx` 在 `src\`）。
  20. 2020 年以後的表情符號（如 🪜）舊系統會顯示方框，圖示優先用自畫 SVG 或 2016 年前就有的符號；新視窗樣式用 `.gt-root.gt-root` 疊兩個 class 提高權重，避免被深色模式覆蓋；兩個視窗接力開啟時先關前一個、稍等（約 0.35 秒）再開下一個，避免同時改瀏覽紀錄。
  21. 榜單兩個數字不一致時，先數各自的來源（已玩標記、`game_ratings`、`ranking_engine` 整數條件），不要假設都來自評分表；管理者的分數從 CSV 的 Ranking engine 換算（排名 ≤50 給 9 分、≤65 給 8 分），不在 `game_ratings`；Ranking engine 有小數（如 50.5）會被榜單排除。
  22. 手指長按後直接滑動的手勢，按鈕要設 `touch-action: none`，否則瀏覽器會搶去當捲動；長按與短按、右鍵要分開判斷（長按前移動超過約 10px 視為捲動、不算長按）。同一檔連做兩批時，後一批交付整檔並包含前一批，使用者只要覆蓋一次，但 build 與實測要分開記錄，不要因為整檔覆蓋就當成都驗證過；匯出名稱或路徑是猜的新 import（如 `GameTools.tsx` 的 `supabase`）要提醒 build 若出現 TS2305／TS2307 就是它。
  23. 整批拿掉已 push 的功能：請使用者先 `git restore` 丟掉未提交半成品，再 `git revert --no-commit <commit>` 還原進暫存區，build 通過後一次 commit／push；資料庫端等網站部署完才 drop（順序＝觸發器 → 函式 → 表 → 欄位），先前端、後資料庫，drop 後用查詢確認 0 列；給 `git add` 的路徑要先對照實際檔案位置（`join-by-code.css` 在 `src\styles\`，曾寫錯）。大功能在 push 前先確認去留（這次房號 push 後又移除）。
  24. 新增 npm 套件的批次，commit 要同時 add `package.json` 與 `package-lock.json`，TypeScript 專案可能還要裝 `@types/...`，容器沒網路只能給指令；使用者抱怨某操作要捲到最下面時，優先把區塊搬到上方並重編號，不在兩處放重複按鈕；搬大段 JSX 用 Python 整檔處理並檢查 CRLF 與括號邊界，交付整檔時要把使用者先前手動加的改動一併包進去，避免覆蓋；使用者看到方案後常重新想整體方向，別的 AI 的規格寫「已確認」也要找使用者原話；新容器 `bash` 不吃 `cp /路徑/{a,b}` 大括號展開。
25. 給「找這一行、換成這幾行」時，若新內容的最後一行就是原本那一行（新段落貼在它前面），要明講「原本那行不要留」，並給驗證指令 `Select-String -Pattern "函式名"` 確認只剩 1 行；這次 `deleteGathering` 被留了兩行造成 TS1005 `'}' expected`，診斷法＝用 `Select-String` 數各函式宣告出現幾次。
26. PowerShell `Get-Content` 顯示中文變成 `??` 常只是終端機編碼；用 `Get-Content 檔 -Encoding UTF8` 確認，build 通過、網頁中文正常就沒事。
27. 管理者函式拆「內部核心（revoke 前端）＋管理者包裝」才能在 SQL Editor 測；plpgsql 回傳欄位用 `out_` 前綴避免和表欄位同名；批次摘要函式用 `cross join lateral` 呼叫逐場核心函式；新資料庫函式存檔可用 PowerShell here-string（`@' ... '@ | Set-Content -Encoding UTF8`），建立後用 `Get-ChildItem` 看 Length 不是 0。
28. 同一天可能有 2～3 場聚會、玩家可能參加多場：集點以日期為單位（`loyalty_day_status` 用 `group by gathered_on`），房間功能一律改用聚會 id。
29. 盤點階段先用「只讀」查詢（欄位、政策、函式定義、全專案搜尋）再列風險與預設值，一次只請使用者貼一段。
30. 改資料庫函式的回傳型別：先貼出線上定義與 `select proacl from pg_proc where proname = '函式名';` 記下原權限，備份舊版成 `xxx_before_xxx.sql`，`drop function if exists` 再 `create`，並重新 `revoke`／`grant`；順序＝先改資料庫、再部署前端；改完用同一句 `proacl` 查詢驗證。函式參數型別不確定時用 `select oid::regprocedure from pg_proc where proname in (...);` 查實際簽名，不要憑印象（`is_admin_user` 是 `(uuid)`）。
31. 入口位置要照使用者已決定的做，不要自己統一放一處（這次 AI 把卡片放在俱樂部給所有人看，被問「為什麼非管理者的入口不是在聚會裡面」才改回）；做完先對照決定再交付。
32. 新元件若需要的現有 hook 是 AI 沒看過的檔（如 `useMyGatherings.ts`），改在元件內直接呼叫已知定義的 RPC，不要猜 hook 欄位；新視窗要同時給淺色與深色配色。
33. 兩個視窗接力（房間視窗按評分 → 評分視窗）：先關前一個、`setTimeout` 約 350 ms 再開下一個，並在元件卸載時清掉計時器。
34. 使用者說要離開、請 AI 幫忙 push：AI 不能執行，直接給一整段可貼進 PowerShell 的 `git add（指定檔）→ commit（中文）→ push → git log --oneline -3`，並提醒不要 add `生成後.md`。
35. Supabase SQL Editor 一次只顯示「最後一段查詢」的結果：驗證用的多段查詢要拆開一段一段跑，或每次只給一段。
36. 玩家 id 不在 `get_gathering_detail` 的回傳裡：要在房間裡用 user id 做功能（順序、剩餘時間）必須新增唯讀函式（`get_room_players`），名稱隱藏規則照既有函式逐字照抄，先請使用者貼線上定義再寫，不要憑印象。
37. 使用者問「某選項是什麼意思」時，先用具體情境講清楚再請他選；他回「照建議」前不要預設他懂 A／C 的差別。
38. 容器被限流時不要憑記憶重寫 .md：先給「找這段、換成這段」的更新，恢復後用腳本在使用者上傳的目前版本上增補（保留 CRLF）；專案副本與使用者上傳的 `生成後.md` 可能版本不同，先比對。
39. 容器有 `tsc`（沒有 React／Supabase 型別），交付前可複製到暫存資料夾用 `--noEmit` 檢查語法與未使用變數，過濾掉 TS2307、TS7006、TS7026 這類缺型別的雜訊；仍要使用者跑 `npm.cmd run build`。使用者上傳的 `GameTools.tsx` 是 LF（`QUICKSTART.md` 寫 CRLF 的檔案不一定如此，先用 Python 數 `\r\n`），git 的 LF→CRLF 警告可忽略。
40. 新增依賴「是不是 VIP」的前端功能，沒有現成 hook 時，用 `supabase.rpc('is_vip')` 與 `rpc('is_admin')` 兩個一起問（任一為 true）。確認視窗找不到 `askConfirm` 的路徑時，用「按第二次確定、3 秒後還原」的兩段式按鈕。手機自訂數字鍵盤的原因：iPhone 數字鍵盤沒有 Enter／下一個鍵（AI 所知）。
41. 使用者提到新想法時，若可能和既有決定衝突（例如規則書 PDF 不公開 vs 公開頁面放規則書截圖），先講衝突與選項再動工。
42. 不要把 `git add`、`commit`、`push` 串成一段指令：`git add` 的路徑有一個不存在，整串會失敗，commit 與 push 都沒發生（這次 `room_timers.sql` 沒有副檔名造成）；先 add、看 `git status`，再 commit、push，最後用 `git log --oneline -3` 確認 `(HEAD -> master, origin/master)`。使用者貼的 status 檔案消失，不代表被丟掉，也可能已 commit，先看 `git log`。
43. 使用者存 SQL 檔時可能沒有副檔名（`room_timers`）：給 `Rename-Item` 之後請他貼 `Get-ChildItem` 確認，再 add。
44. 改 `admin_delete_member` 這類函式：先請使用者貼 `pg_get_functiondef` 與 `proacl`、備份成 `xxx_before_xxx.sql`；型別不變用 `create or replace`，不需重新 `revoke`／`grant`；刪帳號清除計時器這類「多人共用資料」，整列刪除比從陣列拿掉一個人安全（拿掉會讓 `current_index` 位移）。
45. SQL 分段執行、函式簽名變了：先 `drop function if exists 舊簽名` 再建新的；同一段重跑會因新函式已存在報 42723（不是壞掉），所以新函式一律寫 `create or replace`；驗證用 `pg_get_function_identity_arguments(oid)` 看參數、`position('v_tool' in pg_get_functiondef(oid)) > 0` 確認函式內容、`proacl` 確認沒有 anon。
46. 電腦版（如 Windows 10）不認 2020 年以後（Emoji 13+）的符號會顯示方框，連 Emoji 12 也可能壞；內建圖示一律用 Emoji 11 以前，看使用者截圖數方框位置對照清單就能找出是哪幾個；使用者自己貼的新圖示無法防，只在旁邊註明。
47. 使用者貼來的資源／規則整理（尤其別的 AI 或搜尋摘要）若只是「常見例子」，要做成不綁遊戲的通用版，遊戲專屬的等使用者傳規則書；AI 第一次把它做成依遊戲分組，被使用者糾正，之後先問清是「遊戲專屬」還是「通用」。
48. 使用者上傳的 `*_1.tsx` 是複本：覆蓋時用原檔名、不 add；整檔交付前先用 `view` 讀完整檔（含被截斷的中段），不要靠前一版的記憶；整檔交付要把使用者先前手動改過的地方（如 `g.label`）一併包進去。
49. 提前 return 之後，後面同條件的判斷會觸發 TS2367（`status === 'loading'` 已 return 了還有一行「讀取中」）；交付含「提前 return」的修改要自查後面有沒有同條件判斷。使用者說某勾選或畫面「看不懂」時，改成「選填、有資料才出現」；跳過過渡畫面要連「返回」走向一起處理，否則返回會回到空頁（`onExit` prop）。
50. 容器被限流時，使用者要求更新 .md 做不到：先給「找這段、換成這段」的增補文字，恢復後用腳本在使用者上傳的目前版本上增補（保留 CRLF；`規則助手.md` 是 LF）；上傳的 .md 與專案副本可能版本不同，先比對；重生時被搬走的內容用腳本原樣複製，不要憑印象改寫。
51. 每次 commit 前先看 `git status`，確認該批檔案都在 staged（計分表第二批的 `score-sheet.css` 曾漏 add）；做「移除某功能」時先 `Select-String` 查引用再 `git rm`，build 看 TS6133；型別宣告裡沒人解構的選填屬性不會報錯，可保留。開「直接開某個子畫面」的入口要設齊跳轉狀態，返回規則加在 `MyList` 的 `leaveView`。
52. 使用者提新流程時先查現有程式再回答（這次讀 `RoomTimer.tsx` 才說清楚計時器顯示與按鈕）；使用者分不清兩個按鈕（暫停 vs 結束回合）時，改善方向包含畫面上的簡短說明；小 UI 想法（外觀兩選項）若只動一個檔，可順便做，但先講清楚邊界情況。
53. 文件裡「尚未 commit／push」的狀態會過時：使用者回「下一步」時先請他貼 `git status` 與 `git log --oneline -5` 再下結論（4a 其實已 push 為 `1ac4b72`，文件還寫未 commit）。
54. 沒拿到型別檔就不要動工；本機存檔（`localStorage`）結構新增欄位時 `loadStore` 要用 `?? 預設值` 補舊資料；中型檔（`GameTable.tsx`、`gameTable.ts`、`GameTools.tsx`）可直接交完整檔（以使用者上傳的目前版本為底），大檔仍用唯一錨點。小工具「＋」選單清單寫死在 `GameTools.tsx`，加浮動工具要改那份清單與浮動模式畫面。
55. 交付新 CSS 檔要講清楚誰 import 它；`Select-String` 預期行數前後不一致時以實際輸出為準。聊天室可能在額度用完時中斷、最後一則回覆沒送出：接手先請使用者貼 `git status` 並確認哪些檔已放進專案。
56. 貼驗證結果時欄位可能被截掉（`proacl` 曾被截）；寫入函式的 SQL 要立刻存進 `BoardGameSQL\`；Realtime 更新事件沒改的長欄位（jsonb）可能不再傳，前端收到更新要「合併」不要整列取代。
57. 使用者要求「沒紀錄就隱藏某分頁」時先讀程式確認現況（`GameQa.tsx` 的 `showErrata` 本來就只限 VIP／管理者，照原決定改了不會有變化）；先講清楚並給選項，使用者才重新提出完整設計。使用者說「分頁」時可能同時指入口卡片、彈窗內分頁、投稿鈕位置，先複述一次再動工。改名類修改（「AI 回饋」→「我的AI回覆」）要全專案掃字串（`privacy.html`、規則助手、我的投稿、管理端）。刪帳號相關的 `privacy.html` 說明要先查外鍵（`pg_constraint`），`on delete set null` 不能寫成「一併刪除」。
58. 多個聊天室改同一個檔（尤其 `App.tsx`）：AI 不可用自己上次輸出的檔當底；使用者說「用現在最新版」時仍要請他重傳電腦上現在那份；覆蓋前先 `git log --oneline -5 -- 檔名`。2026-11-28 `e6f1092` 就是用舊底版 `App.tsx` 蓋掉別聊天室 `0a60444` 的 Notion 式工具列；修法＝只還原單檔：`git --no-pager show <好的commit>:src/App.tsx | Select-String 關鍵字` 驗證，再 `git checkout <好的commit> -- src/App.tsx`、build、看畫面、commit、push（`b4fa2ed`）。`生成後.md` 也可能有兩條版本鏈，使用者貼來的版本優先。
59. 檢查型別時先確認 `tsc` 真的跑完：新版 `tsc` 不接受 `--moduleResolution node`（TS5108 只印一行就結束，再被 `grep` 過濾會像「零錯誤」）；改用 `--module esnext --moduleResolution bundler`；沒有 React 型別時 `key`、TS2307、CSS import 是雜訊，只看 TS6133、語法錯誤與未定義名稱。build 紅燈先看 `git status`：別聊天室未 commit 的檔案（`TermText.tsx`、`termImage.ts`、`termRegistry.ts`）會造成找不到模組，不是本聊天室改的；commit 一律逐一列檔案路徑，不用 `git add .`。
60. 刪死檔前先用 `Select-String` 看「每一行是什麼」（只看行號分不出命中哪個名字）；`listColumns.ts` 看似死檔其實 `App.tsx` 在用；PowerShell 輸出被分頁器或寬度截斷時，用 `| Out-File 檔名.txt -Encoding UTF8` 再 `Get-Content`，用完刪掉暫存檔、不要 add。
61. 瀏覽器原生 `title` 提示是白底，自製提示是黑底，同時存在會不一致；做自製提示時順手檢查同一按鈕有沒有 `title`。把篩選從篩選面板搬到屬性面板時，要同步 `filterCount`（圖示徽章）的扣除項與 `FilterDrawer` 的 props。
62. 使用者問「下一批」：先請他貼上一批的 build 與 `git log` 結果；`git status` 顯示 `生成後.md` modified 時多半是別聊天室改過，先請他上傳電腦上那份再增補；容器被限流時不憑記憶改檔，先給只讀指令請他貼結果。

63. 兩個聊天室改過同一個整檔（`GameFaq.tsx`）：先請使用者跑 `Select-String -Pattern "只有某一版才有的字"` 確認電腦上現在是哪一版，以已 push 或使用者說的那版為準，另一版作廢並在文件裡明說；不要憑印象覆蓋。
64. `git status` 顯示某檔 modified、但 commit 訊息說已含它：先跑 `git --no-pager diff --stat --ignore-space-at-eol 檔名`，沒輸出＝換行假改動；使用者貼的 `git log` 最上面有 `(HEAD -> master, origin/master)` 就是已 push，不要再叫他 push。
65. 重生時使用者上傳的 .md 在 `/mnt/user-data/uploads/`，專案副本在 `/mnt/project/`，兩邊版本可能不同：用 Python 以 `encoding='utf-8'` 讀（`head -c` 會切斷中文造成輸出失敗），用腳本在現有檔案上增補並對每個錨點加斷言，不整檔重寫。
66. 使用者說「測試都沒有問題」只能解除他提到的項目（這次是羅倫佐與詭宅圖鑑）的〔未驗證〕，其他批次仍標〔未驗證〕；沒貼 build 輸出就不要寫「build 通過」。
67. 新畫面一律引用 `ui-kit.css` 與共用元件（`WantTip`、`SectionHelp`、`FilterSheet`），不要每檔自己寫一套；新視窗先對照 `架構與資料庫.md` 第 19 節的層級表；改共用 CSS（`filter-sheet.css`、`home-toolbar.css`）會同時影響首頁與 BGG 討論篩選面板。要把舊面板關掉時用 `{false && ...}` 暫關、確認沒問題後再刪，並在文件寫明殘留。
68. 使用者貼終端機結果時輸出可能沒貼過來（只貼了指令）：請他再跑一次並存成檔案（`Out-File 檔名 -Encoding UTF8`）再貼；懷疑卡頓但無法錄影時先量資料大小：`Get-ChildItem src\data\faq -Recurse -File | Sort-Object Length -Descending | Select-Object -First 8 Name, Length | Out-File faq-size.txt -Encoding UTF8`，用完刪掉暫存檔、不要 add；CSS `content-visibility: auto` 加 `contain-intrinsic-size` 是零風險的第一步。
69. 輸入框要能「清空再重打」：欄位內部用字串草稿，輸入中允許空白、離開欄位才補回合法值，不要每次輸入都立刻夾回最小值（骰子顆數、骰面數量曾因此無法刪掉 21 前的 1）。
70. Supabase Storage 圖片上傳驗證：用 `select count(*) from storage.objects where bucket_id='term-images' and name like '遊戲資料夾/%'` 數檔案並確認最外層（不含 `/`）為 0；常見錯誤＝檔案放最外層、多一層資料夾、少幾張。圖鑑沒圖的項目也要列進圖鑑（縮圖寫「無圖」），拿掉快速複習重複區塊時不能讓內容消失；效果文字自譯一律標「自譯待核對」。
71. 第 1 項「全站圖示風格統一」與第 7 項「說明收進 !」是長期原則：每改一頁就用 `ui-kit.css`，一次一頁；使用者說「分批」後先列共用樣式規格、使用者確認再傳檔改程式。
72. 容器可能被限流（`Container rate limit reached`）：限流時不憑記憶改檔，先交「打算怎麼改」的清單，恢復後再用 `bash` 讀檔；容器的 `sh` 不吃 `cp /路徑/{a,b}` 大括號展開，改用 `for` 迴圈；用 Python 在 CRLF 檔上改時，取代用的新舊字串都要把 `\n` 換成 `\r\n`，附加到 LF 檔（`ui-kit.css`）的內容不要帶 CRLF（會混用）。
73. 全站搜尋框放大鏡走 CSS（`ui-search`）比逐檔插 SVG 安全：只加 class、不動外層結構；不確定舊 CSS 會不會蓋過時，用 `:root input.ui-search.ui-search` 提高強度並標〔未驗證〕。
74. 型別檢查：複製要改的檔到暫存資料夾，用 `tsc --noEmit --jsx preserve --strict --noUnusedLocals --module esnext --moduleResolution bundler`，缺型別的雜訊（TS2307、TS7006…）濾掉，只看 TS6133 與語法錯誤；這不能取代使用者跑 `npm.cmd run build`。
75. 使用者上傳的檔案若只列路徑、內容沒進對話，先用 `bash` 以 Python 讀（輸出非 UTF-8 時用 Python 解碼、不要 `head -c` 切中文），搜尋 emoji、`title=`、`aria-label` 找要改的控制項；交付時用 Python 在原檔上做唯一錨點取代並保留 CRLF，每個錨點加斷言。使用者貼來的 build 輸出常不標是哪一批：記錄時寫明「AI 依時序判斷」並標〔未驗證〕。
76. 改「點封面開桌」前先讀精靈怎麼寫草稿（`NewGatheringWizard.tsx` 約 425～470 行）；第一桌開桌後草稿會被清掉，要保留的設定得另存成 `preset`（只存這支手機的 `boardgame-room-local|聚會id`）。
77. 搜尋改圖示展開用共用元件 `SearchToggle`＋外層 `ui-stog-host`，放大鏡要是那一列第一個子元素；排序一律用 `SortButton`；新增長按互動要同時加 `user-select: none`、`-webkit-touch-callout: none` 並攔 `onContextMenu`；拿掉「讀取中…」用 `const [, setLoading]` 保留 setter 避免 TS6133。
78. `Select-String -Path src\styles*.css` 少反斜線會沒輸出，要寫 `src\styles\*.css`；暫存掃描檔（`hint-scan.txt`、`nav.txt`、`search-scan.txt`、`sort-scan.txt`、`filter-scan.txt`）用完刪掉、不 add；`*_1.tsx` 是複本不 add。
79. 要在聚會視窗一打開就知道「有沒有被加進桌」，不能靠 `GameTable`（只在房間視窗開著才掛上）：`TodayGatherings` 自己查 `game_tables`／`game_table_players` 並訂閱 Realtime；一般出席者本來就能讀，不用新增函式。把抽屜元件（`MyGatherings`）放進視窗時用選填 `embedded`＋`exitGuardRef`，讓外層在 ×／返回／點外面時詢問「有沒有未存的心得」。
80. 容器 `bash` 的 `cp /路徑/{a,b}` 大括號展開不能用，改 `for` 迴圈；Python 修改後數 CRLF 與 LF 行數確認一致；容器限流時先交「打算怎麼改」清單，恢復後才讀檔；容器額度用完後輸出檔會不見，交付檔當下就要送給使用者。
81. 沒拿到線上函式定義就不改既有函式：加欄位＋新函式，前端合併資料；詢問流程（綁遊戲→名額→存檔→分享）集中成 `saveWithGame`，編輯畫面與開桌設定共用。
82. 全站規則：說明文字預設收進標題旁「!」（`SectionHelp`；沒有標題可掛時用 `GameTable.tsx` 的 `NoteBang`）；狀態訊息（讀取中、找不到、已結束）、設定資料、防誤清警告不算說明。改前掃 `*-hint`、`gtb-muted` 再分類；用 Python 唯一錨點取代並保留 CRLF、每個錨點加斷言。
83. 前一個聊天室說「還沒做」的功能可能早已做好（名詞長按），先讀檔再下結論；比對檔案大小用位元組。
84. 使用者問「這個要不要移走」時，先查每種身分還有沒有入口（管理者沒有導覽列「聚會」，所以「我的聚會」只能對非管理者移走）。
85. 使用者反覆被問「還有哪些畫面」就建進度表檔（`畫面清單.md`），每改完一頁就更新；要改多個大檔又沒有整檔可覆蓋時，給 PowerShell 改檔腳本（`apply-patch.ps1`，檔案要有 BOM、找不到錨點就黃字跳過），用完刪掉、不 add。
86. 合併重生要在更新次數剛滿 3 時就做；拖到 10 次會讓檔案太大、AI 無法直接改檔。下次請使用者先把整套 .md 上傳到聊天室，AI 用腳本在上傳版上增補，不憑記憶重寫。（2026-11-30 第三十次後改為只傳相關檔，見 89。）

87. （2026-11-30 晚）①`pg_get_functiondef(...)` 這類 SQL 要貼到 Supabase 的 SQL Editor，使用者誤貼到 PowerShell 會出現 `Select-Object` 錯誤（`select` 是 PowerShell 別名）；每次請他貼 SQL 前先寫明「貼到 Supabase SQL Editor」，指令（`git`、`Select-String`）才貼 PowerShell。②重構掉搜尋輸入框時，連帶拿掉的 state、輔助函式（如 `NoteForm.tsx` 的 `normalize`）要一起刪，否則 TS6133；這次覆蓋檔已自查，build 通過。③多處各自寫的「搜尋＋候選清單」收成共用元件時，換掉的是 JSX 區塊，不要動呼叫端其他邏輯（`pickGame`、`onChange` 簽名照舊）。
88. （2026-11-30 晚，名詞長按階段②③）①新檔交付要在回覆裡寫完整路徑，並請使用者 `Get-ChildItem src -Recurse -Filter 檔名` 確認只有一份（`termRegistry.ts` 曾放進 `src\lib\`，舊版留在 `src\data\component\`，造成 8 個 TS 錯誤；判斷用 `git status` 顯示 untracked 與檔案大小、日期）。②要在 AI 沒看過的大檔（`RulebookBatchUpload.tsx`）插入新元件時，若插入點在 `條件 && ( … )` 裡，兩個並排元素要用 `<>…</>` 包起來，否則 TS2657；交付說明一開始就寫成包好的樣子。③在已被改過的 HTML／JSX 補文字前先讀插入點前後（上一批 `privacy.html` 插入造成 `<li>` 巢狀錯誤，這批順手修好）。④容器沒有 `tsc` 時沒辦法預先型別檢查，交付說明要明講請使用者 build；容器 `cp /路徑/{a,b}` 大括號展開仍然不能用。⑤資料庫新增函式前，請使用者貼的 SQL 一律寫明貼到 Supabase SQL Editor；驗證查詢設計成「存在時一定有一列」，並用 `position('名稱' in pg_get_functiondef(...)) > 0` 確認既有函式（如 `admin_pending_count`）真的改到。
89. 〔使用者決定 2026-11-30〕合併重生不要要求上傳全部 .md（20 份太耗額度，單一分支開發也沒有多聊天室合併問題）：先請使用者傳 `生成後.md`，依 `QUICKSTART.md` 第 8 節「合併要動哪些檔」對照表與 `生成後.md` 3.3 句尾〔影響：…〕列清單，只請他傳那幾份；腳本只改上傳的檔，沒傳的檔明說「這次沒動」。更新 `生成後.md` 時每條紀錄句尾都要寫〔影響：檔名〕。
90. 把 .md 搬進資料夾：先掃程式有沒有讀 .md 路徑（`git -c core.quotepath=false grep -n "\.md" -- . ":!*.md" ":!package-lock.json"`）；`git ls-files` 預設把中文檔名顯示成八進位跳脫，要看中文加 `-c core.quotepath=false`；用 `Get-ChildItem -File -Filter *.md` 逐檔 `git mv -k 檔名 docs/檔名`（`-k` 略過未追蹤檔，重複檔與暫存檔會留在原地）；搬完 `git status` 應顯示 renamed（R）而不是 deleted＋untracked；搬完文件內所有「放根目錄」的路徑要同步改。
91. `MyList.tsx` 這種長檔改動分多處時，要一次改完所有處（import、狀態、使用處）；只加狀態沒用到會 TS6133、只換元件沒換 import 會留下沒用到的 import。
92. PowerShell 搜尋要寫 `Get-ChildItem src -Recurse | Select-String ...`，`Select-String -Path src -Recurse` 不合法。
93. 全站排序與篩選圖示一律用 `ToolIcons.tsx`，不要各畫各的（第一批各畫各的才會用錯）。
94. 拿掉元件裡某個屬性的用法（例如 `ClubBoard` 的 `onBack`）時，要同時把它從解構拿掉、型別改選填，否則 build 報 TS6133。
95. 容器 bash 不支援大括號展開（`cp {a,b}.tsx` 會失敗），用迴圈；容器限流時讀不到上傳檔，不憑印象改，先請使用者重傳。
96. 使用者說「✕ 是返回上一頁」：✕ 要接各視窗「回上一層」的函式（`leaveView` 等），不是一律 `onClose`；做 ✕ 前先看該視窗返回鍵怎麼處理。
97. PowerShell 找 CSS 置中別用 `Where-Object { $_.Line -match "head|title|h2" }` 過濾（宣告那一行不含選擇器）；用 `Select-String -Pattern "text-align:\s*center" -Context 3,0`。
98. 不要用新增蓋寫 CSS 的方式修樣式（`title-left.css` 就是反例）：舊規則留著會讓瀏覽器讀更多樣式、檔案變大、之後更難找來源；先 `Select-String` 找到原規則直接改，找不到來源才請使用者傳檔，不要猜著疊加。
99. 使用者的版面決定會因實測翻案（✕ 全拿掉 → 電腦版要保留）：一次拿掉全站元件前，先問電腦版與手機版是否都要。
100. PowerShell 腳本改檔一律用 `[IO.File]::ReadAllText/WriteAllText` 加 UTF-8（無 BOM），不要用 `Get-Content | Set-Content`（會把中文、`É`、`–` 變亂碼，`index.ts` 就這樣壞掉，靠 `git checkout -- 檔` 還原）。
101. 刪檔（如 `title-left.css`）前先用 `Get-ChildItem src -Recurse | Select-String` 找所有 import；push 前要有 build 通過的輸出，不能只靠「build 有過」（`a7eb3ab` 刪了檔卻留 import，已 push 的版本 build 失敗，`88aab57` 才修）。
102. 不要叫使用者把長腳本貼進終端機（會被截斷、合併，還會沿用上一段留下的變數，`$p` 還是舊檔路徑）；改交 `.ps1` 檔，存成 UTF-8 含 BOM（Windows PowerShell 才讀得懂中文）；腳本開頭檢查目標檔乾淨、每處修改先確認符合筆數、不對就中止；用完 `Remove-Item` 刪掉、不 add。
103. 快速複習資料夾與 `faq\unofficial\` 資料夾裡的同名檔不是同一個檔（`shackletonBase`／`shackletonUnofficial`），改名後 import 要分資料夾核對。
104. 終端機把中文顯示成問號，肉眼不能用來判斷檔案有沒有亂碼；用 build 加 `git --no-pager grep -n -P "\x{FFFD}" -- src`（沒輸出才算沒有），不要 grep `?`。
105. 同一排兩個元素都有 `margin-left: auto` 會平分剩餘空白（全螢幕鈕被推到標題中間）；靠右排列只讓第一個右側元素有 auto。
106. 確認登入前先畫上次暱稱的提示按鈕，不要用 `disabled`：全站 `button:disabled` 之類的樣式會把它變暗，確認後換成正常按鈕才變亮，看起來像閃爍（`PlayerPanel.tsx`，原因為〔AI 推測，沒看到那條 CSS〕，改後使用者 F5 實測沒問題）；改用 `aria-disabled="true"`、`tabIndex={-1}`、`onClick` 擋掉，外觀跟正式按鈕一樣。
107. 導覽列數字防閃爍（俱樂部）：數字是 `App.tsx` 算好再用 prop 傳給 `TopBar.tsx`，所以提示值（`localStorage` 鍵 `boardgame-club-hint`，存 `{userId,count,points}`）放在 `App.tsx` 包一層（`clubCountShown`、`clubPointsShown`），不用改 `TopBar.tsx`；資料沒回來才用提示，確認登出就清掉，`userId` 對不上不顯示；VIP 點數只在 `vip.isVip && !isAdmin` 時才用提示。使用者沒給檔、AI 不猜著改：先請他貼元件與 hook，查過 `useSessionReady()` 的實際型別（`boolean`）才交付。
108. 合併重複 CSS 規則：逐屬性合併到最後一條、刪前面的；但兩條中間若有 `@media` 改同一屬性（例：520px 的 `.ac-modal` padding），早期屬性搬到後面會蓋過它，要把那條 media 規則一起搬到合併規則後面；交付前把清理前後每個選擇器最後生效的值逐項比對（只比最上層規則，media 另外看）。
109. 別的檔案權重較高的規則（例：`rb-admin-v2.css` 的 `.ac-modal .ac-tabs .ac-tab`）會讓 `vip.css` 同屬性變成死規則，掃描重複要連其他檔案一起看；同一選擇器散在多個 CSS 檔時，先看 `App.css` 的 import 順序（後載入的贏），用 `Get-ChildItem src\styles -Filter *.css | Select-String` 掃全部檔（AI 這次漏看 `tabs.css`）。`fonts.css` 的 `html body * { font-family: ... !important }` 讓其他檔的 `font-family` 都沒作用，可成批刪；`font:` 簡寫其他部分仍有效，要小心。
110. 畫面第一幀閃爍有兩種：資料還沒回來（`localStorage` 存上次值、鍵加 `userId`，只當畫面提示，資料回來覆寫）與圖片備用字（`CoverImage` 的 🎲 先出現，用 CSS 隱藏備用字）；沒用 Network 面板確認瓶頸前，不要先改全站共用元件（`CoverImage`）——預抓封面那次改了兩個檔結果無效，最後還原。
111. AI 這邊 `/mnt/user-data/uploads` 是唯讀，要先複製到暫存資料夾再改；交付檔要保持原本換行（`vip.css`、`MyList.tsx` 等都是 CRLF）；改 CRLF 的 .tsx 時，腳本要先 `replace('\r\n','\n')` 比對、寫回時再轉回 CRLF，用 `newline=''` 直接讀會讓換行不一致而比對失敗。使用者傳來的檔案如果是前一輪 AI 改過的，要用 AI 最新輸出當底（`window-head.css` 用舊上傳檔重寫時差點漏掉前一輪的 `!important`，交付前 grep 確認）。
112. 管理中心這類「每次打開都重抓」的視窗，與其改每個大檔加快取，不如在外層保留內容（`display: contents／none`）＋背景預載＋定期重載，只改一個檔就能讓第二次打開直接有內容。
113. CSS 的 `display: none` 被別條規則（`.ui-iconbtn { display: inline-flex }` 之類）蓋掉時，手機 ✕ 照樣顯示；要用 `!important` 或提高選擇器權重，不要再新增蓋寫檔。
114. `WindowHead` 放進 flex 容器時，根元素要 `flex: 1 1 auto; width: 100%`，否則只有內容寬度、工具圖示會緊貼標題不靠右（抽屜有 `> .ui-whead` 專用規則，管理中心沒有）。
115. 刪「沒人 import」的 CSS 檔前，先比對選擇器（它的每個選擇器在別檔是否都有），並說明這只比選擇器、沒比屬性值，刪完要看畫面；AI 這次先說「看到有同名選擇器就可以刪」，判斷太鬆，被使用者的檔案內容糾正。
116. 給 PowerShell 指令不要在雙引號字串裡寫 \"（PowerShell 不認），改用單引號，否則引號不閉合、一直等繼續輸入；`Select-String` 沒有 `-Recurse`，用 `Get-ChildItem src -Recurse -Include *.tsx,*.ts | Select-String ...`；用 `(?!inherit)` 排除字樣在這種寫法下沒作用，不要依賴；使用者傳來 `xxx_1.css`（重複檔）先比對內容，相同就請他刪掉、不要 add。
117. 找「沒人用的 class」：①掃描範圍只能是 .tsx／.ts，不能把其他 .css 算進去，且要用「前後不接字母數字連字號」的整詞比對；第一次用子字串比對加全部檔案，813 個 class 只找到 2 個沒人用，太寬鬆，第二次嚴格掃描找到 182 個。②先列出程式裡 `` `前綴-${x}` `` 與 `'前綴-' + x` 的拼接前綴，凡以這些前綴開頭的 class 一律歸「可疑」、不自動刪。③刪規則時選擇器串只拿掉死的那幾個，`:not(.死class)` 不算死；刪完要比對括號數量與每條活選擇器最後生效的值。④規則被刪光的區段註解要一併刪，但連續的區段標題與說明註解是路標，要留。
118. 批次刪沒人用的 CSS class 的做法：寫腳本解析（括號層級、`@media`、`:not()`）、選擇器串只拿掉死的那幾個、整串死才刪規則、刪完比對 `{` 與 `}` 數量與檔案大小；交付時列出「沒刪」的前綴與原因；拼接前綴檢查指令只讀 .ts／.tsx、不讀 CSS，所以先覆蓋或後覆蓋結果一樣，給指令時寫清楚它讀哪些檔，不要說「覆蓋前先跑」讓使用者以為順序有影響。
119. 容器檔案工具被限流時，只能依使用者貼的輸出判斷，不能說「已確認檔案內容」；先說明哪些檔還沒讀，不要憑印象改，工具恢復後再掃（`vip.css` 這類剛傳的檔案要等工具恢復）；用 Python 讀取，`bash` 裡 `head -c` 切到中文會產生非 UTF-8 輸出而失敗。
120. 整排圖示靠右、順序反過來，優先用 `flex-direction: row-reverse`（外層與各小群組都加），DOM 順序已是「由右到左」時不必動 tsx；絕對定位蓋在某圖示旁的搜尋框，`left`／`right` 要跟著反過來。
121. 把子元件的工具圖示放進外層視窗標題列：外層在 `headerExtra` 放 `<span ref={setSlot} className="xxx-head-slot" />`（CSS `display: contents`），子元件新增 `toolSlot` 參數用 `createPortal` 放進去；`toolSlot === undefined` 時退回原位置，避免別的使用處圖示消失；不需要動外層元件的標題列結構。
122. 使用者說「那幾個不要 add 的檔我確定可以 push」時照他說的 add，但先 `git status` 確認仍是 modified、帶 .ts 的先 `npm.cmd run build`；那是別聊天室改的資料檔，`index.ts` 登記與格式要對得上。
123. 判斷 CSS class 有沒有人用，只比對完整名稱不夠：class 常在 tsx 用樣板字串拼出來（`game-art-${game.id}`、`view-${viewMode}`、`mrh-${row.status}`），要直接搜前綴字串本身（`Select-String -SimpleMatch 'mrh'`），連片段都沒有才算死規則。
124. PowerShell 掃描指令不要加 `Select-Object -First N` 就下結論（前 N 筆可能被別的命中佔滿）；貼多行指令結尾不要帶空行，否則會停在 `>>` 續行、整段沒執行（Ctrl+C 跳出後分段貼）。
125. 只刪「選擇器清單中的一項」和「整條規則」要分開處理，改完用 `git --no-pager diff` 看那個檔（清單最後一項後面要接 `{`）；結果出現名字相近的行（`.mrh-sortrow`）先確認是不是誤報。
126. 防閃爍不要用「確定前先隱形」：會變成「整排消失再出現」，比逐顆冒出來更怪。照上次的樣子先畫（記住上次有沒有登入與身分，確定後再覆寫），跟暱稱、俱樂部數字同一套。
127. 把元素從一邊搬到另一邊（暱稱從右上搬到左上），要一起檢查「往哪邊展開」的東西（帳號選單 `right: 0` 要改 `left: 0`）與「推到右邊」的 `margin-left: auto` 跟著誰。
128. 改資料庫函式簽名（多一個參數、多一個回傳欄位）要先 `drop function` 舊簽名再建新的，並存 rollback 檔；骰子等新種類寫進同一張表時，舊的讀取函式要先排除（`loadTemplates` 排除 `tool = dice`），否則會被當成計分表顯示。
129. 刪掉畫面區塊後，逐一檢查「只在那個區塊用到的」變數、props、import、函式（例如拿掉玩家名字框後的 `currentName`、`setPlayers`、`WS_*` 常數）：用 `Select-String` 搜名字，不要等 build 報 TS6133；交付前先自己 grep。
130. build 通過不代表功能有作用：選填 props（`onToggleFull`）沒傳也會過；交付含新 props 的功能時，除了 build，還要給 `Select-String` 驗證「呼叫端有傳」，並請使用者實際點一次。
131. iPhone 的數字鍵盤（`inputMode="numeric"`）沒有 Enter／確定鍵，「按確定跳下一格」做不到；要靠鍵盤上方自己的工具列（`visualViewport` 算位置、按鈕 `onMouseDown` 取消預設避免搶焦點、`createPortal` 到 body）。要把樣式寫在 `.gt-root` 外面，深色另寫。
132. 中文圓體（粉圓）通常只有一個字重，網站裡的 `font-weight: 700／800` 會變成瀏覽器合成的粗體，看起來糊或太粗；字檔很大要自己託管並 `font-display: swap`；缺字會退回備援字體，`--app-font` 要寫好備援（動工前查官方授權頁）。
133. 容器裡看含中文的檔案用 Python 讀寫（以位元組讀、`utf-8` 解碼、保留 CRLF），不要用 `cut -c`、`head -c`、`tail -c`（按位元組切、會切斷中文，輸出會變成無效 UTF-8 整個吃掉）。
134. 標題列搬家前，先用 `Select-String` 找出各畫面真正畫「＋」與搜尋的檔：玩錯紀錄、詞庫的工具列在 `ErrataAdmin.tsx`、`GlossaryAdmin.tsx`，標題列位置卻要從上層 `RulebookBatchUpload.tsx` 往下傳，只看一個檔會漏。外層視窗給位置、內容檔用 `toolSlot` 加 `createPortal` 放進去（做法範本＝`MemberAdmin.tsx`）。
135. 搬到標題列時先保留 `toolSlot === undefined` 的備用分支（沒傳位置就照舊放內容區），等手機確認全部走新位置，再一起刪備用分支與舊 CSS（規則 13）；刪之前用 `Select-String` 確認舊 class 沒人用。
136. 額度快用完時，先請 AI 更新 `生成後.md`（計數、待辦），不要等最後；容器被限流寫不出檔時，先把要貼的段落貼在對話，之後再產生檔案，不要硬重試。
137. 名稱同名不同物要寫清楚：`WsKind` 的 `'timer'`（單機倒數計時器，工作區工具）與 `NewGatheringWizard.tsx`／`gameTable.ts` 的 `'timer'`（房間多人同步計時器，`RoomTimer.tsx`）是兩個東西；動手前先確認指哪個。
138. 新元件要沿用別的元件的 CSS class（例如 `tr-*`）時，先用 `Select-String -Path src\styles\*.css -Pattern "tr-backdrop"` 找出定義在哪個檔再 import，不要憑檔名猜；那份 CSS 若只在別的元件載入，換個地方用就沒有樣式（這次 `tr-*` 在 `today-room.css`，不在 `room-timer.css`）。
139. 資料表只開 SELECT 政策、寫入靠 `security definer` 函式時，新功能優先做「獨立新表＋新函式」，不去改沒看過線上定義的既有函式；先請使用者貼相關函式（例如 `game_table_visible`、`get_room_players`）看管理者與出席者的判斷寫法，新函式照同樣寫法。
140. Supabase SQL Editor 一次執行多段查詢只顯示最後一段的結果；驗證查詢要一段一段跑，或把多項合成一個查詢（例如 `select (select count(*) …) as tables, (select count(*) …) as functions`），否則看不出前面幾項有沒有成功。
141. 使用者提出的規則要再問「是哪一個入口」：這次「聚會連結上限 +1」只用在今日聚會視窗的新增成員（連結已發出才臨時加人），聚會設定頁的手動加入因為先於設定上限，使用者決定維持不變。
142. 深色模式：加「選中／on」狀態的淺色底時，同一個選擇器在 `dark-theme-all.css` 也要有深色版，否則字是淺色、底還是淺色就看不到（這次 `.ngw-results button.on`）；新增狀態樣式後用 `Select-String -Path src\styles\dark-theme-all.css -Pattern "選擇器"` 確認有對應規則。
143. 給使用者的指令不要留 `<…>` 占位符：PowerShell 會把 `<` 當重新導向運算子而整段不執行（`git add <路徑>` 這次就失敗）；路徑不確定時先給 `Get-ChildItem -Path src -Recurse -Include 檔名 | Select-Object -ExpandProperty FullName` 查，再寫完整指令。

## 7. 技術提醒與陷阱（去重）
1. plpgsql 函式建立成功不代表能執行；欄位名稱先查 `information_schema.columns`；`player_profiles` 主鍵是 `id`；搜尋失敗排查＝F12 Console／Network Response。
2. `search_rulebook_chunks` 已改過十次（現行 v10：`(p_bgg_name, p_query, p_alt default null)`），改前先匯出線上定義；回傳型別或參數變了先 `drop function if exists` 再 `create`，並重新 `revoke`／`grant`。
3. 新增以 `bgg_name` 為鍵的表要同步垃圾桶清理（`cleanupGameData`）、通則（RLS、`revoke`、anon 無權限）、刪帳號 `admin_delete_member`、`privacy.html`。
4. 新增待審類型要同步 `admin_pending_count()`、`PENDING_CHANGED_EVENT`、`privacy.html`；統計函式要排除 `reference_only`。
5. `gathering_games` 對已移除列 insert 會撞主鍵；改 `loyalty_day_status` 不要加 `removed_at is null`。
6. 管理者判斷用 `is_admin()`；新函式用 `is_admin() or is_vip()`。
7. 兩個各自呼叫 `useBackClose` 的視窗同時開關疑似多退歷史；流程設計成一次只開一層；`FullScreenPage` 要讓父層一直掛著用 `open` 控制；同一抽屜切 `view` 時要先關再開（`backPaused`）。
8. 提示氣泡 `createPortal` 到 `document.body`；頂端列不可加 `backdrop-filter`／`transform`／`filter`。
9. `useSession` 只有 `SIGNED_OUT` 才接受 `null`；TS6133 是 build 錯誤。
10. `NotePointsFields` 展開狀態只在掛載時決定，切換資料來源用 `key`。
11. 新增篩選條件要同步 `activeFilterCount`、`clearFilters`、`filteredGames`、`missingDataCount`、`filterStorage.ts`、`App.tsx`；刪 CSS class 前掃 `.tsx`／`.ts` 並搜 `${` 動態拼接。
12. 樣式：`vip.css` 最後載入（`App.css` 內）；選擇器對準實際 DOM；`ra-large.css` 用 `body` 前綴；手機抽屜停在 `--nav-h` 上方；`dark-theme*.css` 以 `:root[data-theme="dark"]` 開頭並在 `App.tsx` 最後依序 import，`fonts.css` 要是最後一個；`askConfirm` 的 `ac-box`／`ac-input`／`ac-cancel` class 是深色規則的錨點。
13. 手動加入玩家確認流程前端：`TodayRatingFlow.tsx` 完成畫面呼叫 `confirm_my_attendance`、事件 `boardgame-attendance-confirmed`；`useTodayTask.ts`、`LoyaltyCard.tsx`、`MyList.tsx` 的 `ClubPointsCard` 配合。
14. 前端 `upsert` 會先跑 BEFORE INSERT 觸發器；評分完整會自動標已玩，不可用「次數 0」判斷孤兒已玩；新觸發器不得因評分或紀錄變動減少已玩次數。
15. 點數資料來源＝`loyalty_qualified_days`；新增刪除路徑前確認 `bk_loyalty_keep_*` 有涵蓋。
16. `GameCard` 是 `memo`：新增影響顯示的 props 要同步比較函式。
17. 「從子畫面跳寫作畫面、返回回原視窗」：記回程旗標（`recordReturn`、`fromBoard`、`fromGatherings`），`leaveView` 最前面判斷。
18. Edge Function 原始碼放 `supabase/functions/`，不要放 `src\`（Deno 檔會讓 build 失敗）。
19. 刪死檔前先 `Select-String` 掃引用；使用者描述「某流程怪怪的」先分清入口與旗標，同流程多入口抽成共用元件。
20. 雲端 AI／募資：使用者回覆前不寫程式。
21. 規則助手／OCR／FAQ／快速複習相關陷阱：見 `規則助手.md`、`快速複習.md`。
22. 新視窗掛到 `document.body`（`createPortal`）時層級要高過 `.modal-backdrop`（1220）：QR Code 視窗用 1230；視窗內白底黑碼要固定色（深色模式也得能掃），選擇器帶 `.qrd-backdrop` 前綴。
23. 房間視窗與計時器：`RoomDialog` 掛 `document.body`、層級 1230（與 QR 視窗同層，不會同時開）；`room_timers` 存玩家 id（`order_user_ids`、`remaining`），刪帳號 `admin_delete_member` 要清（待做）；Realtime 只在開房間視窗時連線，鎖屏或切走後回到網頁要重讀狀態；計時以伺服器 `now()` 為準、手機用本地時鐘顯示。

24. 計分表與資源計數器：`score_templates`（`owner_id` 外鍵 cascade，刪帳號不用改 `admin_delete_member`）、三個函式只有 authenticated 可執行；`save_score_template` 現為 7 參數（改簽名先 `drop` 舊的）；已儲存範本的數字存 `boardgame-sheet-run|範本id`；圖示一律 Emoji 11 以前；手機用自訂數字鍵盤。細節見 `架構與資料庫.md` 第 12 節與 `連帶關係圖.md` 第 9 節。
25. 遊戲桌 4a：桌子資料只存瀏覽器（結構照「一場聚會多桌」），`GameTable` 掛在 `RoomDialog`（`document.body`、層級 1230）內、只有管理者看得到；4b 要新增桌表、玩家格表（存玩家 id）、Realtime，`admin_delete_member` 以外鍵 cascade 為準、`privacy.html` 補一句，計時器順序改玩家格要改資料庫；離場放聚會層級（欄位未定），動 `gathering_attendees` 前先貼線上定義。「＋ 工具」浮動視窗層級 2000／選單 2100，在小工具視窗之上。
26. 遊戲桌 4b-1：桌子資料在 `game_tables`、`game_table_players`、`game_table_values`（Realtime、前端只讀、寫入走 7 個 `game_table_*` 函式）；`useRoomTables`（`gameTableSync.ts`）合併更新；`game_table_players.user_id` 是 `on delete set null`；`localStorage` 鍵 `boardgame-room-local|<聚會id>`（骰子、離場、設定草稿）；離場欄位、計時器順序、自動關桌未做。細節見 `架構與資料庫.md` 第 13 節與 `連帶關係圖.md` 第 9 節。
 
27. 小工具統一工作區：連動以資源「名稱」對應，改名稱會變「資源已不存在」；`GameTable.tsx` 仍用自己的 `linkedResource`，不是 `PlayView`；`GameTools.tsx` 的 `ToolsButton` 不可加 `title`；每加一個小工具要同步 `toolWorkspace.ts` 的 `WS_INFO`、九格與 `kindOfView`。細節見 `架構與資料庫.md` 第 17 節。
28. 首頁圖示列：每顆按鈕要有 `aria-label`（名字提示靠它）、不可放 `title`；屬性面板的篩選（評分狀態）要同步 `HomeToolbar` props 與 `App.tsx` 的 `filterCount`；`display-control.css` 因 `FilterTags` 在用不可整檔刪；`listColumns.ts` 有人用不可刪。
29. 圖鑑：圖片放私有 bucket `term-images/<遊戲資料夾>/`（檔案直接放資料夾、檔名＝名詞編號、不要多一層或放最外層；上傳後用 `storage.objects` 的 `count(*)` 核對）；新增一款要同步資料檔、`*Terms.ts`、`galleries.ts` 登記（`bggName` 完全一致）與快速複習資料檔拿掉重複區塊；讀取政策 `term images vip read` 的 SQL 尚未存檔；`.zip` 不進 repo。
30. `quickReview/index.ts` 是動態 import 對照表：新增一款快速複習要在對照表加一行；`React.lazy` 的元件各包 `Suspense`、不要包整個畫面；`const` 宣告順序注意 TDZ。
31. 第一批畫面統一：`ErrataBody.tsx` 的 `title`、`footer` 是選填（管理中心也用它，沒傳＝舊行為）；`WantTip` 長按 0.45 秒可能與手機系統選字放大鏡打架〔未驗證〕，要設 `user-select: none`、`-webkit-touch-callout: none` 時先確認不影響複製；`GameQa.tsx` 殘留 `{false && ...}` 舊面板與 `.gqa-fpanel`、`.gqa-chips` CSS 待刪。
32. 全站圖示化：搜尋框用 `SearchToggle`（`ui-stog-*` 在 `ui-kit.css`）、排序用 `SortButton`（`sort-sheet.css`，層級 2200）、說明用 `SectionHelp`；`sort-sheet.css` 末段用 `!important` 蓋掉我的統計 `.cls-sticky`／`.cls-searchbox`／`.ms-head`／`.lb-pages` 的外框與陰影，原 `.cls-*` CSS 沒看過〔未驗證〕；規則助手主搜尋框永遠顯示是唯一例外。

## 8.（續）歷次重新產生紀錄（拆自 `QUICKSTART.md` 第 8 節）
- 更早：前一次重新產生：2026-12-02（第三十四次，合併重生；更新次數滿 3 後由使用者要求「幫我合併」）：動了 9 份檔（`生成後.md`、`QUICKSTART.md`、`QUICKSTART_教訓與陷阱.md`、`架構與資料庫.md`、`架構_聚會房間與小工具.md`、`連帶關係圖_近期新增.md`、`畫面清單.md`、`未來目標.md`、`商業模式.md`；`未來目標_產品路線.md` 已含 13.9、沒動；`架構_前端畫面與圖鑑.md`、`畫面改版_近期.md`、`claude.ai該上傳甚麼.md` 沒傳）；`生成後.md` 兩個計數歸零，3.1 把 ⓪s 設計全文搬到 `架構_聚會房間與小工具.md` 第 25 節、⓪r 做法搬到 `連帶關係圖_近期新增.md` 第 21 節、⓪p／⓪q／⓪r／⓪t／⓪v 縮成只留未完成與〔未驗證〕，新增 ⓪w 現況；3.2 教訓併入 `QUICKSTART_教訓與陷阱.md` 第 6 節 123～133 項；容器沒有 `架構_前端畫面與圖鑑.md`，所以原定的「首頁圖示列第 24 節」改記在 `連帶關係圖_近期新增.md` 第 21 節。
- 更早：前一次重新產生：2026-12-01（第三十三次，合併重生；`生成後.md` 更新次數逾期到 6 才做，使用者要求「開始合併」）：只動 6 份檔（`生成後.md`、`QUICKSTART.md`、`QUICKSTART_教訓與陷阱.md`、`架構_前端畫面與圖鑑.md`、`連帶關係圖_近期新增.md`、`畫面清單.md`）；`生成後.md` 兩個計數歸零，教訓併入 `QUICKSTART_教訓與陷阱.md` 第 6 節 108～122 項。（第三十二次的紀錄已搬到 `QUICKSTART_教訓與陷阱.md` 第 8 節（續）。）
- 更早：前一次重新產生：2026-12-01（第三十二次，合併重生；更新次數滿 3 時做，之後逾期到 6）：只動 8 份檔；`生成後.md` 兩個計數歸零；3.2 的 15 條教訓併入 `QUICKSTART_教訓與陷阱.md` 第 6 節 91～105 項、另加 106～107。（第三十一次的紀錄已搬到 `QUICKSTART_教訓與陷阱.md` 第 8 節（續）。）
- 更早：前一次重新產生：2026-12-01（第三十一次，合併重生；更新次數滿 3 時做）：只動 5 份檔（`QUICKSTART.md`、`生成後.md`、`畫面清單.md`、`連帶關係圖_近期新增.md`、`架構_前端畫面與圖鑑.md`）；`生成後.md` 兩個計數歸零；`QUICKSTART_教訓與陷阱.md` 沒傳，3.2 兩條新教訓留在 `生成後.md`。
- 更早：前一次重新產生：2026-11-30（第三十次，合併重生；更新次數 3 時準時做）：只動 10 份檔（`生成後.md`、`QUICKSTART.md`、`QUICKSTART_教訓與陷阱.md`、`架構_前端畫面與圖鑑.md`、`架構_聚會房間與小工具.md`、`連帶關係圖_近期新增.md`、`快速複習.md`、`畫面清單.md`，另 `BGG討論整理規則.md`、`商業模式.md` 只改檔頭路徑）；`生成後.md` 兩個計數歸零；〔使用者決定〕以後合併只傳相關檔（見下一條）；所有 .md 搬進 `docs\`。`bggName清單.md`、`claude.ai該上傳甚麼.md` 這次沒傳、沒改。
- 更早：最近一次重新產生：2026-11-30（第二十九次，合併重生；更新次數 10，已逾期）：`生成後.md` 兩個計數歸零，3.1 只留還沒做的項目；`bggName清單.md` 補四款；各主文件的增補以「可貼入的段落」交付（容器沒有那些檔，不能用腳本改），使用者貼入後才算完整；`未來目標.md`、`卡表與資源資料蒐集清單.md` 沒收到、沒有動；AI 沒讀過各程式檔，只依 `生成後.md` 與使用者貼的 build 輸出整理，標〔未驗證〕。
- 更早：2026-11-30 同日補做（使用者上傳整套 .md 後）：把「第二十九次重生_併入段落.md」併進各檔，並把大檔拆小（見第 0 節「檔案拆分對照」）；claude.ai 專案仍只放三份。
- 更早：最近一次重新產生：2026-11-30（第二十八次，合併重生；更新次數滿 3 後由使用者要求「更新檔案」）：`生成後.md` 兩個計數歸零，3.1 只留還沒做的項目（⓪f 剩第 1 項「聚會」視窗與成員分頁內部、第 7 項其他說明文字、第三批 10、11、14；⓪ ⓪b ⓪c ⓪d ⓪e ⑤ ⑥ ④ A B C），3.2 教訓併入本檔第 6 節 72～75 項，3.3 只留索引；第 1 項續與第二批併入 `畫面改版.md` 第 11 節、`架構與資料庫.md` 第 20 節、`連帶關係圖.md` 第 15 節；第三批第 8、9 項併入 `畫面改版.md` 第 12 節、`架構與資料庫.md` 第 20 節（`連帶關係圖.md` 第 14 節原已有）；`未來目標.md` 更新 2.1 進度與第 12 節；`規則助手.md`、`快速複習.md` 只加附記；`bggName清單.md`、`卡表與資源資料蒐集清單.md`、`BGG討論整理規則.md` 沒收到、沒有動。AI 沒讀過各程式檔，只依 `生成後.md` 與使用者貼的 build 輸出整理，標〔未驗證〕；`生成後.md` 以使用者上傳的版本為準，與電腦上那份有出入時請先 diff。
- 更早：最近一次重新產生：2026-11-30（第二十七次，合併重生；更新次數滿 3 後由使用者要求）：`生成後.md` 兩個計數歸零，3.1 只留還沒做的項目（⓪f 剩第 1 項其他頁、第二批、第三批，⓪ ⓪b ⓪c ⓪d ⓪e ⑤ ⑥ ④ A B C），3.2 教訓併入本檔第 6 節 67～71 項與第 7 節 31 項，3.3 只留索引；第一批畫面統一併入 `畫面改版.md` 第 11 節、`架構與資料庫.md` 第 19 節、`連帶關係圖.md` 第 13 節；`未來目標.md` 更新 2.1 手機截圖回饋進度與第 12 節；`規則助手.md`、`快速複習.md` 只加附記（含凱美特／旭日 BGG 討論候選指向 `快速上手個個聊天室現況.txt`）；`bggName清單.md`、`卡表與資源資料蒐集清單.md`、`BGG討論整理規則.md` 沒收到、沒有動。AI 沒讀過各程式檔，只依 git 紀錄與 `生成後.md` 整理，標〔未驗證〕。
- 更早：最近一次重新產生：2026-11-29（第二十六次，合併重生；更新次數滿 3 後由使用者要求）：`生成後.md` 兩個計數歸零，3.1 只留還沒做的項目與延續項，3.3 只留索引；圖鑑與名詞圖片併入 `架構與資料庫.md` 第 18 節（第 15 節補一條指向）；聚會視窗、新增聚會 6 步、骰子庫、載入變快、卡頓緩解、BGG 討論篩選併入 `畫面改版.md` 第 10 節；連帶併入 `連帶關係圖.md` 第 12 節；`未來目標.md` 更新 2.1 與第 12 節；`規則助手.md`、`快速複習.md`、`卡表與資源資料蒐集清單.md`、`BGG討論整理規則.md` 只更新附記與進度；`bggName清單.md` 使用者說沒有變，沒有動。AI 沒看到 `galleries.ts` 與 `mansionsOfMadness.ts` 的 diff、也沒讀過各程式檔，只依 git 紀錄與使用者貼的補記整理，標〔未驗證〕。
- 更早：最近一次重新產生：2026-11-28（第二十五次，合併重生；更新次數滿 3 後由使用者要求）：`生成後.md` 兩個計數歸零，3.1 只留還沒做的項目；本聊天室首頁第二輪（刪舊元件、評分狀態搬屬性面板、圖示提示、殘留 CSS）併入 `畫面改版.md` 第 9.0 節、`架構與資料庫.md` 第 14 節、`連帶關係圖.md` 第 11 節；別聊天室小工具統一工作區併入 `架構與資料庫.md` 第 17 節與 `連帶關係圖.md` 第 11 節；名詞長按階段①現況併入 `架構與資料庫.md` 第 15 節；`生成後.md` 舊教訓併入本檔第 6 節 58～62 項、陷阱 27～28；`規則助手.md`、`快速複習.md` 只加附記；`卡表與資源資料蒐集清單.md`、`bggName清單.md` 沒有動。AI 沒讀過別聊天室名詞長按階段①的程式與詭宅怪物資料，只依 git 紀錄與使用者貼的補記整理，標〔未驗證〕。
- 更早：最近一次重新產生：2026-11-27（第二十四次，合併重生；更新次數 4 時才做，逾期一次）：`生成後.md` 兩個計數歸零，3.1 只留還沒做的項目（⑤②③④ A B C）與下一步；首頁 Notion 式第一～三批併入 `畫面改版.md` 第 9 節與 `架構與資料庫.md` 第 14 節；名詞長按設計併入 `架構與資料庫.md` 第 15 節、`規則助手.md` 第 11 節、`未來目標.md` 2.1；A0／A1 原文搬到 `架構與資料庫.md` 第 16 節；`連帶關係圖.md` 補第 10 節並把 AND／OR 預告改為已做；`快速複習.md` 只加附記。「卡表與資源資料蒐集清單.md」「bggName清單.md」這次沒收到，未動。
- 更早：最近一次重新產生：2026-11-26（第二十三次，合併重生；更新次數滿 3 後多做了一次增補才重生）：`生成後.md` 兩個計數歸零；遊戲桌 4b-1、旭日持有、GameTools 計分表、privacy 已補併入 `架構與資料庫.md` 第 13 節；`連帶關係圖.md` 補 4b-1 與規則分頁改版、`localStorage` 鍵 `boardgame-room-local|<聚會id>`；`畫面改版.md` 新增第 7 節規則分頁改版；`規則助手.md` 新增第 10 節名稱變動；`快速複習.md` 附記；`生成後.md` 舊教訓 1～9 併入本檔第 6 節 53～57 項、陷阱 26 併入第 7 節；`未來目標.md` 更新狀態；`bggName清單.md` 沒有新內容，原樣保留。上一次是第二十二次（2026-11-25 深夜）。
