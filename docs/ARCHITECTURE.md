# 系統架構

原生 ES 模組與靜態建置。練習頁直接讀取 Supabase 公開唯讀詞庫，資料結構見 [DATA](DATA.md)。

| 模組 | 職責 |
|---|---|
| src/core.mjs | 注音韻母與詞對識別 |
| src/remote-lexicon.mjs | 載入 Supabase 五表、驗證資料並建立索引 |
| src/single-deck.mjs | 單押抽詞、主題聯集、歷史重用與預覽 |
| src/rhymes.mjs | 單押配對與剩餘容量計算 |
| src/session.mjs | 遊戲狀態、預備拍、長度、拍點與預覽列 |
| src/audio.mjs | 按需下載、PCM 解碼與快取、clipGrid / clipOffset、Web Audio 原生循環與排程 |
| src/remote-lookup.mjs | 正式單押查詢、中文末音節與多音字解讀 |
| src/boot.js | 載入鎖定、失敗重試及啟動練習頁 |
| src/ui.js | DOM、控制事件、動畫、音訊／session 協調 |
| src/practice.html、practice.css、logo.svg | 練習頁模板、樣式、標誌、Lucide 控制與節奏拍點圖示，另有作者頭像與教學示意圖 |
| tools/io.mjs、build.mjs | 素材複製、首頁生成與舊輸出清理 |
| tools/render.mjs、readings.mjs | 選用伴奏合成與讀音資料維護 |

```mermaid
flowchart TD
    D[設定、字音與素材] --> B[build]
    B --> H[dist 首頁、圖示、圖片與伴奏]
    H --> Boot[boot]
    DB[Supabase] --> Boot
    Boot --> UI[Browser UI]
    UI --> S[createRemotePractice]
    S --> Deck[createSingleDeck]
    Deck --> P[createPairing]
    UI --> A[Web Audio]
    UI --> L[createRemoteLookup]
```

## 圖示引用

`src/practice.html` 內嵌使用中的 SVG `<symbol>`，以 `i-<圖示名稱>` 為 ID。靜態控制直接用 `<use href="#i-…">`，動態圖示由 `src/ui.js` 的 `icon()` 更新引用。Beat 選單先查 `trackIcons[track.id]`，再使用 `genreIcons[track.style]`，讓單曲圖示獨立於曲目分類。

Lucide Symbol 保留官方 SVG 的子元素及幾何，建置時將 [授權原文](LICENSE-LUCIDE.txt) 隨練習頁輸出。設計與使用規則見 [SPEC](SPEC.md#icon-library)。

## 詞庫載入

`loadLexicon({url, key})` 接受 Supabase 專案根網址與公開金鑰。五表並行讀取，各表依主鍵排序、每頁至多 500 筆，單次請求逾時 15 秒。依 Content-Range 及實收筆數續取，檢查分頁連續性和總數。每次呼叫獨立讀取，失敗時拒絕整次載入，由呼叫端重試。沒有持久快取或 TSV 回退。

成功後回傳四個 Map，僅留在呼叫端記憶體中。
- `byId` 以詞 ID 對應原始欄位詞條，保留 `rhyme_group` 與 `is_chinese`。
- `groups`、`categories` 以數字 ID 對應 `{id, name, words}`，共用同一批詞物件，保留空主題。
- `rules` 以韻母或完整音節對應韻組 ID。中文末音節去調後先比對完整音節，再比對 `finalOf` 結果。英文採人工分組。

## 單押引擎

- `availableCategories(lexicon)` 只列有詞的主題，提供 ID、名稱及實際詞數。`createSingleDeck(lexicon, {categoryIds, limit, random, blockedPairs})` 預設全選非空主題，依詞 ID 取聯集，按資料庫韻組抽詞。名稱由 `groups.get(groupId).name` 取得。
- 共用 `rhymes.mjs` 的 `createPairing` 計算可行配對與剩餘容量。相鄰組換韻，2、4 詞都能收尾時各半。組內 ID 不重複，每對中文末字不同，英文不按尾字母分組。雙向封鎖依傳入的詞面配對，沿用 `data/rules.json` 的 blockedPairs 格式。
- `peek()` 預覽，`next()` 才記錄，回傳 `{groupId, words}`。固定與無限場都優先使用未抽詞，必要時依上次出現位置由早到晚補足合法配對。每個詞 ID 僅保留最近一次位置，歷史筆數不超過所選詞數。若詞庫足夠，不為擴成 4 詞而額外加入最近 119 詞內的第二對。結束或無合法解時回傳 null。
- 已知詞直接用 `rhyme_group`。未知中文詞由 `createRemoteLookup` 按末字讀音查 `groupForSyllable`，以本機字音表補充可確定的分類。

## 練習狀態與無解處理

`createRemotePractice` 接收載入後的索引，以遊戲時鐘推進目前小節、拍點與預覽。`rhymeGroup` 保存 groupId 和 words，currentBar、currentBeat、groupPosition 從 1 起算，groupSize 為組長。rows 帶有小節號、詞條、組別與交替色 colorSlot，startIndex 從 0 起算。顏色依組序交替。UI 以 groupSize 與 groupPosition 繪製短線，按 currentBar、currentBeat 及各列的 colorSlot 標示小節與拍點。主提示詞在換詞、板面尺寸或字型載入狀態變動時依可用寬度切換音波及字級。下方英文詞卡另用 fitEnglish 控制縮放與換行。正式場次由 Session 的 ready 與 tempoLocked 控制可調速時段，UI 另鎖定伴奏載入期間的輸入。

開場、取詞或預覽無解時，Session 透過 `finished` 停止推進，以 `problem` 區分正常完成。UI 停止播放、清空預覽，改選有效設定後重建詞列。

## 邊界與資料流
- 建置：公開連線設定、曲目、封鎖配對、查詞用字音、CSS、JS 嵌入 dist/index.html；複製 `src/author.png` 與 `src/tutorial-spotlight.png` 至 dist，依 src/controls/ 複製 SVG 至 dist/controls/，依 tracks.json 複製 WAV 至 `dist/audio/<id>.wav`。建置移除已淘汰的校對頁與報表，再生成正式練習頁。移除曲目或更換 ID 後，舊檔可能仍留在公開目錄。
- 執行：HTTP Server（本機 Python／正式 Vercel）只提供靜態檔；開始時 Fetch 所選曲目（舊曲另載入節拍器），解碼為 AudioBuffer 並在本頁 Map 快取。無串流、無逐詞 API。
- 抽詞與歷史在瀏覽器 RAM；不按詞請求伺服器。重練或改選主題、長度時重建詞組。
- 音訊時鐘主導拍點，失敗才用 performance.now；UI 不應另設獨立遊戲時鐘。曲目 JSON 選用 firstBeatOffsetSec、introBeats、loopBeats、tempoLocked；原生 loopStart/loopEnd 由 BPM 與拍數計算，續播以累積音軌拍數映射局部循環。正式練習 total 獨立於音軌拍數。
- 不直接修改 dist；輸出由 npm run build 生成。
