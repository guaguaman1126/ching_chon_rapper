# 系統架構

原生 ES 模組與靜態網站，無後端及執行期資料庫。

| 模組 | 職責 |
|---|---|
| src/core.mjs | TSV 解析、韻母／韻腳、索引與共用配對規則 canPair |
| src/rhymes.mjs | createRhymeDeck、主題篩選、混合押韻、配對容量、歷史與預覽 |
| src/session.mjs | 遊戲狀態、預備拍、長度、拍點與預覽列 |
| src/audio.mjs | 按需下載、PCM 解碼與快取、Web Audio 排程 |
| src/lookup.mjs | 詞語與多音字讀音查詢 |
| src/ui.js | DOM、控制事件、動畫、音訊／session 協調 |
| src/practice.html、practice.css、logo.svg | 練習頁模板、樣式、標誌 |
| src/review.html、review.mjs | 校對頁互動與專用 AABB 試讀抽詞器 createSampler |
| tools/io.mjs、build.mjs | 資料編譯、統計與 HTML 生成 |
| tools/render.mjs、readings.mjs、diff.mjs、release.mjs | 選用伴奏合成、讀音資料、規則比較、正式詞庫匯出 |

```mermaid
flowchart TD
    D[data TSV / JSON] --> B[tools: compile / build]
    B --> H[dist HTML + lexicon + audio + reports]
    H --> UI[Browser UI]
    UI --> S[session]
    S --> R[createRhymeDeck]
    B -->|rounds.tsv| R
    V[release] --> R
    UI --> A[Web Audio]
    R --> C[core / catalog]
    UI --> L[lookup]
    L --> C
```

## 邊界與資料流
- 建置：詞庫索引、CSS、JS 嵌入 dist/index.html；依 tracks.json 複製 WAV 至 dist/audio/<id>.wav。原始素材不發布。
- 執行：HTTP Server（本機 Python／正式 Vercel）只提供靜態檔；開始時 Fetch 所選曲目與節拍器，解碼為 AudioBuffer 並在本頁 Map 快取。無串流、無逐詞 API。
- 練習、報表與發布驗證共用 createRhymeDeck；rounds.tsv 為固定種子 20261214 的前 120 組逐詞報表。
- 抽詞與歷史在瀏覽器 RAM；不按詞請求伺服器。主題改變才重建候選索引。
- 音訊時鐘主導拍點，失敗才用 performance.now；UI 不應另設獨立遊戲時鐘。
- 現行 deck peek/next 回傳帶 mode、rhymeKey 附加屬性的陣列；後續改善見 ROADMAP。
- 不直接修改 dist；輸出由 npm run build 生成。
