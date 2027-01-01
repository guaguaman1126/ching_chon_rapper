# Lucide Icons 對照表

適用於 Figma 的 Screens、Components、Foundations，以及網站的練習頁。Figma 原稿 Archive 保留為歷史基準。Lucide 名稱採官方 kebab-case，由 [Lucide Icons 官方原始檔](https://github.com/lucide-icons/lucide/tree/main/icons) 取得。

| 用途與狀態 | Lucide 名稱 | Figma 使用位置 | 網站引用位置 |
|---|---|---|---|
| 查押韻 | `book-open` | Header、HeaderFullscreen | `#lookup`、`i-book-open` |
| 關於本站 | `info` | Header、HeaderFullscreen 作者入口 | `#info`、`i-info` |
| 聯絡信箱、個人網站 | `mail`、`globe`、`external-link` | About 的信箱、網站與外連 | `#about` 的信箱與個人網站 |
| 音樂授權與來源、聯絡開發者 | `music`、`chevron-right` | Beat、About、MusicLicense | `.music-link`、`.author-links`、`.contact-link` |
| 曲目試聽、素材包、影片 | `arrow-up-right` | 授權畫面 6 個來源按鈕 | `#credits`、`#sourceLink` |
| 玩法說明 | `circle-question-mark` | Header、HeaderFullscreen | `#help`、`i-circle-question-mark` |
| 進入／退出全螢幕 | `maximize`／`minimize` | Header、HeaderFullscreen | `#fullscreen`、`i-maximize`、`i-minimize` |
| 關閉面板 | `x` | Beat、Themes、Help、Help 02、RhymeLookup、About、MusicLicense | 六個 dialog 的 `.close`、`i-x` |
| 主題、長度、Beat 展開 | `chevron-down` | Settings、Track、EndSession 的長度控制 | `down.svg`、`down-locked.svg`、`length.svg` |
| Beat 入口的唱片 | `disc` | Track 的 Editable、Readonly | `record.svg`、`record-locked.svg` |
| 音量／靜音 | `volume-2`／`volume-x` | Volume 已更新一般狀態。靜音是網站現有狀態，Figma 目前無專用稿 | `volume.svg`、`i-volume-x`、`data-muted` |
| 開始、續播、重新開始／暫停 | `play`／`pause` | Transport 四種狀態，以 TransportRow 共用 | `play.svg`、`pause.svg`、`#play[data-status]` |
| BPM 減少／增加 | `minus`／`plus` | BPM 的 Editable、Readonly、Fixed。保留各狀態原有顯示規則 | `#minus`、`#plus` 的 SVG |
| 主題選取、Beat 選取 | `check` | 主題多選列、Beat TrackOption，保留原本勾選底色 | `#themeList` 的 `check.svg`、`i-check` 與 `.song-check` |
| Hip-Hop | `mic-vocal` | Beat TrackOption，已用 Lucide 元件 | `i-mic-vocal`、`genreIcons` |
| Old School | `disc` | Beat TrackOption，已用 Lucide 元件 | `i-disc`、`genreIcons` |
| Trap | `zap` | Beat TrackOption，已用 Lucide 元件 | `i-zap`、`genreIcons` |
| Lo-fi 1、Lo-fi 2 | `headphones` | Beat TrackOption，已用 Lucide 元件 | `i-headphones`、`genreIcons` |
| African Percussion | `barrel` | Beat 圖示元件，保留元件 ID 與引用 | `i-barrel`、`genreIcons` |
| Nicole Kidman | `sparkles` | Beat TrackOption，已用 Lucide 元件 | `i-sparkles`、`trackIcons` |
| 節拍器曲目 | `timer` | Beat 圖示元件，保留元件 ID 與引用 | `i-timer`、`genreIcons` |

## 盤點範圍與後續驗證

- 品牌標誌、提示詞兩側波形、韻組短線及節奏拍點分別屬於品牌、裝飾或遊戲狀態。已盤點並保留原樣。若要把這些也改為 Lucide，需要另定形狀與狀態的對應。
- Foundations 的「＋」是字型樣本，原樣保留。開發用音訊測試頁未找到自繪的操作圖示。
- [Components 圖示庫](https://www.figma.com/design/hpWyWtJBLIVg34vmDMHDrQ/Game?node-id=234-1322) 有 26 個 Lucide 主元件。介面使用實例，曲目列由 RhythmIcon 切換。音樂符號沿用 [Lucide 0.468.0 的 music](https://github.com/lucide-icons/lucide/blob/0.468.0/icons/music.svg)。新增圖示須同步此表。
- `test/practice.test.mjs` 讀取本表名稱，比對練習頁 SVG symbol 與 CSS 圖示。27 種名稱含網站專用的靜音。可見性與尺寸另以瀏覽器核對。
