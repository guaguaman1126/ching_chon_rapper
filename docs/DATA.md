# 詞庫與來源

## 原始資料
- data/words.tsv：UTF-8 TSV，六欄順序固定：id、詞條、注音、標籤、來源、狀態。
- id 用未使用的 wNNNN，既有 ID 不變；詞條 2–4 個繁體漢字，不重複，台／臺視為相同。
- 注音每字一音節、半形空格分隔；依語境校對多音字，輕聲放音節前。標籤以頓號分隔。
- 來源為自選或 TBCL-編號（詞形及整詞讀音相符才可標記）。
- 狀態：試用、通過、待校、退回；後兩者不進試讀，正式匯出僅取通過。
- data/rules.json：現行 tw-strict-2；rules-v1.json 為舊版比較；blockedPairs 雙向排除兩模式。
- data/reading-keys.json 僅供查詞，data/trials.tsv 為固定試唸範例。
- data/tracks.json 管理伴奏來源、原始 BPM、小節數及授權；檔名採曲風加序號、底線加原始 BPM（如 lofi1_72.wav）；已啟用曲目以 file 指向 data/audio/ 的單聲道 48 kHz、16-bit PCM WAV，長度須符合完整 4/4 小節。

## 維護
編輯原表或規則後執行 npm run check；最新數量與配對統計以 [summary.json](../dist/summary.json) 為準，勿手寫重複統計。
校對優先表、完整拆音、規則差異與抽詞範例皆由 dist 生成，意見須另存。
npm run release 只匯出通過詞；目前 1,400 詞均試用，通過為零，正式匯出會停止。現行正式匯出有 1,000–2,000 詞檢查，擴庫時須另評估。

- 新增 Africa 98、Lo-fi 75、Old School 95、Trap 72；原始素材保留於 data/audio/originals/，不嵌入遊戲。長音檔暫取前 8 小節，循環聽感與授權待確認。

## 授權與可追溯性
- 國家教育研究院 [TBCL 華語文詞表 2026 修訂版](https://coct.naer.edu.tw/page.jsp?ID=41)，CC BY：707 詞取自詞表，693 詞自選；已做篩選、拆分、補音、標籤及分韻。
- 原始工作簿不附於專案；SHA-256：9FE857FB31B0DC4599EC1D422880240E82F6953BCF19BD35AF169F8585395911。原驗證 707 筆相符，非新執行結果。
- 已退出曲目清單的公版比才《卡門》哈巴奈拉與現行節拍器原由 tools/render.mjs 本地合成，現統一存於 data/audio/；一般建置不再合成；來源及改編見 [tracks.json](../data/tracks.json)。
- 外部伴奏 Loop37（Zajo）及 Lo-fi Hip Hop（sample.cloud 素材包）標示 CC0；來源見 tracks.json。
- 昭源環方由 Google Fonts 提供；保留授權及來源資訊。

## 重建查詢讀音（有原工作簿才需要）
```powershell
python -B -X utf8 tools/verify-tbcl.py "工作簿.xlsx"
python -B -X utf8 tools/tbcl.py "工作簿.xlsx" "$env:TEMP\ya-pai-reference.json"
node tools/readings.mjs "$env:TEMP\ya-pai-reference.json"
npm.cmd run check
```
詳細版本來源及原驗證報告見 [歷史 README](archive/2026-12-15/README.md)。
