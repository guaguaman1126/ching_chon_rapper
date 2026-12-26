# 中英文韻組分類 v3（歷史草案）

本頁保留先前以最後音節 ARPAbet 母音、重音及韻尾為基礎的分類研究，僅供歷史追溯與人工分類參考，不是目前網站或 Supabase 的正式執行規則。現行網站仍採本機規則與單雙押；待 DATA-002 串接後，以 Supabase 的 words.rhyme_group、rhyme_groups、rhyme_rules 為準，英文採人工分類，不實作 ARPAbet／IPA 自動分類。資料結構見 [DATA](DATA.md)，整合需求見 [ROADMAP](ROADMAP.md)。

| ID | 注音韻組 | ARPAbet 分類 | 英文舉例 | 中文舉例 |
| --- | --- | --- | --- | --- |
| 01 | ㄚ、ㄧㄚ、ㄨㄚ | AA（非鼻音韻尾）、AH0（無韻尾） | Bra、Drama、Diva | 廢話、浮誇 |
| 02 | ㄞ、ㄧㄞ、ㄨㄞ | AY | Vibe、Fly、Fine | 舞台、耍帥 |
| 03 | ㄧ、ㄧㄣ、ㄧㄥ | IY、IH | Queen、Bitch、Serving | 魅力、自信 |
| 04 | 舌尖前、舌尖後 | 無 | — | 放肆、幼稚 |
| 05 | ㄨ | UW（無 Y 介音、非 N 韻尾）、UH | Boo、Cool、Good、Look | 離譜、態度 |
| 06 | ㄩ、ㄩㄣ | Y UW | Cute、Mute、Accuse | 美女、情緒 |
| 07 | ㄝ、ㄟ、ㄧㄝ、ㄨㄟ、ㄩㄝ | EY、AE | Slay、Face、Man | 姐妹、卓越 |
| 08 | ㄠ、ㄧㄠ | AW | Wow、Out、Eyebrow | 高調、驕傲 |
| 09 | ㄤ、ㄧㄤ、ㄨㄤ | AH1 N、AH2 N、AA N、AO N | Fun、Run、John | 女王、囂張 |
| 10 | 非唇音ㄥ、ㄣ | AH0 N | Fashion、Action | 眼神、認真 |
| 11 | 唇音ㄥ、ㄨㄥ、ㄩㄥ | OW N、AO NG、AA NG | Tone、Long、Strong、Wrong | 爆紅、失控 |
| 12 | ㄢ、ㄨㄢ | 人工指定 | One、Someone、Taiwan | 好看、皇冠 |
| 13 | ㄜ、ㄦ | ER、AH1、AH2（非鼻音韻尾） | Her、Hater、Bruh、Fuck | 風格、角色 |
| 14 | ㄛ、ㄡ、ㄧㄛ、ㄧㄡ、ㄨㄛ | OW（非 N 韻尾） | No、Show、Solo | 拜託、走秀 |
| 15 | ㄧㄢ、ㄩㄢ | EH | Then、Friend、Weekend | 嘴賤、名媛 |
| 16 | ㄨㄣ | UW N（無 Y 介音） | Moon、Soon、Balloon | 靈魂、嘴唇 |
| — | 尚未分類 | OY | Boy、Toy、Joy | — |

## 分類原則

- 重音：0 為非重讀，1 為主要重音，2 為次要重音；AH2 暫與 AH1 同類處理。
- AH 依重音及韻尾細分；UW 依 Y 介音及 N 韻尾區分（無 Y 且 N 韻尾歸 16；有 Y 仍歸 06）；OW 依 N 韻尾區分；AA、AO 依鼻音韻尾細分。
- UH 歸 05；OY 暫不分類。15 種母音中 14 種已有對應規則，但不代表所有音素組合皆已涵蓋。
- 人工指定優先於一般規則。First one、Number one、The one、Someone、Taiwan 保留 12 組，依台式聽感，不以 W 介音解釋。
- 無法對應的音素組合留待人工分類；本表僅為歷史分類參考，不得據此自動重新分類既有詞條。
- Strong、Wrong 已由 09 移至 11。表內新增的示例（如 Good、Look）不代表已加入正式詞庫。
