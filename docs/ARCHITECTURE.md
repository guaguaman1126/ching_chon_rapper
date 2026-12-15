# 系統架構

原生 ES 模組與靜態網站，無後端及執行期資料庫。

| 模組 | 職責 |
|---|---|
| src/core.mjs | TSV 解析、韻母／韻腳、索引、canPair、舊 AABB 校對抽詞 |
| src/rhymes.mjs | 主題候選池、混合押韻、配對容量、歷史與預覽 |
| src/session.mjs | 遊戲狀態、預備拍、長度、拍點與預覽列 |
| src/audio.mjs | Web Audio 解碼、伴奏、切換與停止排程 |
| src/lookup.mjs | 詞語與多音字讀音查詢 |
| src/ui.js | DOM、控制事件、動畫、音訊／session 協調 |
| src/practice.html、practice.css、logo.svg | 練習頁模板、樣式、標誌 |
| src/review.html | 校對頁模板及互動 |
| tools/io.mjs、build.mjs | 資料編譯、統計與 HTML 生成 |
| tools/render.mjs、readings.mjs、diff.mjs、release.mjs | 伴奏、讀音資料、規則比較、正式詞庫匯出 |

```mermaid
flowchart TD
    D[data TSV / JSON] --> B[tools: compile / build]
    B --> H[dist HTML + lexicon + audio + reports]
    H --> UI[Browser UI]
    UI --> S[session]
    S --> R[rhyme deck]
    UI --> A[Web Audio]
    R --> C[core / catalog]
    UI --> L[lookup]
    L --> C
```

## 邊界與資料流
- 建置期產生韻腳索引、完整詞庫及合成音檔；目前將詞庫、CSS、JS、Base64 音訊嵌入 HTML。
- 抽詞與歷史在瀏覽器 RAM；不按詞請求伺服器。主題改變才重建候選索引。
- 音訊時鐘主導拍點，失敗才用 performance.now；UI 不應另設獨立遊戲時鐘。
- 現行 deck peek/next 回傳帶 mode、rhymeKey 附加屬性的陣列；後續改善見 ROADMAP。
- 不直接修改 dist；輸出由 npm run build 生成。
