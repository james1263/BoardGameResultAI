# claude.ai該上傳甚麼.md — 「做什麼要傳哪份」對照（第五十次重生更新，2026-12-11）
> 2026-12-08 省 token 改版：舊更新紀錄（原第 2～9 行）搬到 `docs\該上傳甚麼_更新紀錄存檔.md`，專案不放；其餘內容沒動，只新增下面「開工規則」並在「AI 的責任」加讀檔方式。

開工規則（每個聊天室）：
1. 先讀 `claude-9-tips.md`（放進專案，〔AI 建議〕）；其中第 10 條是省 token 的傳檔、讀檔守則，第 13 條是上下文越長越變笨的處理（一個聊天一個階段、做完就交接開新聊天），必須照做。
2. 向使用者索取 `.zip`（不要 rar），一次一個資料夾。AI 先 `unzip -l` 看清單，只讀下表需要的檔與章節（`grep -n "^#"` 找章節、view_range 讀那一段），不整包解壓後 cat。
3. `claude-9-tips.md` 第 10、12 條必讀：只讀需要的章節、回答只給 diff、不要求使用者傳整個 components／lib／styles zip（第 12 條第 8 點；只傳要改的檔與直接 import 的檔），大檔（`LoyaltyAdmin.tsx`、`MyList.tsx`、`App.tsx`）嚴禁整份讀。
4. 規則存檔（2026-12-08）：`生成後_規則存檔.md`（規則 13～212、舊 3.1、舊 3.3 原文、SQL 檔清單）放 `docs\`，專案不放；`生成後.md` 有索引，標【含未決定／未驗證】的條目動工前用 `grep -n "^<編號>\. "` 讀原文。
5. 多世界平台兩份構想書（`桌遊異世界_多世界主題平台構想書_v1.2.1.md`、`桌遊異世界_視覺設計與美術素材製作規範_v1.2.1.md`）放 `docs\`，要做「桌遊異世界」才傳，專案先不放。
6. 〔AI 建議 2026-12-10，使用者未回「照建議」〕專案常駐檔每個聊天一開頭就整份佔掉上下文（2026-12-10 第四十八次重生後 `QUICKSTART.md` 約 83 KB、`生成後.md` 約 43 KB、本檔約 23 KB），屬於 `claude-9-tips.md` 第 13 條說的低訊號 token；下次合併重生時考慮讓常駐檔只留現況、索引與「做什麼要傳哪份」，第 5 節使用者決定等原文改放 `docs\`，要用時再傳。〔2026-12-11 第四十九次重生時使用者仍未回答，這次只做一般合併，常駐檔沒瘦身。〕〔2026-12-11 第五十次重生時使用者仍未回答，這次也只做一般合併，常駐檔沒瘦身。〕


專案檔案（claude.ai 專案「Boardgame」）只放：`QUICKSTART.md`、`生成後.md`、`bggName清單.md`、`商業模式.md`、`網站商業模式與產品設計筆記.md`、本檔、`claude-9-tips.md`（共七份，改完重傳覆蓋；`商業模式.md` 是 2026-11-30 起每個功能決策的依據，所以放專案）。其餘檔案在使用者電腦 `D:\BoardGameResultAI\docs\`（2026-11-30 起搬進 docs，搬移結果待回報〔未驗證〕；以前在根目錄），需要時由使用者拖進聊天室；完整對照見 `claude.ai該上傳甚麼.md`。動手改程式、改 .md 或改資料庫前，請使用者另傳 `QUICKSTART_教訓與陷阱.md`（通用教訓、技術陷阱）。

檔案拆分對照（2026-11-30 第二十九次重生；章節編號沒變、只是搬檔，下面各處「第 N 節」照這張表找檔）：
- `QUICKSTART.md`（本檔）：第 0～5 節、第 6 節前九條、第 8 節。`QUICKSTART_教訓與陷阱.md`：第 6 節「通用教訓」1～265 項、第 7 節技術陷阱 1～32 項、第 8 節歷次重生紀錄。
- `架構與資料庫.md`：第 1～10 節（含「10 補」「10 補 2」～「10 補 12」）。`架構_聚會房間與小工具.md`：第 11、12、13、16、17、20、21、25 節（第 25 節＝2026-12-02～04 新流程摘要、回合計數器、順位、終局分數、骰子畫面批、多人資訊面板定案，25.7＝2026-12-05 工具設定新流程與歷史設定，25.8～25.12＝2026-12-05～07 增補、小工具 QR 加入提案、第 2 批前端、25.10 補（3-A、3-B）、25.11（順位排列、我的聚會分數、成員等待畫面、改玩家名、規則抽屜）、25.12（賽馬、垃圾桶、搜尋框 ✕）；第三十八次重生新建，2026-12-02 設計原文 12 點與七批預設值原檔找不到，見該節開頭）。`架構_前端畫面與圖鑑.md`：第 14、15、18、19、21、22、23、24、25 節（第 24 節＝首頁圖示列收縮、第 25 節＝管理中心標題列 `toolSlot`；與上一檔的第 25 節是兩個不同的第 25 節）。
- `連帶關係圖.md`：第 1～8 節。`連帶關係圖_近期新增.md`：第 9～39 節（第 35～37 節＝規則 213 第一、二批與 205 ⑦，第 38 節＝規則 213 第三批，第 39 節＝規則 150）。
- `畫面改版.md`：第 1～9 節。`畫面改版_近期.md`：第 10～15 節。
- `快速複習.md`：第 1～3 節、4.C、第 5 節與附記。`快速複習_各款狀態_1.md`：4.A、4.B.1～4.B.10。`快速複習_各款狀態_2.md`：4.B.11～4.B.21。
- `未來目標.md`：第 1～11 節。`未來目標_已完成.md`：第 12 節。`未來目標_產品路線.md`：第 13 節。
- 存檔檔（2026-12-04 第三十九次重生新增，放 `docs\`，平常不傳、不放專案）：`QUICKSTART_現況存檔.md`＝舊已完成功能、待實測、較早待辦摘要；`生成後_待辦存檔.md`＝舊待辦 ⓪v～C（字體統一、AI 客服式規則助手、BGG 討論、手機卡頓等）與舊計數紀錄。要查舊待辦或功能現況時才傳。
- 不拆：`規則助手.md`、`卡表與資源資料蒐集清單.md`、`畫面清單.md`、`BGG討論整理規則.md`、`生成後.md`、`bggName清單.md`、`商業模式.md`。

AI 的責任：使用者開場說了要做什麼，AI 立刻對照下表，告訴他要傳哪幾份；使用者沒傳就先請他傳，不要憑印象改。
下表「傳」的檔有標第 N 節就只讀那一節；沒標節數的大檔，先 `grep -n "^#"` 找章節再讀，不整份讀。請使用者把要傳的檔放進同一個 zip，或只傳最小必要的幾份。

- 做快速複習／FAQ（新款或更新）：傳 `快速複習.md`，另傳規則書／FAQ 檔、`index.ts`（上傳目前版本）；新款先看 `risingSun.ts` 格式。
- 改資料庫函式／新表／集點／聚會／留言：傳 `架構與資料庫.md`＋`連帶關係圖.md`，並請他貼線上函式定義。
- 改規則助手搜尋／詞庫／同義詞／OCR／本機 AI：傳 `規則助手.md`（＋`連帶關係圖.md`）。
- 改畫面／CSS／深色模式／導覽列：傳 `畫面改版.md`＋要改的檔案（＋`連帶關係圖.md` 第 9 節）。
- 改小工具（`GameTools.tsx`、`game-tools.css`，在 `src\components\`、`src\styles\`）或首頁（首頁改版第一、二批與「最新桌遊討論」已完成，新檔 `DisplayControl.tsx`、`FilterTags.tsx`、`LatestDiscussions.tsx` 在 `src\components\`）：傳 `連帶關係圖.md`＋要改的檔（`App.tsx` 等）。
- 改小工具統一工作區（`GameTools.tsx`、`ToolWorkspace.tsx`、`PlayersSetup.tsx`、`DiceTool.tsx`、`LadderTool.tsx`、`IconPresetPicker.tsx`、`DiceEditor.tsx` 在 `src\components\`；`toolWorkspace.ts`、`scoreSheet.ts` 在 `src\lib\`；`tool-workspace.css`、`icon-picker.css`、`game-tools.css`、`score-sheet.css` 在 `src\styles\`）：傳 `架構與資料庫.md`（第 12、17 節）、`連帶關係圖.md`（第 11 節）與要改的檔；`GameTools.tsx` 的 `ToolsButton` 不可加 `title`。
- 改首頁工具列、篩選、排序、屬性、圖示提示（`HomeToolbar.tsx`、`FilterDrawer.tsx`、`App.tsx`、`libraryTypes.ts`、`filterStorage.ts`、`filter-sheet.css`、`home-toolbar.css`、`ht-tooltip.css`）：傳 `畫面改版.md`（第 9 節，先看 9.0）、`連帶關係圖.md`（第 10、11 節）與這些檔的**電腦上現在那份**（`App.tsx` 多個聊天室會改，不可用 AI 上次輸出的當底）。
- 做名詞長按（看圖、就地修改譯名）：傳 `架構與資料庫.md` 第 15 節、`卡表與資源資料蒐集清單.md` 第 9 節、`連帶關係圖.md` 第 10、11 節，並請他貼 `git log --oneline -- src/components/TermText.tsx` 與 `TermText.tsx`、`termImage.ts`、`termRegistry.ts`。
- 改計分表／資源計數器（`ScoreSheetTool.tsx`、`scoreSheet.ts`、`score-sheet.css`）或要補小工具深色背景：傳 `架構與資料庫.md`（第 12 節）、`連帶關係圖.md`、`GameTools.tsx`、`game-tools.css`、`score-sheet.css`；改資料庫函式另貼 `get_score_templates`、`save_score_template` 線上定義。
- 做首頁再精簡／留言板入口搬家（2026-11-25 使用者決定，見 `生成後.md` 3.1 第 12 項）：傳 `App.tsx`、`DisplayControl.tsx`、`LatestDiscussions.tsx`、聚會視窗檔（`MyList.tsx` 或留言板元件）、`架構與資料庫.md` 留言章節與 `連帶關係圖.md`，並貼 `get_notes_unseen_count` 線上定義。
- 改聚會房間、今日聚會、房間計時器、Realtime：傳 `架構與資料庫.md`（第 11 節）、`連帶關係圖.md`，並請他傳 `src\components\TodayGatherings.tsx`、`RoomTimer.tsx`、`MyList.tsx`（在 `src\`），以及貼線上函式定義。
- 做遊戲桌（聚會房間 4a 收尾／4b 同步／第五批旭日「持有」）：傳 `架構與資料庫.md`（第 11、13 節）、`連帶關係圖.md`、`src\components\GameTable.tsx`、`src\lib\gameTable.ts`、`RoomTimer.tsx`、`TodayGatherings.tsx`、`src\styles\game-table.css`、`room-timer.css`、`scoreSheet.ts`，旭日「持有」另傳 `src\data\component\risingSunCards.ts`；4b 動工前請他貼 `gathering_attendees` 線上定義。
- 改回合計數器、起始玩家與順位、終局分數、多人資訊面板（2026-12-04）：傳 `架構_聚會房間與小工具.md`（第 25 節）、`架構與資料庫.md`（10 補 2）、`連帶關係圖_近期新增.md`（第 22 節），並傳 `GameFinal.tsx`、`GameSeats.tsx`、`GameTable.tsx`、`gameTable.ts`、`gameTableSync.ts`、`RoomTimer.tsx`、`LadderTool.tsx`、`FinalScores.tsx`；改資料庫請他貼 `pg_proc` 線上定義（用函式名稱查，不要寫 `::regprocedure`）。
- 改聚會設定頁、聚會連結、QR Code：傳 `LoyaltyAdmin.tsx`（在 `src\`）、`架構與資料庫.md`、`連帶關係圖.md`；`QrCodeButton.tsx` 在 `src\components\`。
- 改規則分頁（官方 FAQ／BGG 討論／玩錯紀錄分頁、投稿鈕、「我的AI回覆」名稱）：傳 `畫面改版.md`（第 7 節）、`連帶關係圖.md`、`src\components\GameQa.tsx`、`GameModal.tsx`、`GameErrata.tsx`、`MySubmissions.tsx`、`src\GameDocuments.tsx`（在 `src\`）、`src\lib\useGameErrata.ts`；改規則助手裡的字樣另傳 `RulebookAssistant.tsx`。
- 做全站畫面統一（搜尋放大鏡、排序圖示、篩選圖示、說明收進「!」）：傳 `畫面清單.md`（進度表，每改完一頁就更新）、`畫面改版.md` 第 11、12 節、`連帶關係圖.md` 第 15、16 節與要改的檔；搜尋一律用 `SearchToggle`、排序一律用 `SortButton`、說明用 `SectionHelp`／`NoteBang`，不要每頁寫一套。
- 改聚會房間「今天的遊戲」封面、開桌預設工具、聚會視窗歷史聚會圖示、被加進桌的玩家流程（第三批第 11 項）：傳 `架構與資料庫.md` 第 13、20 節、`連帶關係圖.md` 第 16 節，並傳 `GameTable.tsx`、`TodayGatherings.tsx`、`gameTable.ts`、`room-covers.css`、`MyList.tsx`、`MyGatherings.tsx`、`gathering-dialog.css`。
- 改臨時專屬工具／計分表範本（第 14 項）：傳 `架構與資料庫.md` 第 12 節、`連帶關係圖.md` 第 16 節、`scoreSheet.ts`、`ScoreSheetTool.tsx`、`GameTable.tsx`，並請他貼 `score_templates` 與三個新函式（`get_score_template_stats`、`mark_score_template_temp`、`use_score_template`）的線上定義。
- 改管理中心「集點聚會→工具」分頁（各遊戲官方／分享專屬工具的缺口清單，2026-12-05）：傳 `LoyaltyAdmin.tsx`（在 `src\`）、`AdminCenter.tsx`、`ToolCoverageAdmin.tsx`（在 `src\components\`）、`架構與資料庫.md`（10 補 3、10 補 4）、`連帶關係圖_近期新增.md`（第 24～25 節），並請他貼 `get_score_templates`、`get_score_template_stats` 線上定義；專屬卡表資料在 `src\data\component\`，不在資料庫。
- 改小工具歷史設定、「設定遊戲」欄位、資源／計分表單編輯（2026-12-05）：傳 `架構_聚會房間與小工具.md`（25.7）、`連帶關係圖_近期新增.md`（第 24～25 節）、`ToolHistory.tsx`、`ToolWorkspace.tsx`、`ScoreSheetTool.tsx`、`RowsTable.tsx`、`GameTools.tsx`、`DiceSetup.tsx`、`TimerSetup.tsx`、`GameTable.tsx`、`scoreSheet.ts`（在 `src\lib\`）、`score-sheet.css`，`App.tsx` 只貼 `<GameTools` 附近。
- 做 BGG 討論（非官方 FAQ，新款或更新）：傳 `BGG討論整理規則.md`（固定流程、撰寫規則、分類表）、該款現有 `src\data\faq\unofficial\<款>Unofficial.ts`、官方 FAQ 檔與快速複習檔（有的話）、本次要整理的 BGG 討論串文字；登記只在 `unofficialRegistry.ts` 一處。改 BGG 討論畫面（篩選、卡片）：傳 `畫面改版.md` 第 10 節、`GameFaq.tsx`、`GameQa.tsx`、`gqa-filter.css`（兩個聊天室都改過，先 `Select-String -Pattern "PAGE_SIZE|SPLIT_META"` 確認版本）。
- 做圖鑑／名詞圖片（新增一款的圖鑑、長按看圖、就地修改）：傳 `架構與資料庫.md` 第 15、18 節、`卡表與資源資料蒐集清單.md` 第 9 節、`連帶關係圖.md` 第 12 節，並請他傳 `galleries.ts`、`TermGallery.tsx`、`TermText.tsx`、`termImage.ts`、`termRegistry.ts`、`term-image.css`、該款快速複習資料檔；圖片放私有 bucket `term-images/<遊戲資料夾>/`，zip 不進 repo。
- 改設定頁表格、聚會房間計分頁（計分紙、賽馬、折線圖）、第三個存檔點（專屬工具；2026-12-08）：傳 `架構_聚會房間與小工具.md`（25.7、25.13）、`連帶關係圖_近期新增.md`（第 28 節）、`畫面清單.md`（第 11 節），以及要改的檔（`RowsTable.tsx`、`ScoreSheetTool.tsx`、`ToolWorkspace.tsx`、`GameTable.tsx`、`ScoreGrid.tsx`、`ScoreViz.tsx`、`GameFinal.tsx`、`rows-table.css`、`score-paper.css`、`game-table.css`）；第三個存檔點另請他貼 `save_score_template`、`get_score_templates` 線上定義。
- 做小工具 QR 加入第 2 批收尾、第 3 批資源與計分骰子即時同步、順位（規則 64、66、68、69、178～180；資料庫與第 2 批前端已 push，`App.tsx` 掛 `<ToolRoomJoin />` 已於 2026-12-07 交付、待 push 與手機實測）：傳 `架構與資料庫.md`（10 補 5、10 補 9）、`架構_聚會房間與小工具.md`（25.2、25.8～25.10、25.14）、`連帶關係圖_近期新增.md`（第 25、26、30 節）、`商業模式.md`，並傳 `toolRoom.ts`、`useToolRoomSeats.ts`（在 `src\lib\`）、`ToolRoomJoin.tsx`、`ToolRoomQr.tsx`、`ToolWorkspace.tsx`、`GameTools.tsx`、`PlayersSetup.tsx`、`ScoreSheetTool.tsx`、`DiceTool.tsx`、`DiceTray.tsx`、`QrCodeButton.tsx`、`tool-room.css`、`scoreSheet.ts`；掛載另貼 `App.tsx` 處理 `useCheckinLink` 與 `<GameTools` 的附近；請他貼 `tool_rooms.sql` 現在那份或 `tool_room_*` 的 `pg_proc` 定義；順位另傳 `GameSeats.tsx`、`gameTable.ts`、`gameTableSync.ts`；擲骰跑馬燈與抽屜（規則 180）另傳 `DiceRollPanel.tsx`、`useToolRoomRolls.ts`、`DiceRollFeed.tsx`、`dice-tray.css`。
- 改全站選遊戲欄位（`GameSheetPicker.tsx`、`game-sheet-inline.css`）：傳 `畫面清單.md`（第 8 節）、`連帶關係圖_近期新增.md`（第 25 節）、七個呼叫端（`ToolWorkspace`、`NewGatheringWizard`、`AddToGatheringDialog`、`MySubmissions`、`NoteForm`、`PlannedGatheringsAdmin`、`RulebookBatchUpload`）；改外觀要逐一手機測。
- 做持有卡牌、房間「玩家／資源／卡片」分頁（規則 162、167、200、203、205，旭日與羅倫佐共用）：傳 zip（先 `unzip -l`）：`src\data\component\holdables.ts`、`src\components\TableHoldings.tsx`、`GameTable.tsx`、`src\styles\table-holdings.css`、`gameTable.ts`、`gameTableSync.ts`、卡表檔（`src\data\component\` 的 `risingSunCards.ts`、`lorenzoCards.ts`、`lorenzoDevCards.ts`、`lorenzoTerms.ts`，檔名依文件記載〔未驗證〕）、`termImage.ts`（卡圖）、`galleries.ts`（圖鑑）；另傳 `架構_聚會房間與小工具.md`（25.14 補 4、補 6）、`連帶關係圖_近期新增.md`（第 33 節）；新增一款持有卡＝寫轉接並在 `holdables.ts` 登記一行，卡一律要填分類（規則 205）；管理中心「持有」欄看 `ToolCoverageAdmin.tsx`（教訓 243）；SQL 不用改，`game_table_set_value` 已允許本人寫自己的 `hold`。
- 改房間「…」編輯的「工具」分頁與右上「＋」、玩家／資源／卡片分頁、進行中桌子縮小鈕（規則 202～204）：傳 `GameTable.tsx`（用 `grep -n` 定位）、`GameSeats.tsx`、`TodayGatherings.tsx`、`ScoreViz.tsx`、`game-table.css`、`today-room.css`、`officialTools.ts`（檔名依文件記載〔未驗證〕）；另傳 `架構_聚會房間與小工具.md`（25.14 補 5）、`連帶關係圖_近期新增.md`（第 33 節）；改清空 `resRows`／`scoreRows` 的做法另貼 `game_table_save_setup` 線上定義。
- 做官方工具開桌流程（擴充、模組、順位、起始能力；規則 206、208～212，新增一款官方遊戲的開桌步驟也看這條）：傳 zip（先列清單）：`src\data\component\officialTools.ts`、`tableRoles.ts`、`holdables.ts`、該款卡表與資源檔（例如 `lorenzoResources.ts`、`lorenzoScoring.ts`、`risingSunCards.ts`、`gaiaProjectCards.ts`），`src\components\GameStartFlow.tsx`、`GameSeats.tsx`、`GameTable.tsx`（用 `grep -n` 定位）、`TableHoldings.tsx`，`src\lib\gameTable.ts`、`gameTableSync.ts`，`src\styles\game-start-flow.css`；另傳 `架構與資料庫.md`（10 補 11）、`架構_聚會房間與小工具.md`（25.14 補 7）、`連帶關係圖_近期新增.md`（第 34 節）；每項資料先標基本版／擴充／模組（規則 210、教訓 252）；改資料庫另貼 `game_table_set_expansions`、`game_table_save_setup` 的 `pg_get_functiondef`。
- 做房間底部導覽、規則助手四分頁（快速上手併入）、終局計分直接頁、「行動」清單、拿掉「連結與影片」的 PDF 清單、2026-12-11 畫面問題（規則 213）：傳 zip（先列清單）：`src\components\GameTable.tsx`（用 `grep -n "快速上手\|終局計分\|規則助手\|順位"` 定位底部列）、房間規則抽屜元件（規則 83 新檔）、快速上手元件、`GameSeats.tsx`、`GameQa.tsx`、`RulebookAssistant.tsx`、`src\GameDocuments.tsx`，`src\lib\gameTable.ts`，`src\data\component\tableRoles.ts`、`holdables.ts`、`officialTools.ts`，`src\data\quickReview\lorenzo.ts`，`src\styles\game-table.css`、`gqa-filter.css`；檔名不確定先跑 `Get-ChildItem -Recurse src -Include *Rule*,*Quick*,*Review*,*Doc* | Select-Object FullName`；另傳 `架構_聚會房間與小工具.md`（25.14 補 7）、`連帶關係圖_近期新增.md`（第 34 節）、`畫面清單.md`（第 17 節）。
- 做賽馬／電視轉播／馬頭特寫／號碼布／手機計分鍵盤的修改（規則 196 已全部做完、199 修正；2026-12-10）：傳 `ScoreKeypad.tsx`、`scoreKeypad.ts`、`score-keypad.css`、`ScoreGrid.tsx`、`ScoreViz.tsx`、`ScoreRace.tsx`、`scoreReveal.ts`、`score-race.css`、`score-paper.css`（`ScoreKeypad.tsx`、`ScoreGrid.tsx`、`ScoreViz.tsx`、`ScoreRace.tsx` 在 `src\components\`；`scoreReveal.ts`、`scoreKeypad.ts` 在 `src\lib\`；CSS 在 `src\styles\`）；`GameTable.tsx` 只用 `grep -n "ScoreViz"` 定位；另傳 `連帶關係圖_近期新增.md`（第 29～31 節）、`畫面清單.md`（第 13、14 節）、`架構_聚會房間與小工具.md`（25.14 補 2、補 3）；羊毛氈素材在 `public\race\`。
- 改歷史分數排行榜、管理員改分刪分、我的聚會名次與眼睛圖示、結束這桌被拒絕（規則 197、198，2026-12-10）：傳 `FinalScores.tsx`、`MyGatherings.tsx`、`ScoreItemsDialog.tsx`、`useMyGatheringScores.ts`、`EndTableDialog.tsx`、`final-scores.css`（zip）；另傳 `架構與資料庫.md`（10 補 10）、`架構_聚會房間與小工具.md`（25.15）、`連帶關係圖_近期新增.md`（第 32 節）、`畫面清單.md`（第 15 節）；SQL 參考 `final_scores_admin.sql`、`final_scores_guard.sql`、`gathering_scores_keep*.sql`；前三高改資料庫算另貼 `get_game_final_scores` 完整定義。
- 修畫面被底部導覽列蓋住（規則 199）：傳 `vip.css` 與該畫面 CSS；先查是不是被固定元素蓋住（教訓 241）。
- 修手機鍵盤擋住動畫、做電視跳過鈕（規則 185，2026-12-09）：傳 `scoreReveal.ts`（`src\lib\`）、`ScoreRace.tsx`、`ScoreViz.tsx`、`ScoreGrid.tsx`、`GameTable.tsx`、`GameFinal.tsx`，CSS 由 AI 從這些檔的 import 找（`score-paper.css`、`game-table.css` 等，缺再請使用者傳）；另傳 `連帶關係圖_近期新增.md`（第 29、30 節）、`畫面清單.md`（第 13 節）；跳過要同步時另傳 `gameTableSync.ts`，走資料庫另貼 `game_table_set_value` 與 `game_table_players` 欄位定義（用函式名稱查 `pg_proc`，不要寫 `::regprocedure`）。
- 做功能階段的下一批：傳 `聚會功能總清單.md`（31 項，依建議順序挑一批）與 `待辦進度.json`（只在使用者說測過了才改狀態）；新想法只記總清單文末收件匣。做介面階段：傳 `介面階段待辦.json`，並確認使用者已說「想不到新功能了」。
- 做或改「行動」資料檔（規則 213 第二、三批；新增一款的行動也看這條）：傳 `src\data\component\gameActions.ts`（`REGISTRY` 登記）、`lorenzoActions.ts`（格式範本）、`risingSunActions.ts`、`gaiaProjectActions.ts`、`siderealConfluenceActions.ts`、`tableRoles.ts`，`ActionsView.tsx` 與 `game-actions.css`（資料夾〔未驗證〕，先 `Get-ChildItem -Recurse src -Include ActionsView*,game-actions*`），資料來源是該款快速複習檔（`src\data\quickReview\`）；另傳 `架構_聚會房間與小工具.md`（25.14 補 8～10）、`連帶關係圖_近期新增.md`（第 35、36、38 節）、`docs\卡表與資源資料蒐集清單.md`（規則 214：動 `src\data\component\` 任何檔，同一次回覆要一起更新這份）；中文標【待核對】，使用者看過才算發布；沒有輪流行動的遊戲改按階段整理（教訓 258）。
- 做設計系統、Token 化、動畫規範、主題包（2026-12-09）：傳 `桌遊異世界_UIUX改版與既有系統整合規範_v1.2.1.md`、`桌遊異世界_視覺設計與美術素材製作規範_v1.2.1.md`、`桌遊異世界_多世界主題平台構想書_v1.2.1.md`、`v1.2.1_修訂摘要.md`（〔使用者決定 2026-12-11〕v1.2.1 取代 v1.1 當定案版；不傳 v1.0、v1.1 與 `_1` 重複檔，這些舊檔怎麼處理仍〔未決定〕）、`未來目標_產品路線.md`（13.13、13.14）、`畫面清單.md`，另傳盤點結果 `docs\ui-inventory.md`（若已跑）；程式用 zip（先 `unzip -l`），一次一個資料夾；必守 CSS 硬規則見 `生成後.md` 規則 169。
- 做投稿測試平台、商業評估（2026-12-09）：傳 `未來目標_產品路線.md`（13.14）、`商業模式.md`（第 13 節）、`網站商業模式與產品設計筆記.md`（20.3、第 21、22 節）；用一兩句話說明屬於哪個使用者、對應哪個價值。
- 規劃新功能、問「還有什麼沒做」、募資、APP、產品路線：傳 `未來目標.md`。
- 做多世界主題平台「桌遊異世界」（盤點、提案、世界入口、主題系統、美術素材）：傳 `桌遊異世界_多世界主題平台構想書_v1.2.1.md`、`桌遊異世界_視覺設計與美術素材製作規範_v1.2.1.md`、`未來目標_產品路線.md`（13.11～13.13）、`畫面清單.md`，另請使用者傳 `src` 的 zip（一次一個資料夾，先盤點、不改程式）。
- 做情境式找桌遊、推薦、問答式引導、紀錄／回饋設計、導購：專案已放 `網站商業模式與產品設計筆記.md`，另傳 `未來目標_產品路線.md`（13.9、13.10）與 `商業模式.md`（第 12 節）。
- 做商業規劃、收費功能、定價、桌遊店版、授權問題：`商業模式.md`（專案已放）＋`未來目標.md` 第 0 節。〔使用者決定 2026-11-30〕開發方式改成與 AI 討論「對商業模式有什麼用」，不再只照使用者想要的功能做；使用者明確要求的修 bug、收尾照做。
- 動手改共用元件、hook、觸發器前：傳 `連帶關係圖.md`。
- 一般小修、問使用者決定或合作規則：本檔就夠。
- 文件維護／合併：〔使用者決定 2026-11-30〕不傳全部。AI 先請使用者傳 `生成後.md`，依第 8 節「合併要動哪些檔」對照表列出要動的檔，只請使用者上傳那幾份；合併重生時順便把 `生成後.md` ⓪z 裡已穩定或已完成的項目搬進存檔檔，主檔不要長回 80 KB 以上。（第四十四次實例：16 份打成一個 zip，AI 用腳本 append 存檔、只讀需要的段落；每次合併要傳的檔見 `QUICKSTART.md` 第 8 節對照表。）

文件內容分工：
- `架構與資料庫.md`：技術架構、Supabase 資料表與函式、CSV、身分與集點、前端主要功能、留言、Git 作業、募資與 APP。
- `規則助手.md`：規則助手 RAG、搜尋函式、同義詞、FAQ 搜尋、詞庫與未命中分析、測試題庫、本機 OCR。
- `快速複習.md`：快速複習／FAQ 的流程、格式、各款狀態（4.A 已 push、4.B 第十五次補入）、規則書內容類教訓、候選清單。
- `未來目標.md`：所有未完成目標總清單（只增不刪）。`連帶關係圖.md`：改 A 影響 B。`畫面改版.md`：畫面改版決定。`生成後.md`：修改紀錄與 push 計數。衝突時以 `生成後.md` 為準。
- 使用者手動維護的進度小檔（放 `src\data\`，不用上傳，做對應工作時才傳；使用者怕忘記，AI 開工前要提醒他更新）：`BGG file更新規則.md`（2026-11-30 內容：進行中＝卓越的羅倫佐、瘋狂鬼宅；Done＝星河交匯）、`BGG更新照片.md`（進行中＝空；完成＝瘋狂鬼宅、卓越的羅倫佐）、`BGG討論.md`（進行中＝旭日；完成＝聖域）。這三份各自指哪項工作、BGG 哪個區塊，AI 沒看過程式與流程〔未驗證，請問使用者〕。卡表與資源的工作清單是 `docs\卡表與資源資料蒐集清單.md`（規則 214：2026-12-11 起從 `src\data\component\` 搬到 `docs\`）。
