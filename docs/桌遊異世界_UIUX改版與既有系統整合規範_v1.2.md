# 桌遊異世界｜UIUX 改版與既有系統整合規範

- 文件版本：v1.2
- 文件定位：既有產品 UI／UX 改版、設計系統遷移與工程整合規範
- 適用對象：使用者、ChatGPT、Claude.ai、設計與工程協作者
- 適用專案：玩桌遊｜BoardGame／桌遊異世界
- 文件狀態：核准的規範基準；專案現況仍以實際盤點結果為準

---

## 一、目的與最高原則

本階段不是從零重做產品。保留既有資料、API、商業邏輯、權限與穩定功能，逐步改善資訊架構、操作流程、視覺一致性與多世界擴充能力。

1. 先理解問題與現況，再決定改法。
2. 逐頁、逐任務施工，每次先提案、核准再修改。
3. 手機與桌面同等重要，依任務重排資訊。
4. 未經核准不得改動資料、權限、商業邏輯或後端。
5. 未來擴充不等於現在過度工程化。
6. 世界主題服務體驗，不得干擾主要操作。

## 二、產品層次與邊界

### 2.1 既有核心產品
桌遊收藏、遊戲詳情、評分與紀錄、統計、規則助手、聚會與工具、留言心得、管理中心、Google 登入、訪客瀏覽、會員／VIP／管理員權限。以上為盤點方向，不代表每個功能現況已確認。

### 2.2 體驗改造層
導覽、資訊架構、搜尋篩選、卡片清單、表單、彈窗、狀態回饋、手機桌面配置、共用元件與設計系統。

### 2.3 未來多世界層
世界入口、世界皮膚、角色視覺、店家品牌入口與創作者主題套件。職業、等級、稱號與成長系統不是本期預設需求。

## 三、工具與核准邊界

### 3.1 預先核准工具清單
Claude 可依任務自行選擇清單內工具，不必每次逐項詢問：
- 設計協作：Figma、FigJam、Storybook。
- 前端：React、TypeScript、Vite、CSS Custom Properties、CSS Modules、專案既有工具鏈。
- 動態：Framer Motion、GSAP、Lottie、Rive；同一互動避免疊加多套引擎。
- 圖示：Lucide 或專案既有圖示庫。
- 美術：圖像生成、影像後製、向量繪圖、3D、專屬 LoRA／模型工具、合法授權資產平台。
- 測試：Playwright、Lighthouse、axe-core、Storybook accessibility addon、Vitest、React Testing Library。

新增 npm 套件前須檢查維護狀態、授權、相依性、安全性、Bundle 影響與替代方案。可在核准範圍內安裝一般開發依賴；升級主要框架、建置工具或大規模相依套件仍須提出影響評估。

### 3.2 外部帳號、服務與資料規則
Figma 等工具已列入預先核准的工具類型，但這不代表授權建立新外部帳號、購買方案、輸入付款資訊、啟用付費雲端服務，或上傳私有程式碼／使用者資料。上述行為均須先取得使用者明確核准。工具使用核准、帳號核准、支出核准與資料上傳核准是四件不同的事。

### 3.3 必須另行核准的變更
不得自行修改資料表、欄位、索引、RLS、RPC、Trigger、SQL；不得改變登入、訪客、會員、VIP、管理員、點數、評分、統計、資料保存與可見性；不得刪除入口、合併資料來源或大規模搬移檔案。若確有必要，先提出原因、影響、替代方案、遷移與回復計畫。

### 3.4 變更分類
每次提案與完工回報標示：UI-only、UX-flow、Frontend-logic、Backend/data、Future-ready。Backend/data 必須有獨立明確核准。

## 四、設計原則

- 從使用者想完成的事情出發，而不是從資料表或功能分類出發。
- 先提供情境／任務入口，再以搜尋與篩選縮小範圍。
- 每次記錄都應連結回顧、統計、分享或下一步用途。
- 降低重複輸入與表單負擔，允許先快速記錄再補細節。
- 重要資訊先呈現，低頻內容逐步展開。
- 直覺圖示可減少文字，但陌生或重要操作仍需標籤／tooltip。
- 色彩不能是唯一狀態提示；動畫不可阻礙操作。
- 主要操作需可預期、有回饋，並支援鍵盤與觸控。

## 五、每次改版流程

1. 確認頁面、主要使用者、任務、問題、範圍與成功條件。
2. 盤點路由、元件、樣式、資料來源、狀態、權限、裝置差異與 Bug。
3. 提出使用者流程、空／錯誤／載入／權限不足狀態。
4. 提出桌面與手機方案、資訊層級、無障礙與極端狀態。
5. 列出修改檔案、重用元件、資料影響、測試、風險與回復方式。
6. 等待明確核准後分批實作；發現範圍外問題先停下回報。
7. 完工後提供檔案清單、測試結果、截圖與未完成事項。

## 六、Token 化與共用元件

### 6.1 現有深色模式遷移（最高優先）
目前深色模式是 CSS 覆蓋式做法。先只讀盤點 class、selector、硬編碼色碼、`!important`、元件例外與狀態樣式，再建立淺色／深色 Token 對照。逐元件遷移並保存截圖；未驗證前不可一次刪除舊覆蓋 CSS。

### 6.2 最小可用 Token 集（第一個樣板必備）
第一個「聚會房間與小工具」樣板至少具備：
- Surface：`surface.canvas`、`surface.panel`、`surface.elevated`、`surface.scrim`
- Text：`text.primary`、`text.secondary`、`text.disabled`、`text.inverse`
- Border：`border.default`、`border.subtle`、`border.focus`
- Action：`action.primary`、`action.secondary`、`action.disabled`
- Status：`status.success`、`status.warning`、`status.danger`、`status.info`
- Spacing：`space.1` 至 `space.6`，採一致尺度
- Typography：`font.family.body/display`、`font.size.xs/sm/md/lg/xl`、`font.weight.*`、`line-height.*`
- Radius：`radius.sm/md/lg/pill`
- Shadow：`shadow.card/popover/modal`
- Control：按鈕高度、輸入高度、圖示尺寸、最小觸控目標
- Motion：`motion.duration.micro/standard/feedback/scene`、`motion.easing.standard/emphasized/enter/exit`
- Disabled：`opacity.disabled`
- Layer：經盤點後為現有 1200／1210／1220 建立語意別名；不得猜測或重分配其用途。

淺色與深色使用相同語意名稱、不同值。Theme Package 只能覆寫白名單 Token，不得注入任意 CSS。

### 6.3 Token 層級
Primitive（原始值）→ Semantic（語意用途）→ Component（元件用途）→ Theme Package Overrides（允許覆寫的白名單）。元件優先使用 Semantic Token；不得散落世界專屬硬編碼色碼。

### 6.4 圖示抽象層
資料只保存穩定語意 ID，例如 `resource.wood`。顯示優先序：使用者自選 Emoji／個人圖示 → Theme Package → 平台圖示庫 → 文字備援。切換主題時保留使用者選擇；可主動恢復預設。圖示須具備語意標籤，不可只靠顏色區分。

### 6.5 共用元件清單
按鈕、圖示按鈕、卡片、資訊面板、搜尋與篩選、表單、彈窗、抽屜、手機底部面板、Tabs、表格、清單、Badge、Toast、Loading、Skeleton、Empty、Error、玩家卡、資源列、卡片區、計分面板與工具列。

### 6.6 元件抽象與 Supabase 解耦
**Storybook 的前置條件是呈現元件不得直接依賴 Supabase hooks。**
- Page／Container／Adapter 層負責 Supabase hooks、登入者、資料讀取、訂閱與資料轉換。
- 可重用 UI 元件只接收 props：玩家資料、資源值、卡片、loading／error 狀態、權限呈現旗標與 callback。
- UI 元件不得直接呼叫 Supabase client、取得目前使用者、讀寫資料表或自行訂閱資料。
- 對外 props 使用明確型別；資料缺漏與載入狀態由呼叫端提供。
- Storybook 使用 fixtures／mock data 展示正常、空資料、載入、錯誤、唯讀與極端數值；不需要真實 Supabase 登入或連線。
- 若元件確實是資料容器，不得假裝成純 UI 元件；應明確命名並與可重用呈現元件分層。

## 七、既有 CSS 硬性規則

以下是不可被 Token 化、動畫或換膚需求破壞的既有工程限制：

1. **頂端列（Top Bar）及影響其定位的祖先／包裝層，不得使用 `backdrop-filter`、`transform` 或 `filter`。** 這些屬性可能建立新的 containing block／stacking context，造成固定定位或層級異常。
2. **保留既有視窗 z-index 層級 1200、1210、1220。** 不得重新分配、排序、覆蓋或新增競爭層級。先盤點各層實際用途，再建立語意 alias；不確定用途時保留原值並回報。
3. **`fonts.css` 必須維持最後一個 CSS import。** 不得把其他 CSS import 移到它後面；若需調整載入順序，先提出影響分析。
4. **不得新增覆蓋式 CSS。** 不新增為了壓過既有規則的重複 selector、`!important`、patch／override stylesheet。應直接修改原始樣式來源，逐步將硬編碼值替換成 Token。
5. 每次修改 Top Bar、modal、popover、drawer、fixed／sticky 元件，均需測試手機與桌面定位、遮罩、捲動及點擊穿透。

若既有程式中已存在違反上述規則的情況，先列為現況問題；不得藉改版擴大或新增違規。

## 八、手機與桌面

- 手機先確認高頻任務，避免把桌面多欄硬縮小。
- 觸控目標與間距足夠；避免重要操作藏在 hover。
- 主要操作優先可見，次要設定可收合。
- 聚會房間手機優先顯示自己的資源與卡片，同時保留其他玩家目前資源摘要及總有效卡片效果。
- 桌面可增加多欄資訊，但不得改變資料意義。
- 測試 375、390、430px 等常見手機寬度及桌面寬度；實際 breakpoint 以專案盤點與測試決定。

## 九、動畫、動態背景與音效

### 9.1 分層與用途
背景分為靜態底圖、低頻環境動態、前景裝飾與互動回饋。環境動畫不得與主要文字／操作競爭。動畫只用於狀態變化、層級提示、場景轉換與操作回饋。

### 9.2 時間與緩動
以 Token 管理 micro、standard、feedback、scene 時長及 standard、emphasized、enter、exit 曲線。具體毫秒值由第一個樣板實測後定版；避免每個元件各自定義。避免無限循環高耗能動畫。

### 9.3 工具分工
CSS transition／keyframes 用於簡單狀態與微互動；Framer Motion 用於 React 元件轉場；GSAP 用於複雜時間軸；Lottie／Rive 用於經審核的專用動畫資產。單一互動只選一套主要引擎，避免重複控制同一元素。

### 9.4 音效
預設靜音或不自動播放；由使用者主動開啟。提供全站靜音與音量控制，不得以音效作為唯一回饋，不得干擾聚會語音或主要流程。

### 9.5 Reduced Motion
尊重 `prefers-reduced-motion`，提供低動態替代：停用視差、循環背景、非必要位移與縮放；以淡入淡出或即時狀態切換替代。主要操作不依賴動畫完成。

## 十、Lighthouse 與 SEO 驗收策略

### 10.1 先量測基準，再訂改善目標
不得直接把任意分數當作現況或硬性承諾。第一輪先對正式部署版本建立 baseline：
- 記錄日期、版本／commit、測試 URL、裝置類別（Mobile／Desktop）、瀏覽器與 Lighthouse 版本。
- 對主要公開路由與登入後代表性路由分別測試。
- 每個路由至少重複量測，記錄 Performance、Accessibility、Best Practices、SEO 與核心 Web Vitals／主要診斷。
- 保留報告、截圖與主要瓶頸；區分第三方服務、網路波動與程式本身因素。
- 依 baseline 與使用者任務訂出分階段改善目標，再逐項改善與回測。不得為追分數犧牲功能、資料完整性或視覺品質。

### 10.2 登入後 SPA 的 SEO 範圍
登入後的私人頁面（收藏、個人統計、聚會房間、管理中心等）通常不是搜尋引擎導流入口，不應以「每頁都必須被索引」為目標。這些頁面應優先確保登入保護、可用性、效能與無障礙；私人內容不得因 SEO 而公開。

適合 SEO 的公開頁面可包括：公開世界入口、公開活動頁、公開創作者作品集／作品介紹、公開規則或平台介紹。這些頁面才規劃 title／description、canonical、robots、Open Graph、sitemap、結構化資料，以及必要時的 prerender／SSR。SPA 的 Lighthouse SEO 分數不等於已被索引，也不保證搜尋排名。

### 10.3 Lighthouse 以外的驗收
搭配 Playwright 主要流程、視覺回歸、axe-core／鍵盤測試與真實裝置抽查。分數只作診斷，不取代任務成功率與可用性。

## 十一、Storybook、Playwright 與品質流程

### 11.1 Storybook
在 UI 元件已與 Supabase hooks 解耦後建立 Storybook。每個主要元件至少展示 default、loading、empty、error、disabled、read-only、long content、mobile 與 dark／theme 狀態。Storybook 只使用 mock fixtures，不依賴真實使用者資料。

### 11.2 Playwright
對登入／訪客、主要導覽、收藏、聚會房間、資源增減、卡片操作、計分、權限邊界與手機操作建立端對端測試。視覺回歸截圖需固定 viewport、測試資料與主題狀態。

### 11.3 驗收證據
完工回報提供：修改檔案、測試命令與結果、Playwright 截圖、Lighthouse baseline／回測差異、Storybook 頁面、已知限制與回復方式。未執行的測試必須標示未執行，不可宣稱通過。

## 十二、第一個樣板與統一施工順序

唯一施工順序：
0. 現況盤點與基準。
1. 深色覆蓋 CSS Token 化規劃與遷移。
2. Theme Package、圖示抽象層、動畫與音效契約。
3. 共用元件與 Storybook（先解耦 Supabase hooks）。
4. 聚會房間與小工具第一個完整樣板。
5. 逐頁擴展既有功能。
6. 世界入口與地下城主題。
7. 其他世界、店家品牌入口與創作者主題包。
8. 產品 B 投稿／出版商流程另行驗證。
9. 最後評估角色職業、等級、稱號與成就。

第一個樣板必須涵蓋玩家摘要、自己的資源／卡片、其他玩家狀態、資源計數器、卡片效果、工具切換、終局計分、Emoji 自選、主題回退、手機版、動畫與 Reduced Motion。

## 十三、完工與交接格式

每次施工回報：
- 本次目標／範圍／不處理項目
- 修改檔案與原因
- UI／UX／前端／後端影響分類
- 手機與桌面差異
- 測試項目、結果與證據
- 尚存問題、風險與回復方式
- 是否需要更新規格文件

不得將示意圖當成實際 UI，不得將未核准功能列為已完成。
