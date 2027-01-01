# 開發待辦

狀態只記未完成／待驗證項。已完成變更移至 CHANGELOG；一般優先級 P0 > P1 > P2 > P3，但 DATA-002 改版依下列依賴順序執行，每次只實作指定 ID。

## DATA-002：Supabase × Figma 前端改版

### 6D 補修：主提示詞優先保留最大字級（使用者試玩通過）

1. 每個中英文提示詞都從目前兩字詞的最大字級與最大音波開始試排。依實際可用寬度與字寬判斷，左右各保留 8 px 間距。390 px 設計基準的最大字級為 82.5 px，單側音波最大為 61 × 66 px。
2. 空間不足時維持最大字級，左右音波同步縮小，只縮到整詞放得下為止。單側音波最小為 30 × 28 px，依[核准的 Figma 小音波](verification/2026-12-31-prompt.md)。
3. 兩側音波都縮至最小仍放不下時，才縮小字體，取可完整單行顯示的最大字級。換詞、視窗尺寸改變或字型載入後，從最大值重新計算。

驗收涵蓋兩字短詞維持雙最大值、中等寬度詞只縮音波、極長詞在最小音波下才縮字。手機及桌面都須能完整讀到詞，文字與音波之間保有間距。使用者已確認本項通過。

- 6D 倒數對齊（暫緩）：依 [CountdownDigit 驗證紀錄](verification/2026-12-31-countdown.md) 同步固定比例容器與各數字的光學校正，實測手機和桌面倒數，維持波形位置與原播放時序。

目標：以 Supabase 為唯一正式詞庫及分類來源，完成單押引擎、Session 整合及 Figma 前端改版，再移除舊功能。以下是**待實作規格**，不是現行網站功能；各階段通過驗收後才更新 [SPEC](SPEC.md)、[ARCHITECTURE](ARCHITECTURE.md)、[DATA](DATA.md) 的相關現況及 CHANGELOG。基準為 2026-12-27 Git c69c6ac；後續每次重新記錄 HEAD/status。

### 階段與依賴

| 階段 | ID | 狀態 | 前置 | 範圍及完成門檻 |
|---|---|---|---|---|
| 6B | UI-002B | 配色已確認 | [UI-002A 試玩通過](verification/2026-12-28-ui-002a.md) | 綠板、四拍及英文長詞已實作。使用者確認保留淺藍底深藍編號、淺紅底深紅編號，見[配色驗證](verification/2026-12-29-bar-color.md)。 |
| 6D 前置 | UI-002D-FIGMA | 使用者已通過 | UI-002D-ICONS、UI-002D-CONTENT、UI-002D-PROMPT 的 Figma 部分 | [正式畫面](https://www.figma.com/design/hpWyWtJBLIVg34vmDMHDrQ/Game?node-id=131-2140) · [一般練習](https://www.figma.com/proto/hpWyWtJBLIVg34vmDMHDrQ/Game?page-id=118-449&node-id=131-2140&starting-point-node-id=131-2140) · [Nicole](https://www.figma.com/proto/hpWyWtJBLIVg34vmDMHDrQ/Game?page-id=118-449&node-id=139-7040&starting-point-node-id=139-7040) · [驗證紀錄](verification/2026-12-31-figma.md) |
| 6D | UI-002D | 使用者試玩通過 | UI-002D-FIGMA | 檢查教學、作者與授權、全螢幕、音波及完成頁，見[整合驗證](verification/2026-12-31-ui-002d-web.md)。 |
| 7 | TECH-004 | 本機驗證通過，待使用者試玩 | UI-002D | 完全移除雙押、舊詞庫執行路徑、獨立校對頁及專用建置產物；保留必要來源、授權及共用測試。[驗證報告](verification/2027-01-01-tech-004.md) |
| 8 | QA-001 | 待驗證 | TECH-004 | 全站整合驗收、設計比對、資料與音訊回歸；通過後結束 DATA-002。 |

### 階段 6：Figma → 前端（資料與 Session 完成後）

設計依據：[Figma 01 — Screens](https://www.figma.com/design/hpWyWtJBLIVg34vmDMHDrQ/?node-id=118-449)、[02 — Components](https://www.figma.com/design/hpWyWtJBLIVg34vmDMHDrQ/?node-id=83-424)、[03 — Foundations](https://www.figma.com/design/hpWyWtJBLIVg34vmDMHDrQ/?node-id=83-425)。原始確認稿 [16 / 預備拍 4](https://www.figma.com/design/hpWyWtJBLIVg34vmDMHDrQ/?node-id=33-690) 若仍保留，可供比對。以最新確認需求為準；實作前重新讀取相關母元件與畫面，Figma 示意資料不等於正式詞庫。

- [Figma 最終複驗](verification/2026-12-31-final.md)與[完成頁修訂](verification/2026-12-31-finish.md)已獲使用者確認。網站在一般倒數及 Nicole 間奏、倒數暫停後仍須原拍續播，保留剩餘預備拍。
- 試玩 6D 先核對手機與桌面的教學切頁、作者和授權互連與逐層關閉、[曲目來源](DATA.md#曲目試聽連結盤點)與[圖示](ICON_MAPPING.md)。再確認[長詞小音波](verification/2026-12-31-prompt.md)、倒數配色、完成頁留白及全螢幕操作。真人手機測試另依 UI-001 記錄。

### 階段 7–8：清理與整合驗收

- 完全移除雙押抽詞機率、雙押鍵及索引、配對分支、模式回退、查詞選項、高亮、說明、校對工具、報表中的雙押邏輯及過時測試契約；不保留隱藏雙押。移除獨立校對頁及入口、專屬 sampler、舊主題標籤映射與硬編碼詞例外、舊執行期 TSV 資料來源及無用建置產物；不刪必要原始資料、授權與歷史證據，不削弱仍有效測試。共用驗證保留；不手改 dist。
- QA-001：依 [TESTING](TESTING.md) 完成各階段回歸及瀏覽器整合，涵蓋實際 API、RLS、網路失敗、資料完整性、固定／無限練習、Figma 比對、手機 Chrome／iOS Safari（320–430 px）、桌面、音訊接點與暫停。區分自動化、瀏覽器與真人實機驗證；必要項目未 PASS 不宣稱完成。授權未確認不公開部署；不包含玩家個人詞庫。

### 每階段交付與回退規則

- 任務開始先記錄 HEAD、status、預期行為、影響範圍；不得覆蓋已有未提交修改。依前置任務的驗證證據確認可開始。
- 一次只做一個 ID；先測試資料契約與邏輯再接 UI；不順便重構音訊、換框架、調整資料庫權限或部署。
- 每次功能／資料修改執行 npm.cmd run check，另按 TESTING 矩陣跑專項，保存獨立驗證報告、檢查 git diff --check、文件連結及差異。純文件不重建。
- 階段驗收通過後才進入下一階段，建議由使用者建立單一任務 Git 提交基準；未經授權不得 commit／push。若失敗先修復該階段或由使用者決定回退，不把下一階段當成修復手段。
- 完成項移至 CHANGELOG 並同步相關現行規格；舊執行路徑在切換驗收前保留，切換後不得作正式 fallback。全部驗收通過後移除 DATA-002 改版待辦。

## 其他未完成需求（不混入本次改版）

| ID | 優先級 | 狀態 | 需求與驗收 |
|---|---|---|---|
| AUDIO-001 | P1 | 待實機驗證 | Nicole Kidman 公開使用授權、原生 8 拍循環接點聽感及長時間實際播放；授權確認前不公開部署。 |
| UI-001 | P1 | 待實機驗證 | 依 SPEC 驗證手機捲動、工具列、安全區、全螢幕、控制列及節拍；優先 Chrome，另測 iOS Safari、320–430 px；可與 QA-001 共用同一輪證據但各自判定。 |
| DATA-001 | P1 | 待辦 | 擴充詞彙及主題多樣性；維持穩定 ID、讀音與來源、合法配對及驗證。 |
| TECH-002 | P2 | 待評估 | 簡化 UI 職責及硬編碼設定；本次只處理必要改版，不另外重構。 |
| TECH-005 | P1 | 待辦 | 建置後的音檔須與曲目 ID 清單一致。驗證移除曲目、變更 ID 及重複建置，補上缺檔與多餘檔案的自動檢查。已知殘留見 [驗證報告](verification/2026-12-28-doc-maintenance.md)。 |
| TECH-003 | P2 | 待評估 | 標準建置工具（如 Vite）、公開產物邊界；不為換框架而重寫。 |
| PERF-001 | P3 | 待評估 | 一萬詞 benchmark 後才決定索引、配對及記憶體優化。 |
