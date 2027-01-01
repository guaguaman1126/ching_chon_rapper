# 6D 主提示詞縮放補修

HEAD 3754ce1，保留既有工作樹。依 ROADMAP 修改 CSS、提示詞量寬與測試。Windows Chrome 159 實際載入本機站，以指定文字觸發字型量測流程。320、390、1366 px 各驗 6 詞，全數維持單行和兩側至少 8 px 間隔。

390 px 的夜唱與 Run 均為 82.5 px，音波 61 × 66。320 px 的 WiiW 與夜唱均為 63 px，但單側音波由 51.05 縮至 42.69 px。390 px 的即興饒舌練習與 Internationalization 音波均達 30 × 28，字級為 38 與 24.55 px。

npm.cmd run check 通過 85／85。使用者試玩待確認，未部署。
