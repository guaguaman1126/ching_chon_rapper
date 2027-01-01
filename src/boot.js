const playButton = document.getElementById('play')
const controls = document.querySelectorAll('.app button:not(#play), .app select')
const notice = document.getElementById('notice')

async function loadPractice() {
  playButton.disabled = true
  playButton.textContent = '載入詞庫中…'
  notice.textContent = '正在載入詞庫…'
  document.getElementById('themeTitle').textContent = '載入中'
  let lexicon
  try {
    lexicon = await loadLexicon(supabaseConfig)
  } catch {
    notice.textContent = '無法載入完整詞庫，請檢查網路後重試。'
    document.getElementById('themeTitle').textContent = '載入失敗'
    playButton.textContent = '重試載入'
    playButton.disabled = false
    return
  }
  for (const control of controls) control.disabled = false
  mountPractice(lexicon)
}

for (const control of controls) control.disabled = true
playButton.onclick = loadPractice
loadPractice()
