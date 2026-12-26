# 詞庫與來源

## 現行網站原始資料（本機）
- data/words.tsv：UTF-8 TSV，六欄順序固定：id、詞條、注音、標籤、來源、狀態。
- id 用未使用的 wNNNN，既有 ID 不變；詞條 2–4 個繁體漢字，不重複，台／臺視為相同。
- 注音每字一音節、半形空格分隔；依語境校對多音字，輕聲放音節前。標籤以頓號分隔。
- 來源為自選或 TBCL-編號（詞形及整詞讀音相符才可標記）。
- 狀態：試用、通過、待校、退回；後兩者不進試讀，正式匯出僅取通過。
- data/rules.json：現行 tw-strict-2；rules-v1.json 為舊版比較；blockedPairs 雙向排除兩模式。
- data/reading-keys.json 僅供查詞，data/trials.tsv 為固定試唸範例。
- data/tracks.json 管理伴奏來源、原始 BPM、小節數及授權；檔名採曲風加序號、底線加原始 BPM（如 lofi1_72.wav）；已啟用曲目以 file 指向 data/audio/ 的單聲道 48 kHz、16-bit PCM WAV，bars 描述儲存 WAV 的完整 4/4 小節長度，不一定等於循環長度。可選 firstBeatOffsetSec、introBeats、loopBeats、tempoLocked；未指定時沿用從零開始的整段循環及節拍器預備。

## 維護
編輯原表或規則後執行 npm run check；最新數量與配對統計以 [summary.json](../dist/summary.json) 為準，勿手寫重複統計。
校對優先表、完整拆音、規則差異與抽詞範例皆由 dist 生成，意見須另存。
npm run release 只匯出通過詞；目前 1,400 詞均試用，通過為零，正式匯出會停止。現行正式匯出有 1,000–2,000 詞檢查，擴庫時須另評估。

- 原始素材若保留，放 data/audio/originals/；建置只複製 tracks.json 登記的音檔。裁切依 BPM 與小節數，第一拍及循環聽感仍須實測。Nicole Kidman 使用 data/audio/nicole-kidman_70.5.wav（32 小節轉換後 PCM），建置複製至 dist/audio/nicole-kidman.wav；185 ms 起拍、16 拍預備、8 拍循環、固定 70.5 BPM。校正參數見 tracks.json，正式循環不是整個 WAV。

## Supabase 詞庫（已建置，網站尚未串接）

專案 rhyme-game，Project ID：trjymcdqfxqizaleqmje；API：https://trjymcdqfxqizaleqmje.supabase.co 。以下為 2026-12-26 MCP 查得的 public schema；不代表已完成前端整合。

| 資料表 | 主要欄位與關聯 |
|---|---|
| words | id (text PK)、text (unique)、zhuyin (可空)、rhyme_group (FK)、is_chinese (boolean) |
| categories | id (bigint PK)、name (unique) |
| word_categories | word_id、category_id；複合主鍵，分別指向 words、categories |
| rhyme_groups | id (smallint PK，1–16)、name (unique) |
| rhyme_rules | rhyme_key (text PK)、group_id (FK 至 rhyme_groups) |

- 中文韻組依注音規則與完整音節例外；英文採人工指定的 rhyme_group。歷史分類研究見 [RHYME_MAPPING](RHYME_MAPPING.md)。
- 五張表已啟用 RLS；前端公開唯讀權限、API 分頁、載入失敗與資料一致性仍須於 DATA-002 驗收，未在本次修改權限。
- 本機 TSV 與舊規則仍是現行遊戲的出題依據。串接完成前不移除舊資料；整合要求見 [ROADMAP](ROADMAP.md)。
- 2026-12-26 SQL COUNT 核對：words 1,871、categories 4、word_categories 1,945、rhyme_groups 16、rhyme_rules 44；僅為查詢當時快照。

## 授權與可追溯性
- 國家教育研究院 [TBCL 華語文詞表 2026 修訂版](https://coct.naer.edu.tw/page.jsp?ID=41)，CC BY：707 詞取自詞表，693 詞自選；已做篩選、拆分、補音、標籤及分韻。
- 原始工作簿不附於專案；SHA-256：9FE857FB31B0DC4599EC1D422880240E82F6953BCF19BD35AF169F8585395911。原驗證 707 筆相符，非新執行結果。
- 現行節拍器由本地合成；一般建置不再合成。外部伴奏作者、來源及授權標示以 [tracks.json](../data/tracks.json) 為準（舊曲標示 CC0，非本次獨立查證；Nicole Kidman 授權未確認，僅供本機驗證，不得公開部署）；Old School 的電影取樣權利仍待確認。
- 昭源環方由 Google Fonts 提供；保留授權及來源資訊。

## 重建查詢讀音（有原工作簿才需要）
```powershell
python -B -X utf8 tools/verify-tbcl.py "工作簿.xlsx"
python -B -X utf8 tools/tbcl.py "工作簿.xlsx" "$env:TEMP\ya-pai-reference.json"
node tools/readings.mjs "$env:TEMP\ya-pai-reference.json"
npm.cmd run check
```
詳細版本來源及原驗證報告見 [歷史 README](archive/2026-12-15/README.md)。
