# Agent instructions

## 工作方式
- 使用繁體中文溝通。先看 git status、相關規格、原始碼及測試；只讀任務所需檔案。
- 所有程式修改採用 `ponytail` skill（預設 full）；可用時明確呼叫並遵循 SKILL.md。若不可用，遵循 YAGNI、重用現有實作、原生功能／標準函式庫優先、最小可行 diff、修根因而非症狀。
- 簡化不等於省略驗證、錯誤處理、安全性、無障礙或使用者明確要求；既有測試不得任意刪除。
- 不擅自加功能、抽象層、套件、框架或資料庫；不做無關重構。
- 保留其他人的未提交修改；不得自行 push、正式部署或執行破壞性 Git 操作。

## 文件路由（按需閱讀）
| 文件 | 唯一職責 |
|---|---|
| README.md | 專案入口、啟動指令 |
| docs/SPEC.md | 現行功能契約、已知差異 |
| docs/ARCHITECTURE.md | 模組邊界、資料流 |
| docs/ROADMAP.md | 未完成需求、驗收條件 |
| docs/DATA.md | 詞庫格式、維護、授權 |
| docs/RHYME_MAPPING.md | 歷史韻組分類草案，非正式執行規則 |
| docs/TESTING.md | 強制驗證 SOP、必驗矩陣與回歸規格 |
| docs/verification/ | 驗證報告模板與逐任務證據 |
| docs/DEPLOYMENT.md | 部署設定、回滾 |
| docs/DECISIONS.md | 重大技術決策 |
| CHANGELOG.md | 已實作的變更 |

`docs/archive/` 僅為歷史備份，不作為現行規格，預設不讀。
最新明確使用者指令優先；規格描述預期行為，程式碼與測試用於確認實際行為。若不一致，指出差異，不自行擴大範圍。

## 修改與驗收
- 每次修改任務必須依 [TESTING SOP](docs/TESTING.md) 執行，按影響範圍選擇必驗項目，使用 [模板](docs/verification/TEMPLATE.md) 保存獨立報告；必要驗收未通過不得宣稱完整驗收。
- 維持 UI、session、抽詞、音訊、詞庫規則的職責分離。修改前追蹤呼叫端。
- 只修改 src、data、tools 等原始檔；dist 為生成產物，不手改。
- 功能變更須同步相關測試；完成後執行 `npm run check`（PowerShell 可用 `npm.cmd run check`）。
- 純文件修改不必重建；檢查連結、事實及 git diff 即可。
- 規格改動更新 SPEC；待辦完成後更新 ROADMAP；實際完成的變更在 CHANGELOG 的 Unreleased 加簡短一筆。重大決策才更新 DECISIONS。
- 不重複整段規格，不把測試逐筆輸出或對話貼入 CHANGELOG。
- 回報修改、測試結果、未驗證事項；不聲稱做過未執行的測試。
