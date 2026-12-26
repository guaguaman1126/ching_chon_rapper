# 驗證報告：Figma 色彩變數整合與 Foundations 精簡

- 日期：2026-12-27
- 任務：使用者指定整合並移除 BPM Control Collection、精簡 Foundations、移除重複手動色票。
- 基準 Git HEAD：bc34ceefb341c4b9e2bce928a6c8be414dd49b0a；工作樹已有 Nicole Kidman、UI、文件及驗證報告等未提交修改，保留。
- 範圍：Figma 設計檔及本報告／CHANGELOG；不修改前端程式、資料庫、正式畫面及 Main Components。
- 驗收依據：使用者指定三項、TESTING SOP；保留全域變數色值及既有元件，新增驗收實例不得斷開來源。
- 環境：Figma MCP；GuaGuaManLaptop PowerShell。
- 設計檔：https://www.figma.com/design/hpWyWtJBLIVg34vmDMHDrQ/

## 驗收紀錄

| 項目 | 必驗？ | 預期／通過標準 | 狀態 | 實際結果、證據 |
|---|---|---|---|---|
| 舊變數相容性 | 是 | 10 個變數有相同解析值、類型的全域對應 | PASS | 10/10；4 基礎色、5 語意色、1 尺寸；無外部 Alias 引用。 |
| 舊引用檢查 | 是 | 移除前後四頁無舊集合引用 | PASS | 移除前掃描 18,624 個圖層及 14 個本地樣式，無舊引用；移除後掃描 18,540 個圖層，含純色填色、描邊、效果、文字範圍及明確 Mode，無舊引用。 |
| 變數集合 | 是 | 移除 BPM Control，保留三個全域集合 | PASS | 4→3 collections，82→72 variables；Primitives 30、Semantic Colors 34、Dimensions 8；未修改既有全域變數。 |
| Foundations | 是 | 保留實用驗收、尺寸與字體；移除重複色票與手動 HEX | PASS | 移除 29+33 色票及 62 HEX 標註；頁內 HEX 標註剩 0；保留 Dimensions（120:724）、Typography（120:750），新增 Color usage（147:449）。 |
| 實例連結 | 是 | 所有新增實例均有 Main Component | PASS | 12/12 解析成功；BPM、設定、韻組、間奏、播放／重啟。 |
| 設計視覺檢查 | 是 | 新驗收面板正常顯示，韻組及間奏有黑板背景 | PASS | 最終 Figma 截圖 768×1080；黑板底色綁定 surface/board，文字清晰可見；BPM 展示為既有元件預設值，非 Nicole 曲目規格。 |
| 全部正式畫面逐像素比較 | 否 | 若調整正式畫面則須比較 | NOT_RUN | 本次未寫入 Screens、Archive 或 Main Components；僅核對引用，不聲稱逐畫面視覺回歸。 |
| 自動化測試、瀏覽器、實機及 SQL | 否 | 前端或資料庫變更時執行 | N/A | 純 Figma 架構整理，無程式及 DB 變更；不重建 dist。 |

## 未通過／未驗證事項

- 未做正式 Screens 的逐畫面像素比對，也未比對前端 CSS；本次只整理設計系統，不代表網站同步實作。
- 未發布設計 Library；既有 BPM Main Component 位置不變。外部檔案引用未稽核。

## 交付結論

- 實作：三項指定修改完成。
- 驗收：Figma 本次範圍的必驗項目通過；逐畫面比對及前端同步未執行。
- 發布：無部署、無 commit、無 push、無資料庫變更。
- 最終差異：git diff --check 與新報告 whitespace 檢查通過；CHANGELOG 報告連結存在，原工作樹修改保留。
