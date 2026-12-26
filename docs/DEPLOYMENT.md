# 部署手冊

目標：Vercel 靜態網站。實際正式網址及部署狀態須在 Vercel 核對，不在此假設已驗證。

| 設定 | 值 |
|---|---|
| Git repository | guaguaman1126/ching_chon_rapper |
| Production branch | master（建議；以 Vercel 實際設定為準） |
| Framework | Other |
| Root directory | ./ |
| Build command | npm run build |
| Output directory | dist |
| Install command | npm install 或平台預設 |
| Node | >=20 |
| Environment variables | 現階段無 |

## 發布阻擋條件
- Nicole Kidman 目前僅供本機測試，公開使用授權尚未確認。現行 build 會將該 WAV 複製至 dist；不得直接公開部署包含該音檔的 dist。授權確認前若需發布，必須先經使用者同意排除該曲目及其公開產物，再重新建置、驗證。
- Old School 的電影取樣授權仍待獨立確認；伴奏來源見 [DATA](DATA.md)。

## 發布與回滾
1. npm run check；審核 git diff，確認 dist 由建置產生。
2. commit，經使用者同意 push 至正式分支，由 Git 整合觸發部署。
3. 確認 Vercel build log、正式網址、手機字型與音訊、開始／暫停及查詞。
4. 失敗時查看建置紀錄；需回滾可在 Vercel 選擇上一個正常部署，或以 Git revert 後重新建置（正式操作須授權）。

目前 dist 含校對頁、詞庫與報表，部署整個 dist 即公開這些內容。公開範圍調整見 ROADMAP。
