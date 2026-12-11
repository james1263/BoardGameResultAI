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

123. build 型別錯誤 TS2345：`tpl.rows.map(r => ({...r, kind: cond ? 'count' : 'score'}))` 的 `kind` 會被推成 `string`；要寫 `const rows: SheetRow[] = ...map((r): SheetRow => ({...}))`。
124. 使用者說「找不到檔案」時，先確認 AI 交付的檔案是否真的放進專案：用 `Get-ChildItem src -Recurse -Filter "檔名*"` 與 `Select-String -Path src\components\GameTable.tsx -Pattern "GameFullScreen"` 查；不存在就重放，不要在不存在的檔上修 bug。
125. 抽屜／全螢幕層級先查表再定：房間視窗 1230、全螢幕 1240、抽屜 1242、名詞看圖 1250、邀請 1350、確認 2000、快速複習篩選 2950；外殼 portal 到 body 時要自帶 `gtb-root`，因為 `game-table.css` 樣式都掛在 `.gtb-root.gtb-root` 下。
126. 樣式只寫給某容器（如 `.tr-sheet-x .tr-primary`）時，換到別的容器（`.gd-inline-room`）按鈕會掉回預設灰；先查按鈕 class 的選擇器範圍，直接改原規則加選擇器，不要另寫蓋寫檔。
127. 使用者連續補需求時，先拆批並列預設值等「照建議」；需要新資料庫欄位的批次排最後，並先請使用者貼 `information_schema.columns`、`gameTableSync.ts`、`gameTable.ts`。
128. AI 沒有最新的 `生成後.md`／`QUICKSTART.md` 時，不要憑舊版重寫；只交增補段落，請使用者以電腦上現在那份為底。
129. 新增工具種類時，凡用工具名當型別或寫死判斷的地方都要找出來（`Select-String -Pattern "'timer'"`）；2026-12-04 加 `round` 時漏了 `GameTable.tsx` 的 `Step` 與 `NewGatheringWizard.tsx` 的 `SetupKind`（TS2345），資料庫 `game_table_save_setup` 也把工具名單寫死，要一起改。
130. 刪掉舊的資料庫函式前，先查前端還有誰在呼叫（`game_table_set_rounds`、`game_table_next_round` 被刪後，`GameFinal.tsx`、`gameTableSync.ts` 仍在呼叫，build 看不出來，執行才會錯）。
131. 深色規則把多個選擇器擠在同一組、只寫一條宣告，會讓不相干元素被塗色（`.gt-hint` 被塗綠底）；改深色規則要逐一檢查同組選擇器。
132. 多層畫面的 × 用「最內層優先」的登記機制（`useInnerBack`），不要每層自己判斷；「上一步／下一步」只在連續設定流程用，一般畫面用 ×。
133. 容器讀檔時 `tr -d '\r'` 只用來看，改檔要保留原本的 CRLF／LF（`ToolWorkspace.tsx` 與 CSS 是 CRLF，`DiceSetup.tsx` 等是 LF）。
134. 專案裡的 `生成後.md`、`claude.ai該上傳甚麼.md` 副本可能是舊版或傳錯檔：2026-12-04 發現 `claude.ai該上傳甚麼.md` 的內容其實是 `架構_聚會房間與小工具.md` 的完整複本（位元組完全相同，兩次上傳都是），而 `架構_聚會房間與小工具.md` 缺第 25 節；整合前用 `cmp` 或檔頭確認檔案內容對得上檔名，並檢查文件中被引用的章節編號是否真的存在。
135. 重生時，上一次重生沒帶走的內容（例如只記在 `生成後.md` 的 12-04 補記）要逐項搬到對應主文件，並用 `Select-String` 抽查（`game_final_scores`、`seat_info`、`useInnerBack`、`回合計數器` 在 `架構與資料庫.md`、`架構_聚會房間與小工具.md`、`連帶關係圖_近期新增.md` 各出現一次以上）。
136. 使用者說「那時候搞錯」時，把更正寫成〔使用者決定〕並明確標示舊描述作廢（例：暫停只凍結時間，只有「結束回合」換人；6-3 原定義作廢），並問新的定義，不要沿用舊名稱繼續做。
137. 刪共用 class 的 CSS 前，先用 `Select-String -Path src\*.tsx,src\components\*.tsx -Pattern "class1|class2"` 確認 .tsx 沒人用，再連同深色規則（`dark-theme-all.css`）、`sort-sheet.css`、各抽屜範圍檔（`club-stats.css`、`club-leaderboard.css`）一起刪；只 grep CSS 會漏掉 .tsx，只改 .tsx 會留下死規則（2026-12-04 `lb-pages`、`mrh-seg`、`mrh-filter`、`pb-toggle` 清理，連 `sort-sheet.css` 末段都有殘留）。
138. 使用者上傳的檔案有時只列路徑、內容沒進對話（這次 `MyRatingsHub.tsx`、`dark-theme-all.css`）：用 `bash` 讀 `/mnt/user-data/uploads/`，不要說沒收到、也不要憑記憶改。改檔用 Python 以 `newline=''` 讀寫保留原換行，交付前用 Python 數 `b'\r\n'` 核對（`bash -c` 單引號裡的 `$"\r"` 不是換行字元，`grep -c` 會亂數）；大括號展開（`{a,b}`）在 `/bin/sh` 不能用，要寫 `bash -c`。
139. 主檔變大（`QUICKSTART.md` 90 KB、`生成後.md` 85 KB）是因為「不可刪未完成項、使用者決定、〔未驗證〕」只增不減；解法是原文搬到存檔檔（`QUICKSTART_現況存檔.md`、`生成後_待辦存檔.md`），主檔只留現況、下一步、使用者決定、規則，存檔檔平常不傳；之後每次合併重生把已穩定或已完成的 ⓪z 項目搬進存檔，不要再長回來。
140. 共用標題列的高度不要靠右側圖示撐，沒有圖示的分頁會變矮、下面內容跳動；要給固定 `min-height`（`.fsp-head` 已加 69px）。
141. 不知道某顆按鈕做什麼，先看程式再回答，不要猜；矩陣清單圖示 AI 猜「會變 92 款」是錯的，實際只多 6 款。
142. 容器被限流、讀不到上傳檔時，只講從截圖與已進對話的檔確定的事，不憑印象交程式，等恢復再讀；容器連不上網時 `npx esbuild` 也下載不到，語法檢查沒跑要老實說，並請使用者先 `npm.cmd run build`。
143. 搬家或改版後刪舊規則前，.tsx 與 .css 都用 `Select-String` 確認沒人用（連 `mh-add-head`、`mg-search` 也查了才刪）；成組的深色規則（如 `ss-tabs` 與 `ss-seg` 寫在同一條）只拆掉要刪的那一半。
144. iPhone 上 `vh` 是工具列收起時的最大高度，視窗用 `vh` 會在工具列出現時超出可視範圍；固定高度的視窗用 `svh`，舊瀏覽器前面留一行 `vh`。
145. PowerShell `Select-String ... | Select-String -Pattern "gt-"` 第二個管道只比對「符合那一行的文字」，那一行沒有 gt- 就全被濾掉；要找某個檔，直接指定 `-Path` 該檔。
146. `?openExternalBrowser=1` 是 LINE 專用參數；跳哪個瀏覽器由手機預設決定，網站無法指定。
147. 使用者多次補充同一批需求時，AI 要把「已定案、衝突取代、還沒確認」分開列，並在回覆最後只問真正卡住的問題。
148. 使用者講過的規則要「記起來」寫進文件，之後不重問。
149. 使用者只講「感覺」，AI 負責轉成做法，不要要求他寫規格；最難的是把「想要的」講清楚，每次都自己玩一遍。
150. 免費額度：Supabase 免費方案，凡是高頻寫入（Realtime 同步、計時器、位置、骰子紀錄）上線前先算每日用量與連線數，不夠就改做法（只在變動時寫、降頻、改用 Realtime 廣播而不寫表）。
151. 多裝置存檔：舊裝置可能把舊資料蓋回新進度，存檔要有版本號或 `updated_at`，雲端較新就不覆蓋；草稿 `game_setup_drafts`、快照 `game_table_snapshots` 都要照這個做。
152. 改東西前先想「已經在用的人會怎樣」：改資料結構或流程時，正在進行的聚會桌、已存的草稿、舊的 `localStorage` 值會不會壞，要寫相容處理或遷移 SQL。
153. 上線後要到線上確認真的換了（Vercel 部署成功、手機重新整理看到新版）才算完成；使用者說「沒更新」先查部署與快取。
154. 用腳本改檔時，「從 A 剪到 B」的 B 要從 A 之後開始找（`s.index(B, a)`），不然 B 若在更前面出現，會把檔案整段複製兩次；改完檢查行數有沒有暴增。
155. 改完可用 `npx esbuild 檔名 --loader:.tsx=tsx` 只檢查語法（不是型別，仍要 `npm.cmd run build`）；用 `tsc` 加 `noUnusedLocals` 檢查單一檔可抓到 TS6133（這次抓到多餘的 `newRowId` import）。
156. 不確定某個「…」「X」「＋」要對應哪個東西時，先用一句話說出自己的理解再做；這次「資源管理器的 X」是工具還是單列、「數量」是起始還是目前數量都是猜的，使用者看圖才糾正。
157. 使用者說「像小工具裡面的一樣」＝直接用同一個共用元件／樣式（`ui-iconbtn`、方塊＋圖示），不要另做一套。
158. 紅字 permission denied 先查 RLS policy 與 `role_table_grants`：`game_setup_drafts` 有 policy 但 authenticated 缺 INSERT／UPDATE／DELETE 授權，補 grant 才解決。
159. button 裡不能再放 button；要讓外框包住右邊圖示，外層 div 畫框、內層按鈕 `border: 0`。
160. 表格欄寬會跟內容飄就用 `table-layout: fixed`＋`colgroup`。
161. 要等資料才知道狀態的元件（封面進行中）資料沒讀回前先灰掉不可點，或用上次快取先畫。
162. 文件更新要先拿使用者電腦上目前那份再改，專案副本可能和電腦不同版；合併前用檔案大小或 diff 核對。
163. 改一個編輯器的畫面前，先逐項列出「新元件有、舊元件有但新元件沒有」的功能（這次：上移下移、整組加入、自由輸入資源名稱），讓使用者決定要不要補，不要默默拿掉。
164. 共用元件加功能一律用「選用屬性、預設行為不變」（`noTemplates = false`），遊戲桌才不會被連帶改到。
165. 使用者描述規則時（最常用 5、沒填遊戲 8、官方不占名額）先對照現有函式（`splitByGame`、`sortByPopularity`）：多數規則現成就有，只差「怎麼列」。
166. 使用者把兩個概念（預設、歷史設定）當成一個時，先問清楚是不是同一個，再決定要不要合併，不要各做一套；這次先做了 `game_tool_defaults` 版本、後來整個作廢。
167. 同樣功能出現多個存檔點時，先列出所有存檔點（按鈕、視窗、離開時的詢問）再改，才不會越加越多。
168. 存進共用表前先查資料庫現有的取代規則（同人同款同工具只留一份）與排序（`sortByPopularity`），很多功能現成就有。
169. 動工前先讀 `scoreSheet.ts`、`tool_history.sql` 這類既有邏輯，AI 一度以為「最多五個、依使用次數排」要重做，其實已有。
170. 管理中心新分頁先問清楚「要統計來幹嘛」再定資料範圍：「工具」分頁的目的是找缺口（哪些遊戲還沒有專屬工具），所以只算官方與已分享、預設只列還沒有官方的。
171. 官方專屬工具的資料來源有三種：資料庫範本（`score_templates`，管理者勾官方）、`src\data\component\*.ts` 資料檔（卡表、資源預設）、要寫程式的專屬記分板或骰子；不要預設全部都要「上傳」。
172. 資料庫函式只回「自己＋已分享＋官方」時，管理者也讀不到別人沒分享的；要做管理者全覽先確認函式有沒有 admin 分支，沒有就要新函式（先給 SQL 與還原 SQL）。
173. 用 Python 讀寫 .md 與程式檔時 `open(..., newline='')` 才會保留 CRLF；預設模式會把 `\r\n` 悄悄轉成 `\n`，交付前再算一次 `\r\n` 數量。
174. 使用者貼來的截圖若只是資料夾列表或說明圖，先說「我拿來當什麼用」再用，不確定是不是誤傳就問；這次的卡表資料夾截圖是在說明專屬工具種類，不是要改檔。
175. 使用者問「這要用上傳的還是你幫我寫」時，先拆出資料來源（見 171），再依來源給建議，不要一律建議新增上傳分頁。
176. 全站搜尋框只有兩種：選值（`GameSheetPicker` 下拉）與篩選清單（`SearchToggle`），新畫面不要自己寫第三種。
177. `Select-String` 查舊 class 時，`gp-list` 會誤中 `lgp-list`（子字串），看輸出行要確認 class 全名再決定刪不刪。
178. 容器被限流、AI 手上沒有現在那份 `生成後.md` 時，改交「貼入段落」（本批規則 54～63 就是這樣交的），下次重生再併入。
179. AI 沒看過的檔（`vip.css` 的 `rb-missing`、`GameSheetPicker.tsx` 重寫後的屬性）不憑記憶寫，先請使用者傳或貼。
180. 改共用元件（`GameSheetPicker` 去掉 `inline`、底部面板）後，所有呼叫端都要逐一手機測，不能只測新換的那一處。
181. 新檔還沒被任何檔 import（例如 `ToolRoomJoin.tsx` 還沒掛進 `App.tsx`）時，build 一定會過；build 通過不等於功能能用。交付時要明講「還差掛載」，並把它排在待辦第一件。
182. RLS 會讓未入座的人收不到 Realtime 事件：入座前改用輪詢（每 4 秒）；只有房主這種讀得到資料的人才用 Realtime，也省免費方案的連線數。
183. 登入會跳轉頁面：掃碼連結的 token 先存 localStorage、`redirectTo` 維持首頁就夠；有第二種連結參數時（`?tool=` 對 `?join=`）用不同的 localStorage 鍵、不同的處理 hook，不要共用。

### 184～214：第四十三次重生併入（2026-12-07，原文搬自 `生成後.md` 3.2；格式是「N：」連寫，編號照原文，最大號 214）
- 〔2026-12-07〕184：使用者上傳的檔名會被改掉（`claude.ai該上傳甚麼.md` 變成 `claude_ai該上傳甚麼.md`），交付時要用原本的檔名，不要沿用上傳的名字，否則使用者覆蓋時會多出一個檔；下次併入 `QUICKSTART_教訓與陷阱.md` 第 6 節。
- 〔2026-12-07〕185：資料庫沒有欄位放前端需要的資料時（掃碼端拿不到資源列的名稱與圖示），先停下來補一個 `config` 欄位與只有房主能寫的函式，不要硬在前端猜；SQL 先給、使用者驗證通過才寫前端。186：即時同步要避免「回音」：Realtime 轉送時用 `updated_by` 跳過自己寫的，不然剛打的數字會被舊的回音蓋掉；房主端記「已和房間一致的值」（`pushedRef`）、只送差異，reset、改名單、重建房間才會走同一套。187：改 Postgres 函式的回傳欄位要先 `drop function` 再 `create`；新增的欄位放最後面、前端不認識就略過，舊前端才不會壞。188：在容器裡可以用 `tsc --noEmit --noResolve` 檢查語法（只看 `TS1xxx`），型別錯誤還是要使用者跑 `npm.cmd run build`；容器被限流時先交可貼的段落、不憑記憶寫檔，恢復後重新讀使用者傳的檔再動手。下次併入 `QUICKSTART_教訓與陷阱.md` 第 6 節。
- 〔2026-12-07〕192：文件寫「固定 null」「還沒做」時，先查線上函式定義與程式再下結論（`get_game_room_preview` 的 `best` 早就會算、預覽面板早就做好）；使用者貼截圖也是證據。193：React effect 的依賴陣列在元件本體執行時就會被讀，所以要放在它引用的 `const`（如 `shown`）宣告之後，否則是 TDZ 錯誤；放在 early return 之前，避免違反 hook 順序。下次併入 `QUICKSTART_教訓與陷阱.md` 第 6 節。
- 〔2026-12-07〕189：使用者要求某功能時，先讀現有程式確認是不是已經做了（D 批「每人時鐘」其實已在 `RoomTimer.tsx`、`GameFinal.tsx`），不要憑舊文件的「還沒做」就規劃新表與 SQL；結論寫成「只需實測」。190：現有函式缺欄位（`get_my_final_scores` 沒有聚會 id）時，新增一個函式比改回傳型別安全（不必 drop、舊前端不壞），並附 `_rollback`、`_verify`。191：使用者明說「不要再問一樣的問題」時，把答案寫進對應文件（`商業模式.md` 第 13 節），以後引用，不再重問。下次併入 `QUICKSTART_教訓與陷阱.md` 第 6 節。
- 〔2026-12-07〕194：改別人傳來的大檔，用 python 腳本以「唯一錨點＋assert 只命中一次」取代，並用 `\r\n` 數量與行數比對確認 CRLF 沒壞，再交完整檔；不要憑記憶寫，先 `view` 使用者上傳的目前版本。195：容器裡 `tsc --noEmit --noResolve` 會產生 `TS18046 'v' is unknown` 這類假警告，要先對照原檔同一指令的結果，兩邊都有就不是這次改的，型別仍以使用者 `npm.cmd run build` 為準。196：算 push 次數要看 `git log` 的每個 hash（這次漏算了 `1467392`），不要只數使用者最後貼的那一個。197：成員只能改自己資料時，新增專用函式（不改原管理者函式），並加 `_rollback`、`_verify`；前端把新動作放進既有 hook（`gameTableSync.ts`），刷新行為才和舊動作一致。下次併入 `QUICKSTART_教訓與陷阱.md` 第 6 節。
- 〔2026-12-07〕198：使用者的檔案換行常混用（`trash.css` 同時有 CRLF 與 LF，`TrashSection.tsx` 全 LF，`App.tsx` 是 BOM＋CRLF）：先用 `file`／數 `\r` 確認，改檔用位元組層級取代，插入的段落要跟著錨點那一行的換行格式；大檔只給單行錨點。199：使用者提供的 BGG 連結文字就是 `bggName` 的依據，暫填的名稱要在下一輪立刻換掉並標〔未驗證〕，檔案與 `index.ts` 兩處必須一致；快速複習資料檔交付時一併給 `index.ts` 要加的那一行。200：提案後使用者直接上傳所需檔案，視為同意預設值（AI 判斷），但要在文件寫明「使用者沒回三個設定、依預設做」，讓之後能追溯；先前已回答的商業模式四題不要再問。下次併入 `QUICKSTART_教訓與陷阱.md` 第 6 節。
- 〔2026-12-07〕201：`bggName清單.md` 與資料庫不同步時以資料庫為準；清單改名不等於資料庫改名，快速複習靠 `bggName` 對應收藏裡的那一筆，沒有那筆就沒有入口；改名前先查 `board_games`，已有資料要連動評分、留言、聚會等表（`bggName` 是多張表的 key），不可直接 update。202：改全站共用元件前，先用 `Select-String` 列出所有使用處與自己寫同類元素的地方（`SearchToggle` 約 20 處，另有 8 處自寫 `type="search"`），先決定「只改共用元件」或「逐處對齊」，再動手；瀏覽器內建控制項（`type="search"` 的清除鈕）要用 CSS 隱藏，不要靠 JS 蓋掉。下次併入 `QUICKSTART_教訓與陷阱.md` 第 6 節。
- 〔2026-12-07〕203：從截圖反推列高：文字到下方線的距離與線到下一列文字的距離不對稱，代表列之間有「縫」（gap／margin）；兩邊對稱但整列偏高，代表外層有 padding。先量再改，不要猜。204：兩條規則選擇器強度相同時，誰贏取決於 CSS 載入順序，換 import 順序就變；要確定生效就提高選擇器強度，不要靠順序。205：全站共用數字（列高）寫成 CSS 變數並在使用處給預設值（`var(--ui-row-h, 48px)`），檔案就可以不分先後交付；定義處（`ui-kit.css`）一起交付，之後只改一個數字。206：對使用者上傳的 CSS 做修改時，用 python 以「唯一錨點＋assert 只命中一次」取代，保留原換行（CRLF／LF），再用 `grep` 確認舊數字沒殘留，直接交完整檔。
- 〔2026-12-07〕207：接到「做某項」時，先用 `grep` 讀使用者上傳的檔確認是不是已經做完（規則 97 的 QR、歷史、「＋」其實前一個聊天室就做完了），不要因為待辦寫「未做」就請使用者再傳十幾個檔；也不要因為文件寫「已處理」就不查（規則 95 的搜尋框要用 `grep` 全掃才算確認）。208：請使用者傳檔前先想清楚要幾個、一次一項；不要請使用者跑指令貼輸出來幫 AI 讀檔，AI 自己用 `grep`。209：容器解不開 `.rar`（沒有 unrar，不能連網）；要使用者傳 zip 或單檔，並在開工前就說，避免來回一輪。
- 〔2026-12-07〕210：文件寫「還沒做」要以使用者上傳的程式為準（搜尋框 ✕ 其實已大致改好），先讀程式再列工作量。211：使用者說「計分版」可能指小工具或聚會房間，動工前先確認位置，否則要還原（賽馬先做在小工具、後來改到房間）。212：新增紀錄前先看是否已有更新的增補檔，編號從增補檔的最大號續接，不要重用（這次差點與規則 93～100 撞號）。
- 〔2026-12-07〕213：使用者說「蓋過檔案」時，先解開上傳的 zip 用 `grep` 查是否真的還留著（`ScoreSheetTool.tsx` 的賽馬確實還在），再用腳本只拿掉那幾處、保留 CRLF，交完整檔。214：貼欄位截圖就是線上定義的證據，先寫進文件再討論新欄位。下次併入 `QUICKSTART_教訓與陷阱.md` 第 6 節。

### 215～224：第四十四次重生併入（2026-12-09，原文搬自 `生成後.md` 3.2；格式是「N：」連寫，編號照下表；215＝12-07 第 1 次、216＝12-07 第 4 次、217～222＝12-08 第 5、6、7、9、10、11 次、223＝12-09 第 15 次、224＝第四十四次重生新增）
- 〔2026-12-07〕215：①AI 交付新檔要在回覆寫出完整路徑（這次 `tableRoles.ts` 只寫「放 `src\data\component\`」，使用者放進 `src\lib\` 造成 5 個 build 錯誤）；新檔建議附 `Move-Item` 或 `Test-Path` 驗證指令。②刪掉一段 JSX 後，只被它用到的函式與變數會變成未使用（TS6133），AI 要把「刪畫面程式」連帶「刪只服務它的 function、state、參數」一起查，不能只 grep 畫面上的 class 名。③讀線上函式定義後才能下結論：0 分是否被存，要看 `game_table_set_value`，不能憑前端推。
- 〔2026-12-07〕216：①規則 133：連續改同一個檔要以上次交付的 outputs 版為底。②模組層暫存（`savedDraft` 一個變數）在 mount 時一律清掉，會讓「打開別種工具」把另一種工具的暫存抹掉；改成依種類的 Map，mount 只清自己那一種。③窄畫面的多欄表格不要用固定欄寬，用 `grid-template-areas` 分兩行，沒有 JSX 改動就能修。④UI 縮小圖示時要同時補點擊範圍（透明 `::after`），否則手機點不到。⑤刪除一個 state 與計時器時，要把引用它的 cleanup、函式、`setXxx(null)` 呼叫全部找出（`delArm` 在 `removeTool` 裡還有一處），否則 TS6133 或執行期錯。
- 〔2026-12-08〕217：①檔案大小：專案裡的 .md 每個聊天室都佔額度，歷史與已完成規則要搬存檔、專案只放短導航檔。②AI 看不到上個聊天室交付的檔時，必須請使用者重傳再改，不憑記憶；同一聊天室連續交付要以 outputs 最新版為底（規則 133）。③使用者的表格需求以「照片」為準：先確認呈現（圖示為主、名稱選填、無倍率），再動版面；不要自己加進階欄位。
- 〔2026-12-08〕218：①額度用完會中斷聊天室，所以每交付一批、或使用者說「怕額度不夠」時，先把需求與預設寫進本檔，再繼續做。②雲端容器沒連 GitHub 時 AI 不能 push，不要說「我幫你 push」，直接給逐檔 `git add` 指令。③使用者貼來的舊聊天文字是需求來源，但裡面「已做」的描述要對照 zip 實檔驗證（`grep REPLAY_MS`、`sv-replay`），不憑文字下結論。
- 〔2026-12-08〕219：①AI 猜的樣式位置（導覽列 CSS）要請使用者用 `Select-String` 找真實檔案，找不到就先確認新檔有沒有放進去、有沒有 import，不要再猜。②「舊設定」（當天參加者看不到未來聚會）造成畫面閃現時，用「多一顆圖示讓人自己點開」取代「條件式隱藏」，閃現問題來自資料載入前後畫面不同，不要靠加延遲解決。
- 〔2026-12-08〕220：①AI 給的指令要在標題寫清楚「PowerShell」或「Supabase SQL」，使用者曾把 `Select-String` 貼進 SQL 編輯器。②build 出現「屬性不存在」時，是呼叫端與元件版本不一致，要請使用者傳被呼叫的元件（`RowsTable.tsx`）來比對，不要只改呼叫端。③回傳欄位變了的資料庫函式不能用 `create or replace`，要先 `drop function` 再建，並重新設定權限（只給登入者、匿名不行），驗證查詢要設計成存在時一定有列。
- 〔2026-12-08〕221：①使用者一次講很多需求時，先全部寫成規則（含「需確認」的矛盾點，例如 d15 與現有 d12、「專屬工具」「官方工具」混用）再動工，不憑猜測挑一個做。②名詞：使用者口語的「官方工具」＝規則 138 的「官方專屬」；「專屬工具」＝綁定某款遊戲、使用者自己存的；寫規則時先用使用者最新的說法並註明對應。③新增的 SQL 函式一律附 `_rollback.sql` 與 `_verify.sql`，驗證查詢設計成存在時一定有列；回傳欄位變了就 drop 再建並重設權限。④AI 沒打開的 zip 要在紀錄裡明說「尚未打開」，下個 AI 才不會以為已讀。
- 〔2026-12-08〕222：①AI 以為字樣在某個檔，要先 `Select-String` 全專案找，再動手（這次「1／2」在 `GameTable.tsx` 的 `STEP_LABEL`，不在 `NewGatheringWizard.tsx`）。②刪掉一整塊畫面時，連帶查只服務它的 state、函式、變數（`free`、`guest`、`addPlayer`、`playersHint`），並在回覆說明已刪哪些；刪掉某個常數的用途後也要查 import（`diceSummaryText` 在 `DiceTray.tsx` 變成未使用）。③使用者說「放寬到 Emoji 13」前，AI 要先講清楚想要的圖示（🪷）屬於哪一版（Emoji 14），不要讓使用者白選；AI 對套件欄位與檔名要說「憑記憶〔未驗證〕」，等使用者貼真實檔名再往下。④預設值像「骰子圖示」用「空值＝畫方框」的做法，其他沒更新的畫面仍會顯示原本的 🎲，改一處不會讓舊畫面壞掉。⑤使用者的需求如果影響聚會房間，要同時想小工具有沒有對應畫面（規則 156）。
- 〔2026-12-09〕223：①AI 引用其他 AI（ChatGPT）文件時，要說明「只讀了哪幾份」，被更正過的說法（例如先前說「二代 Steam 完全沒出現」）要在紀錄裡以更正後為準。②市場調查類結論（競品、數字）一律標〔未驗證〕並註明來自搜尋摘要，不寫成事實。③使用者的產品想法有兩層意思時（二代 Steam），先釐清再記，並把兩種意思都寫進文件。④使用者說「不考慮成本與初學者」是這個階段的前提，但不等於推翻既有的 CSS 硬規則與權限決定。⑤使用者定義的「完整」若沒有終點（想不到新功能為止），AI 要提出「封閉清單＋收件匣」，而不是只照字面做。⑥AI 沒有檔案在工作區時，要明說「這份我沒有改到」，並產生可貼入的段落，不假裝已覆蓋。
- 〔2026-12-09〕224：①使用者分段傳來的檔（`生成後_part1.md`、`_part2.md`）要用 python 接起來，並核對位元組數與首尾規則編號；上傳的同名舊檔（`生成後.md` 是第 14 次版）不能當基準，先比對版本與計數。②合併前問使用者的問題沒得到回覆時，不補猜，照原樣標〔未驗證〕並在檔頭說明。③搬存檔一律用腳本 append（先 `assert` 首尾規則編號），不要把 100 KB 以上的檔重新輸出；腳本只能跑一次，重跑會重複 append。④主檔只留一行索引加【含未決定／未驗證】旗標，原文放存檔，主檔才壓得到 30 KB 以下。⑤搬走或重寫內容前，先用 grep 確認其他檔（`QUICKSTART.md`、`claude.ai該上傳甚麼.md`）有沒有同一份副本，兩邊一起更新。

### 225～229：第四十五次重生併入（2026-12-09；225、226 原文搬自 `生成後.md` 3.2，227 來自第三次更新貼入，228、229 為第四十五次重生新增）
- 〔2026-12-09〕225：使用者傳的 zip 檔名是 Windows 的 cp950 編碼，`unzip -l` 會輸出非 UTF-8 而整段失敗；改用 Python `zipfile`，檔名先 `encode('cp437').decode('cp950')` 再列（第四十五次實測：Python 3.11 以上 `zipfile.ZipFile(路徑, metadata_encoding='cp950')` 一步就能正確列出與解開，輸出的 .md 檔名用 UTF-8 即可）。
- 〔2026-12-09〕226：交付「刪掉某個匯出」的修改（例如拿掉 `FullscreenButton`）時，要連同所有使用處一起交，並請使用者用 `Select-String` 確認該名稱在全專案已無引用；否則舊檔仍在使用者硬碟上時，build 會報 TS2305。上一輪交付的 `GameTable.tsx` 沒有進到他的硬碟，是因為使用者那份是舊版；下次交付前先問硬碟上是不是已覆蓋上一批。
- 〔2026-12-09〕227：任何東西的顏色不要用網站沒定義的 CSS 變數當底色（`var(--c-bg, #fff)` 會永遠落到白色，「結束這桌」視窗就是這樣在深色模式下變白底），深色模式要有對應規則，交付前用 `Select-String -Pattern "data-theme"` 檢查。
- 〔2026-12-09〕228：手機填數字時，數字鍵盤加上貼鍵盤的工具列（計分表的「上一格｜下一格｜完成」）會佔掉下半個畫面；放在輸入欄下方的動畫、提示、toast 都看不到，電腦版與 build 都測不出來，要使用者實機截圖才會發現（電視轉播就是這樣）。設計任何「填分時會觸發」的畫面，先想鍵盤開著的樣子：觸發當下收鍵盤（`document.activeElement.blur()`）、用固定浮層並跟著 `visualViewport` 高度，不要放在輸入欄下方的文件流裡。
- 〔2026-12-09〕229：使用者說「幫我合併」並列出要傳的檔時，AI 先列出 zip 的實際內容逐一對照，缺的檔（這次缺 `架構_聚會房間與小工具.md`）當場說明、改給可貼入的段落，不假裝已改；使用者沒回答的問題（push 是一次還是兩次、手機測了沒）不補猜，但可以從他貼的 `git log`、截圖找證據（這次截圖證明他測過計分表輸入）。

### 230～236：第四十六次重生併入（2026-12-10；230～235 原文搬自 `生成後.md` 3.2，236 為本次新增）
- 教訓 230（2026-12-09）：容器的檔案不會跨聊天室留存；交付的檔使用者沒覆蓋就等於沒做，每批交付後請使用者回報 `git status`，並在下一批開頭用上傳的 zip 當底，不要憑對話紀錄還原。
- 教訓 231（2026-12-09）：不要用「輸入框還有焦點」判斷要不要顯示動畫或提示；分數是失焦後才存進去，焦點條件會在資料到達時剛好不成立，而且不會重試。要判斷「鍵盤是否開著」，另用 `visualViewport` 高度。
- 教訓 232（2026-12-10）：模組層級的「做過了」旗標（例如 `scoreReveal.ts` 的 `tvMap`）要有重置條件。只在「沒有狀態」時才啟動、啟動後存成 `done` 的寫法，會讓同一次開網頁內「清掉再填」「再來一局」永遠不再觸發；凡是這種記憶體裡的旗標，觸發條件變回 false 時要清掉。使用者說「完全沒出現」要先分清楚是從沒出現還是閃一下，兩種的查法不同。
- 教訓 233（2026-12-10）：使用者描述版面（「橫的」「各佔一半」「像之前的高度」）有上下、左右兩種讀法時，先用一句話把畫面寫成文字（例如「左半折線圖、右半橫向跑道」）請他確認，再動工；這次第一次誤解成上下疊，白做一輪。
- 教訓 234（2026-12-10）：做動畫前先確認「結果出現之前，畫面上還留著什麼舊東西」（先閃一格舊畫面、舊文字、舊名字）；這種問題常出在「先放自己的、再換伺服器的」。
- 教訓 235（2026-12-10）：先放進自己畫面的資料（樂觀更新）要和資料庫存下來的格式一致，否則會閃一下才換；不確定就讀資料庫那一筆。
- 教訓 236（2026-12-10）：自動出現的提示或動畫，不可以取代使用者正在用的操作元件（例如把數字鍵盤換成迷你賽況，使用者就得先按「完成」才能再打字）；要疊在上面、半透明、`pointer-events: none`，讓使用者「不用多做任何動作」也能繼續輸入。使用者描述要「自動」時，檢查有沒有讓他多按一個鈕才看得到。

### 237～241：第四十七次重生併入（2026-12-10；237～240 原文搬自 `生成後.md` 3.2，241 為本次新增，來自使用者交接）
- 教訓 237：Windows PowerShell 5.1 的 `Compress-Archive` 打包的 zip，中文檔名在 Linux 用 `unzip -l` 會亂碼（輸出甚至不是合法 UTF-8，工具會報錯）；AI 要用 Python `zipfile` 讀，檔名用 `i.filename.encode('cp437').decode('cp950')` 解碼再解壓（解碼失敗的表示檔名本來就是 UTF-8，直接用）。
- 教訓 238：使用者說「設定裡」不一定有設定選單；先對照程式找他說的東西實際在哪（這次是賽道右下角的按鈕列），再把解讀寫給他確認，別憑字面找不存在的選單。
- 教訓 239（2026-12-10）：新寫的 SQL 檔（含 `_rollback`、`_verify`）一交付就要 `present_files`，不要只存在容器裡；使用者問「這個檔放哪裡」才發現沒給。
- 教訓 240（2026-12-10）：兩個聊天室同時改 `生成後.md` 時，規則編號會撞號（這次都用了 183、184）；合併時保留先到的編號、後到的改號並在標題說明，不要覆蓋對方；開工先問「別的聊天室有沒有改過 生成後.md」（規則 9）。
- 教訓 241（2026-12-10）：使用者說「點了是空的」「那場不見了」，先查是不是被固定的元素（底部導覽列、浮動鈕）蓋住，再懷疑資料；這次「10 月那場聚會不見」其實是管理中心最後一張卡被底部導覽列蓋住。

### 242～247：第四十八次重生併入（2026-12-10；242～246 原文搬自 `生成後.md` 3.2，247 為本次新增）
- 教訓 242（2026-12-10）：持有卡牌批第一次做到最後一步（型別檢查）時額度用完，`holdables.ts`、通用版 `TableHoldings.tsx`、`GameTable.tsx` 都還沒交付，換聊天室後容器清空、全部重做（教訓 230 的實例）。多檔批次每寫完一個能獨立使用的檔就先 `SendUserFile`，檢查放在交付之後補，不要把交付壓到最後。
- 教訓 243（2026-12-10）：管理中心「工具」分頁用檔名結尾比對 `src\data\component\*.ts`，新檔放進那個資料夾前先看比對式（正規式與 `SUFFIX_KIND`），否則可能被誤掃，或像 `Clans` 那樣兩處清單不同步而漏算。
- 教訓 244（2026-12-10）：claude.ai 專案檔案在容器的 `/mnt/project/`，改文件用 `cp` 出來再用 Python 局部取代；`project_read` 小於門檻的檔會整份直接進對話（38 KB 的 `生成後.md` 約 1.5 萬 token），這是 `claude-9-tips.md` 第 10 條要避免的整份讀。
- 教訓 245（2026-12-10）：檔案要用 `present_files` 才算交付，只 `cp` 到輸出資料夾使用者看不到（他回「沒有給我檔案」）；每次改完檔，同一則回覆就呼叫 `present_files`。另外 `claude.ai` 專案的容器沒有 push 權限，使用者說「幫我 push」時要直接給 PowerShell 指令（逐檔 `git add`、附 `git status` 與 build），不要說「我來 push」。
- 教訓 246（2026-12-10）：使用者的 zip 內容跟打包指令列的檔案可能不同（這次 `update.zip` 只有 8 個檔、卡表四檔在 `update_1.zip`），開工先 `zipfile` 列清單對照；容器被限流時直接說明並等，不憑記憶重寫（本次沒有寫錯檔）。
- 教訓 247（2026-12-10）：claude.ai 專案副本放進容器後，檔名的「.」會變成「_」（`claude.ai該上傳甚麼.md` 變 `claude_ai該上傳甚麼.md`）；改完交付時一定改回原檔名，不然使用者覆蓋不到專案裡的那份。

### 248～254：第四十九次重生併入（2026-12-11；248～253 原文搬自 `生成後.md` 3.2，254 為本次新增）
- 教訓 248（2026-12-10）：裁卡圖前先問有沒有原始解析度的檔（經 LINE 或截圖會縮小）；這次第一版每張約 134×246，使用者改傳分段高清圖後重裁成約 295×545。檔名固定用英文名，換圖不用改程式。
- 教訓 249（2026-12-10）：做「開桌／設定流程」類的功能，先問清楚「哪些事先問、哪些事後套」再動手。這次先交付了「順位確定後才自動套用起始金幣」，使用者立刻提出「應該先問完才出現資源」，等於重做了一半（規則 208）。下次遇到這類流程，先寫一句話的畫面順序給使用者確認，再寫程式（對照教訓 233、236）。
- 教訓 250（2026-12-11）：程式靠「資料庫欄位預設值是 null」判斷「還沒問過」之前，先查 `information_schema.columns` 的 `column_default`。第②批假設 `expansions` 預設 null，實際是 `'{}'`，等於所有新桌都被當成問過擴充；用一個 `alter column set default null` 修正（`game_table_expansions_default.sql`）。凡是「null＝尚未處理」的設計，動工前都先驗證預設值。
- 教訓 251（2026-12-11）：容器輸出資料夾會留著先前交付的檔；整理時不要 `rm` 使用者還沒存進 repo 的檔（這次誤刪 `game_table_expansions_default*.sql`，重新產生補回）。要清先 `ls` 確認。
- 教訓 252（2026-12-11）：官方工具的每一項資料（卡、資源列、計分項目、骰子、家族）都要先分「基本版／擴充／模組」，登記時就標好，不要等做到擴充才補；使用者貼規則書時先全部讀完再說有沒有新計分類別（這次 Houses 只多一列 Orsini，不是整張新表）。對照規則 210。
- 教訓 253（2026-12-11）：用 Python 取代腳本時，錨點要先確認在檔案裡的前後順序（這次把蓋亞 `startFlow` 的錨點寫成「後面接星河交匯」，其實後面是羅倫佐）；腳本用 `assert` 數次數，失敗時整支腳本沒寫入任何檔，重跑前先確認沒有半套修改。使用者貼多語言規則書 PDF 時，先對照資料檔已收的內容，只補缺的，不重新整份轉寫。
- 教訓 254（2026-12-11）：使用者截圖的數字跟新規則不符時（這次羅倫佐那桌木 2、石 2、錢 5、沒有特殊標記列），先問這桌是不是新功能上線前開的。開桌流程上線前的舊桌 `start_done` 預設已完成、`expansions` 是 null，會照舊顯示標準值，不是臭蟲；不要直接當成流程漏洞去改程式。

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
- 更早：重新產生：2026-12-04（第三十七次，合併重生，`c291ddb`）：只動 .md；12-04 補記當時仍只留在 `生成後.md`，第三十八次才搬進各主文件。第三十五、三十六次紀錄已搬到 `QUICKSTART_教訓與陷阱.md` 第 8 節（續）。
- 更早：2026-12-03（第三十六次，合併重生；更新次數 4 已逾期後由使用者要求）：動了 8 份檔；`生成後.md` 兩個計數歸零。
- 更早：2026-12-03（第三十五次，合併重生）：動了 10 份檔；`連帶關係圖_近期新增.md`、`商業模式.md` 當時沒傳，連帶關係已在第三十六次補入。
- 更早：2026-12-04（第三十七次，合併重生，`c291ddb`）：只動 .md；但 12-04 補記（回合計數器、終局分數、骰子畫面批）仍只留在 `生成後.md`，第三十八次才搬進各主文件。
- 前一次：2026-12-04（第三十八次，合併重生；更新次數只有 1、由使用者提前要求）：動了 11 份檔，見 `QUICKSTART.md` 第 8 節。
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
- 第三十八次（2026-12-04，合併重生；更新次數只有 1，由使用者提前要求）（原 `QUICKSTART.md` 第 8 節「前一次」）：2026-12-04（第三十八次，合併重生；更新次數只有 1，由使用者提前要求）：動了 11 份檔（見最上面一行）；`生成後.md` 兩個計數歸零，3.1 把 ⓪zz 與 ⓪z 併成新的 ⓪z（只留未完成、〔未驗證〕、〔未決定〕），3.3 只留索引；12-04 的回合計數器、終局分數、骰子畫面批、6-2 順位、多人資訊面板定案搬進 `架構與資料庫.md` 10 補 2、`架構_聚會房間與小工具.md` 第 25 節、`連帶關係圖_近期新增.md` 第 22 節、`畫面清單.md` 第 5 節、`畫面改版_近期.md` 第 14 節、`未來目標.md` 2.z、`QUICKSTART_教訓與陷阱.md` 129～136 項；發現 `claude.ai該上傳甚麼.md` 是傳錯的複本（內容同 `架構_聚會房間與小工具.md`）、`架構_聚會房間與小工具.md` 原本缺第 25 節，已重建。
- 重新產生：2026-12-04（第三十九次，合併重生；更新次數 4 逾期，由使用者要求）：除了更新內容，這次把檔案縮小——`QUICKSTART.md` 2.2、2.3 與第 4 節舊待辦原文搬到新檔 `QUICKSTART_現況存檔.md`，`生成後.md` 3.1 舊待辦 ⓪v～C 與舊計數紀錄搬到新檔 `生成後_待辦存檔.md`（皆一字未刪）；動了：`QUICKSTART.md`、`QUICKSTART_現況存檔.md`（新）、`QUICKSTART_教訓與陷阱.md`（教訓 137～139、第 8 節續）、`生成後.md`、`生成後_待辦存檔.md`（新）、`畫面清單.md`（規則 11、第 6 節）、`連帶關係圖_近期新增.md`（第 23 節）、`畫面改版_近期.md`（第 15 節）；`claude.ai該上傳甚麼.md` 沒收到、沒動，要補兩行見第 0 節；`生成後.md` 兩個計數歸零。
- 重新產生：2026-12-05 深夜（第四十次，合併重生；更新次數 0 之後做，逾期已久，由使用者要求）：`當前問題.md` B-1～B-8 與管理中心「工具」分頁完成後併入；動了：`QUICKSTART.md`、`生成後.md`、`生成後_待辦存檔.md`（新增「第四十次重生搬入」）、`QUICKSTART_教訓與陷阱.md`（教訓 140～175、第 8 節續）、`架構與資料庫.md`（10 補 3）、`架構_聚會房間與小工具.md`（25.7）、`連帶關係圖_近期新增.md`（第 24 節）、`畫面清單.md`（第 7 節）、`claude.ai該上傳甚麼.md`；`生成後.md` 兩個計數歸零。
- 重新產生：2026-12-06（第四十一次，合併重生；更新次數 3 之後做，由使用者要求）：併入貼入段落（規則 54～63）、新增規則 64；動了：`QUICKSTART.md`、`生成後.md`、`生成後_待辦存檔.md`（新增「第四十一次重生搬入」）、`架構與資料庫.md`（10 補 4）、`架構_聚會房間與小工具.md`（25.8、25.9）、`連帶關係圖_近期新增.md`（第 25 節）、`畫面清單.md`（第 8 節）、`claude.ai該上傳甚麼.md`；沒動：`QUICKSTART_教訓與陷阱.md`（沒傳，新教訓記在 `生成後.md` 3.2，下次重生併入）；`生成後.md` 兩個計數歸零。
- 重新產生：2026-12-06（第四十二次，合併重生；更新次數 3 之後做，由使用者要求）：小工具房間第 2 批程式與規則 69 同一次 push；動了：`QUICKSTART.md`、`生成後.md`、`架構與資料庫.md`（10 補 5）、`claude.ai該上傳甚麼.md`；同日另傳五份並併入：`架構_聚會房間與小工具.md`、`連帶關係圖_近期新增.md`、`畫面清單.md`、`QUICKSTART_教訓與陷阱.md`、`生成後_待辦存檔.md`；`生成後.md` 兩個計數歸零。
- 重新產生：2026-12-07（第四十三次，合併重生；更新次數 12 逾期，使用者說「合併」後做）：以另一個聊天室傳來的版本為基準；動了：`生成後.md`、`生成後_待辦存檔.md`（新增「第四十三次重生搬入」）、`QUICKSTART.md`、`QUICKSTART_教訓與陷阱.md`（教訓 184～214）、`架構與資料庫.md`（10 補 6、10 補 7）、`架構_聚會房間與小工具.md`（25.10 補、25.11、25.12）、`連帶關係圖_近期新增.md`（第 27 節）、`畫面清單.md`、`未來目標.md`、`未來目標_已完成.md`、`未來目標_產品路線.md`、`QUICKSTART_現況存檔.md`、`claude.ai該上傳甚麼.md`；新增 `docs\待辦進度.json`；`生成後.md` 兩個計數歸零。

- 重新產生：2026-12-09（第四十四次，合併重生；更新次數 15 逾期，使用者說大合併後做）：基準是 `生成後_part1.md`＋`_part2.md` 接成的第 15 次更新版；動了 14 份檔：`生成後.md`（重寫到約 30 KB）、`生成後_規則存檔.md`（搬入規則 134～176、SQL 清單）、`生成後_待辦存檔.md`、`QUICKSTART.md`、`QUICKSTART_教訓與陷阱.md`（教訓 215～224）、`QUICKSTART_現況存檔.md`、`架構與資料庫.md`（10 補 8）、`架構_聚會房間與小工具.md`（25.14）、`連帶關係圖_近期新增.md`（第 29 節）、`畫面清單.md`（第 12 節）、`未來目標.md`（2.ae）、`商業模式.md`（第 13 節補一句）、`claude.ai該上傳甚麼.md`；`聚會功能總清單.md`、`待辦進度.json`、`未來目標_產品路線.md` 沒動；`生成後.md` 兩個計數歸零。

- 重新產生：2026-12-09（第四十五次，合併重生；更新次數 3 已滿，使用者說「照建議」合併）：基準是第三次更新版 `生成後.md` 加 `生成後_第三次更新貼入.md` A～D；動了 10 份檔：`生成後.md`（重寫，約 41 KB）、`生成後_規則存檔.md`（搬入規則 177～182）、`生成後_待辦存檔.md`（第四十五次重生搬入）、`QUICKSTART.md`、`QUICKSTART_教訓與陷阱.md`（教訓 225～229）、`架構與資料庫.md`（10 補 9）、`連帶關係圖_近期新增.md`（第 30 節）、`畫面清單.md`（第 13 節）、`未來目標.md`（2.af）、`claude.ai該上傳甚麼.md`；`架構_聚會房間與小工具.md` 沒傳，貼入段落在 `docs\第四十五次重生_貼入段落.md`；`生成後.md` 兩個計數歸零。
- 2026-12-10（第四十六次，合併重生；使用者說「build沒問題，可以合併」）：基準是第四次更新版 `生成後.md`；動了 9 份檔：`生成後.md`（重寫）、`生成後_規則存檔.md`（搬入規則 183～195）、`生成後_待辦存檔.md`、`QUICKSTART.md`、`QUICKSTART_教訓與陷阱.md`（教訓 230～236）、`架構_聚會房間與小工具.md`（補貼入段落與 25.14 補 2）、`連帶關係圖_近期新增.md`（第 31 節）、`畫面清單.md`（第 14 節）、`claude.ai該上傳甚麼.md`；規則 196 尚未動工；`生成後.md` 兩個計數歸零。
- 2026-12-10（第四十七次，合併重生；更新次數 3 已滿，使用者交接後要求）：基準是第三次更新版 `生成後.md`（`50f1359`）加使用者交接（規則 199）；動了 10 份檔：`生成後.md`（重寫）、`生成後_規則存檔.md`（搬入規則 196～198）、`生成後_待辦存檔.md`、`QUICKSTART.md`、`QUICKSTART_教訓與陷阱.md`（教訓 237～241）、`架構與資料庫.md`（10 補 10）、`架構_聚會房間與小工具.md`（25.14 補 3、25.15）、`連帶關係圖_近期新增.md`（第 31 節補、第 32 節）、`畫面清單.md`（第 14 節補、第 15 節）、`claude.ai該上傳甚麼.md`；`生成後.md` 兩個計數歸零。
- 2026-12-10（第四十八次，合併重生；更新次數 3 已滿，使用者說「大合併」）：基準是第三次更新版 `生成後.md`；動了 10 份檔：`生成後.md`（重寫）、`生成後_規則存檔.md`（搬入規則 199～206）、`生成後_待辦存檔.md`、`QUICKSTART.md`、`QUICKSTART_教訓與陷阱.md`（教訓 242～247）、`架構_聚會房間與小工具.md`（25.14 補 4～6）、`連帶關係圖_近期新增.md`（第 33 節）、`畫面清單.md`（第 16 節）、`快速複習_各款狀態_1.md`（羅倫佐補一句）、`claude.ai該上傳甚麼.md`；沒動：`架構與資料庫.md`（沒有資料庫變動）、`未來目標.md`、`待辦進度.json`、`商業模式.md`、`QUICKSTART_現況存檔.md`；`生成後.md` 兩個計數歸零。
- 2026-12-11（第四十九次，合併重生；更新次數 6 逾期，使用者傳 `update.zip`）：基準是第六次更新版 `生成後.md`；動了 14 份檔：`生成後.md`（重寫）、`生成後_規則存檔.md`（搬入規則 207～212）、`生成後_待辦存檔.md`、`QUICKSTART.md`、`QUICKSTART_教訓與陷阱.md`（教訓 248～254）、`claude.ai該上傳甚麼.md`、`架構與資料庫.md`（10 補 11）、`架構_聚會房間與小工具.md`（25.14 補 7）、`架構_前端畫面與圖鑑.md`（第 18 節補）、`連帶關係圖_近期新增.md`（第 34 節）、`畫面清單.md`（第 17 節）、`快速複習_各款狀態_1.md`、`卡表與資源資料蒐集清單.md`（附記 2026-12-11）；`快速複習_各款狀態_2.md` 沒有相關條目、沒改；新增規則 213（下個聊天室做）；`生成後.md` 兩個計數歸零。
