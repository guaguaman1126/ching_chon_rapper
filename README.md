# 好韻旺旺來｜華語即興饒舌練習

繁體中文跟拍練習與押韻查詢網站。原生 HTML/CSS/JavaScript，Node.js 建置，目前使用本地詞庫，無須登入或麥克風。Supabase 詞庫已建立，網站尚未串接；整合待辦見 ROADMAP。

## 快速開始
- 即興練習（http://localhost:8000/）：選主題、長度與 BPM，按開始；每小節一詞，亮色字在第 4 拍收尾。
- 詞庫校對（http://localhost:8000/review.html）：查詢、篩選、試唸、匯出標記。
- 開發環境：Node.js 20+，目前無 npm 相依套件。

```sh
npm run build
python -m http.server 8000 --directory dist
```

在專案根目錄執行上述指令（需 Python 3），再開啟本機網址。Windows PowerShell 若阻擋 npm.ps1，使用 npm.cmd。音訊需 HTTP，不直接雙擊 HTML；修改程式後執行 npm run check。

## 文件
| 文件 | 內容 |
|---|---|
| [AGENTS](AGENTS.md) | AI 協作規範 |
| [SPEC](docs/SPEC.md) | 功能規格 |
| [ARCHITECTURE](docs/ARCHITECTURE.md) | 模組與資料流 |
| [DATA](docs/DATA.md) | 詞庫維護、授權 |
| [RHYME_MAPPING](docs/RHYME_MAPPING.md) | 歷史韻組分類草案（非正式規則） |
| [ROADMAP](docs/ROADMAP.md) | 待辦與技術債 |
| [TESTING](docs/TESTING.md) | 強制驗證 SOP 與測試 |
| [驗證報告模板](docs/verification/TEMPLATE.md) | 逐任務驗證證據格式 |
| [DEPLOYMENT](docs/DEPLOYMENT.md) | Vercel 部署 |
| [DECISIONS](docs/DECISIONS.md) | 技術決策 |
| [CHANGELOG](CHANGELOG.md) | 版本變更 |

原始文件歷史備份位於 docs/archive/；僅供追溯。詞庫與伴奏來源詳見 DATA。
