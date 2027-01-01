# 詞庫與來源

正式練習及查詞使用下方的 [Supabase 詞庫](#supabase-詞庫)。本機 TSV 保存歷史詞條、讀音與出處。

## 本機資料與舊版詞庫
- data/words.tsv：UTF-8 TSV，六欄順序固定：id、詞條、注音、標籤、來源、狀態。
- id 用未使用的 wNNNN，既有 ID 不變；詞條 2–4 個繁體漢字，不重複，台／臺視為相同。
- 注音每字一音節、半形空格分隔；依語境校對多音字，輕聲放音節前。標籤以頓號分隔。
- 來源為自選或 TBCL-編號（詞形及整詞讀音相符才可標記）。
- 狀態：試用、通過、待校、退回；這是歷史詞表的審查狀態。
- data/rules.json：現行 tw-strict-2；rules-v1.json 為舊版比較；blockedPairs 供練習與查詞雙向排除指定詞對。
- data/reading-keys.json 僅供查詞，data/trials.tsv 為固定試唸範例。
- data/tracks.json 管理伴奏來源、原始 BPM、小節數及授權；檔名採曲風加序號、底線加原始 BPM（如 lofi1_72.wav）；已啟用曲目以 file 指向 data/audio/ 的單聲道 48 kHz、16-bit PCM WAV，bars 描述儲存 WAV 的完整 4/4 小節長度，不一定等於循環長度。可選 firstBeatOffsetSec、introBeats、loopBeats、tempoLocked；未指定時沿用從零開始的整段循環及節拍器預備。

## 曲目維護

- 新增曲目時，在 [tracks.json](../data/tracks.json) 登記唯一的 `id`、相對於 `data/` 的 `file`、曲目參數、來源及授權。輸出檔名取自 `id`，與來源檔名可不同。
- 移除曲目或更換 ID 時，記下舊 ID，檢查程式及測試是否仍引用。執行 `npm.cmd run check` 後，依 [測試手冊](TESTING.md) 比對輸出，確認舊檔未留在發布範圍。若有差異，從建置流程處理，不手改 `dist`。

## 素材來源

- 原始素材若保留，放 data/audio/originals/；建置只複製 tracks.json 登記的音檔。裁切依 BPM 與小節數，第一拍及循環聽感仍須實測。Nicole Kidman 使用 data/audio/nicole-kidman_70.5.wav（32 小節轉換後 PCM），建置複製至 dist/audio/nicole-kidman.wav；185 ms 起拍、16 拍預備、8 拍循環、固定 70.5 BPM。校正參數見 tracks.json，正式循環不是整個 WAV。

## Supabase 詞庫

專案 rhyme-game，Project ID：trjymcdqfxqizaleqmje；API：https://trjymcdqfxqizaleqmje.supabase.co 。以下為 2026-12-28 MCP 核對的 public schema。

| 資料表 | 主要欄位與關聯 |
|---|---|
| words | id (text PK)、text (unique)、zhuyin (中文必填，英文為 NULL)、rhyme_group (FK)、is_chinese (boolean) |
| categories | id (bigint PK)、name (unique) |
| word_categories | word_id、category_id；複合主鍵，分別指向 words、categories |
| rhyme_groups | id (smallint PK，1–16)、name (unique) |
| rhyme_rules | rhyme_key (text PK)、group_id (FK 至 rhyme_groups) |

- 中文韻組依注音規則與完整音節例外；英文採人工指定的 rhyme_group。歷史分類研究見 [RHYME_MAPPING](RHYME_MAPPING.md)。
- 五張表均啟用 RLS，`anon` 和 `authenticated` 只有 SELECT，`read_lexicon` 允許讀取全部列。持專案公開金鑰即可讀取完整詞庫。分頁順序與資料完整性見 [DATA-002A 報告](verification/2026-12-28-data-002a.md)。載入失敗與重試見 [DATA-002B 報告](verification/2026-12-28-data-002b.md)。只使用公開金鑰，不在前端放置 secret 或 service_role 金鑰。
- 練習頁從 data/supabase.json 取得專案網址及公開金鑰。開頁讀取完整資料，空主題自動隱藏，複選不重複計入同一詞。更新詞庫後重整頁面驗證，無須重新建置。
- 2026-12-28 [TECH-001 快照](verification/2026-12-28-tech-001.md) 共 1,872 詞、4 主題、1,948 筆關聯、16 韻組及 44 條規則。即時數量以資料庫為準。

## 授權與可追溯性

### 曲目試聽連結盤點

2026-12-31 核對來源頁的 HTTP 狀態與曲目資訊，以及 YouTube 影片的 oEmbed 資料。未播放或下載音訊與影片。網站的「音樂授權與來源」讀取 tracks.json 的 `url` 與 `videoUrl`，依類型顯示「試聽素材」、「素材包」或「觀看影片」。兩種網址均有時分別顯示。只有本機檔名或素材識別碼時，須核對曲名和版本再顯示連結。

| 曲目 | 來源連結 | 核對結果 |
|---|---|---|
| Hip-Hop | [Freesound 音訊頁](https://freesound.org/people/Zajo/sounds/104299/) | HTTP 200。Zajo 的 Loop37-01.wav，90 BPM。 |
| Old School | [Freesound 音訊頁](https://freesound.org/people/SouljaUnit/sounds/870254/) | HTTP 200。Makshahn - Oldskool Loop（Soulja Unit Edit），95 BPM。電影取樣授權待查。 |
| Trap | [Freesound 音訊頁](https://freesound.org/people/Seth_Makes_Sounds/sounds/700290/) | HTTP 200。Seth_Makes_Sounds 的 72bpm trapBeat.wav（preview）。 |
| Lo-fi 1 | [共用素材包頁](https://sample.cloud/packs/lo-fi-hip-hop-full-loops) | HTTP 200。頁面有多個 72 BPM 候選，尚無法對應專案內的單曲。 |
| Lo-fi 2 | [共用素材包頁](https://sample.cloud/packs/lo-fi-hip-hop-full-loops) | HTTP 200。頁面有多個 75 BPM 候選，尚無法對應專案內的單曲。 |
| African Percussion | [Freesound 音訊頁](https://freesound.org/people/Ancient.Sounds/sounds/485395/) | HTTP 200。Ancient.Sounds 的 Djembe Loop 07，98 BPM。 |
| Nicole Kidman | [YouTube 影片](https://www.youtube.com/watch?v=JXCTl_GSGsw) | 使用者提供。移除自動播放清單參數，保留單支影片。oEmbed 回傳 HTTP 200，標題為 ADÉLA - NICOLE KIDMAN (HQ INSTRUMENTAL)，上傳者 POPBeatz，影片 ID 與本機檔名一致。公開使用授權尚未確認。 |
| 節拍器 | 專案本機合成 | 分開標示本機節拍器，現無外部素材頁 |
- 國家教育研究院 [TBCL 華語文詞表 2026 修訂版](https://coct.naer.edu.tw/page.jsp?ID=41)，CC BY。本機 TSV 中 707 詞取自詞表，693 詞自選；已做篩選、拆分、補音、標籤及分韻。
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
