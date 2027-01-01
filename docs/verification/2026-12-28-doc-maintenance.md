# 驗證報告：練習操作與音檔維護文件

- 日期與環境：2026-12-28 17:37 起，Windows PowerShell 環境。
- 需求與基準：使用者要求維護現行文件。master，HEAD 3754ce1，開始時工作樹乾淨。
- 範圍：README、CHANGELOG 及 docs 內的規格、架構、資料、測試、部署、待辦與決策文件。保留 DATA-002 的原定順序。

## 驗收紀錄

| 項目 | 必驗？ | 通過標準 | 狀態 | 證據 |
|---|---|---|---|---|
| 文件一致性 | 是 | 快捷鍵與建置說明符合實作 | PASS | 對照 src/ui.js 的 keydown、toggle、bpm 及 tools/build.mjs 的複製迴圈，核對 test/practice.test.mjs 的曲目測試 |
| 差異與連結 | 是 | 僅文件異動，本地連結有效 | PASS | git diff --check、git status --short、逐一檢查本地連結目標 |
| 比對指令 | 是 | 能指出未登記的檔案 | PASS | 執行 [TESTING](../TESTING.md) 的 Compare-Object 指令，僅列出 carmen.wav，方向為 => |
| 現有產物 | 否，發布前必驗 | 檔名集合一致 | FAIL | 未重建，清單 8 個，輸出 9 個，無缺檔 |
| npm.cmd run check 與瀏覽器回歸 | 否 | 功能或資料異動時執行 | N/A | 本次僅修改文件 |

## 未通過／未驗證事項

既有輸出多出 Git 追蹤的 carmen.wav，待 [TECH-005](../ROADMAP.md) 處理後重驗。未查核外部連結或音檔授權。

## 交付結論

文件維護驗收完成。現有產物未通過發布檢查，仍受[部署手冊](../DEPLOYMENT.md)的授權限制。未修改程式、音檔或資料庫，未提交、推送或部署。
