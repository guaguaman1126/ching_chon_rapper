# 好韻旺旺來｜華語即興饒舌練習

繁體中文跟拍練習與押韻查詢網站。原生 HTML/CSS/JavaScript，Node.js 建置，無須登入或麥克風。練習頁須連網載入 Supabase 詞庫，支援中英文單押。載入失敗可重試，重整頁面可取得新詞庫。見[整合驗證](docs/verification/2026-12-28-tech-001.md)與[改版進度](docs/ROADMAP.md)。

## 快速開始
- 即興練習（http://localhost:8000/）：選主題、長度與 BPM，按開始；每小節一詞，跟著前三個拍點，在第 4 拍亮起的詞卡收尾。
- 查押韻：點頁首書本圖示，輸入中文或詞庫中的英文，即可查同韻搭檔。
- 練習快捷鍵：空白鍵開始、暫停或繼續，開場前或本場結束後用方向鍵 ←／→ 調整可變速曲目的 BPM。詳見 [操作規格](docs/SPEC.md)。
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
