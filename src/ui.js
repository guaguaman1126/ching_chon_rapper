const $=id=>document.getElementById(id)
const make=(tag,value,cls)=>{const n=document.createElement(tag);if(value!=null)n.textContent=value;if(cls)n.className=cls;return n}
function icon(n,name){n.querySelector('use').setAttribute('href','#i-'+name)}
const player=new LoopPlayer(tracks)
const session = createRemotePractice(lexicon, undefined, 16, tracks, blockedPairs)
const {s} = session
const search = createRemoteLookup(lexicon, readingKeys, blockedPairs)
const reduce = window.matchMedia('(prefers-reduced-motion: reduce)')
const now = () => player.ctx && !quiet ? player.time : performance.now() / 1000
let raf = 0, lastBeat = -1, starting = false, quiet = false, feedback = '', fullscreenFeedback = ''
const groupName = group => group % 2 === 0 ? 'A' : 'B'
const bars = []
const heights = [5, 5, 5, 9, 17, 14, 11, 26, 41, 28, 19, 39, 48, 26, 17, 29]
for (const side of ['waveLeft', 'waveRight']) {
  heights.forEach((height, i) => {
    const bar = make('b')
    bar.style.height = height / 66 * 100 + '%'
    bar.style.opacity = .26 + .035 * i
    $(side).append(bar)
    bars.push(bar)
  })
}

function pressed(root, attr, value) {
  for (const b of $(root).querySelectorAll('button')) {
    b.setAttribute('aria-pressed', String(b.dataset[attr] === String(value)))
  }
}
function message() {
  $('completion').textContent = s.status === 'finished' && !s.problem ? '已完成 ' + s.bars + ' 小節，共 ' + s.total + ' 拍。' : ''
  if (s.status === 'finished') {
    $('notice').textContent = [s.problem, fullscreenFeedback].filter(Boolean).join(' ')
    return
  }
  $('notice').textContent = [feedback, fullscreenFeedback].filter(Boolean).join(' ')
}

function setupFullscreen() {
  const button = $('fullscreen')
  if (!document.fullscreenEnabled || !document.documentElement.requestFullscreen || !document.exitFullscreen) return
  button.hidden = false
  const sync = () => {
    const active = Boolean(document.fullscreenElement)
    button.setAttribute('aria-pressed', String(active))
    button.title = active ? '退出全螢幕' : '進入全螢幕'
    icon(button, active ? 'minimize' : 'maximize')
    fullscreenFeedback = ''
    message()
  }
  document.addEventListener('fullscreenchange', sync)
  sync()
  button.onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch {
      fullscreenFeedback = '無法切換全螢幕，可繼續使用一般瀏覽模式。'
      message()
    }
  }
}
setupFullscreen()

const queue = make('div')
$('lines').append(queue)
function createRow() {
  const row = make('div', null, 'measure line')
  row.append(make('span'))
  for (let beat = 0; beat < 4; beat++) {
    row.append(make('span', null, beat === 3 ? 'target' : 'pulse'))
  }
  return row
}
let firstBar = 1
let rows = s.rows.map(createRow)
queue.append(...rows)
function rollRows() {
  const retired = rows.slice(0, 2)
  const incoming = s.rows.slice(2).map(createRow)
  retired.forEach(row => {
    row.setAttribute('aria-hidden', 'true')
    row.removeAttribute('aria-current')
    row.classList.remove('on')
    row.querySelector('.hit')?.classList.remove('hit')
  })
  rows = rows.slice(2).concat(incoming)
  queue.append(...incoming)
  const timing = {duration: 350, easing: 'ease-in-out'}
  // Match the prototype's six layers during the scroll. Only the middle pair stays opaque.
  for (const row of retired) row.animate({opacity: [1, 0]}, timing)
  for (const row of incoming) row.animate({opacity: [0, 1]}, timing)
  const animation = queue.animate([
    {transform: 'translateY(0)'}, {transform: 'translateY(calc(-1 * var(--roll)))'}
  ], {...timing, fill: 'forwards'})
  animation.onfinish = () => {
    retired.forEach(row => row.remove())
    animation.cancel()
  }
}

function fitPrompt(node) {
  const label = node.firstChild
  label.style.fontSize = ''
  node.classList.remove('compact')
  const available = node.getBoundingClientRect().width
  const width = label.getBoundingClientRect().width
  if (available > 0 && width > available) {
    const size = parseFloat(getComputedStyle(node).fontSize) * available / width
    label.style.fontSize = Math.floor(size * 64) / 64 + 'px'
  }
  const waveWidth = node.previousElementSibling.getBoundingClientRect().width
  node.parentElement.style.setProperty('--fitted-wave-height', 28 + (waveWidth - 30) * 38 / 31 + 'px')
}
function fitEnglish(node) {
  const label = node.firstChild
  label.classList.remove('wrap')
  label.style.fontSize = ''
  const available = node.clientWidth - 8
  const width = label.offsetWidth
  if (available <= 0 || width <= available) return
  const size = parseFloat(getComputedStyle(node).fontSize) * available / width
  if (size < 12) {
    label.classList.add('wrap')
    label.style.fontSize = Math.min(12, size * 1.85) + 'px'
  } else label.style.fontSize = size + 'px'
}
function fitVisibleWords() {
  if ($('word').dataset.key) fitPrompt($('word'))
  $('board').querySelectorAll('.english').forEach(fitEnglish)
}
new ResizeObserver(fitVisibleWords).observe($('board').querySelector('.stage'))
document.fonts.addEventListener('loadingdone', fitVisibleWords)

function showWord(node, word) {
  if (node.dataset.key === word.id) return false
  node.dataset.key = word.id
  if (node.id === 'word') {
    node.replaceChildren(make('span', word.text))
    fitPrompt(node)
    return true
  }
  node.classList.toggle('english', !word.is_chinese)
  if (word.is_chinese) node.textContent = word.text
  else {
    node.replaceChildren(make('span', word.text))
    fitEnglish(node)
  }
  return true
}

function drawGroupProgress() {
  const progress = $('groupProgress')
  progress.hidden = Boolean(s.countIn || s.problem)
  if (progress.hidden) return
  const {groupSize, groupPosition} = s
  if (progress.children.length !== groupSize) {
    progress.replaceChildren(...Array.from({length: groupSize}, () => make('i')))
  }
  for (let i = 0; i < groupSize; i++) {
    progress.children[i].classList.toggle('current', i + 1 === groupPosition)
  }
  progress.setAttribute('aria-label', '本組第 ' + groupPosition + ' 詞，共 ' + groupSize + ' 詞')
}

function drawBoard(idle, finished) {
  drawGroupProgress()
  if (s.problem || s.countIn) {
    $('word').classList.toggle('compact', Boolean(s.problem))
    $('word').dataset.key = ''
  }
  if (s.problem) {
    for (const animation of queue.getAnimations()) animation.cancel()
    queue.replaceChildren()
    rows = []
    firstBar = 1
    $('board').dataset.interlude = 'false'
    $('rhyme').textContent = ''
    $('word').textContent = '無法配對'
    return
  }
  const word = s.words[s.line]
  const rolled = s.startIndex + 1 > firstBar
  firstBar = s.startIndex + 1
  $('board').dataset.group = groupName(s.countIn ? s.countIn % 2 : s.colorSlot)
  $('board').dataset.interlude = String(s.countIn > 4)
  const digits = String(s.rows.at(-1).number).length
  $('board').style.setProperty('--bar-width', Math.max(28, digits * 9) + 'px')
  $('rhyme').textContent = s.countIn ? '預備拍' : ''
  if (s.countIn) {
    $('word').textContent = s.countIn > 4 ? '《間奏請稍候》' : s.countIn
  } else if (showWord($('word'), word)) {
    if (!idle && !finished && !reduce.matches) {
      $('word').animate([{opacity: .45}, {opacity: 1}], {duration: rolled ? 350 : 150, easing: 'ease-in-out'})
      if (rolled) rollRows()
    }
  }
  if (rows.length !== s.rows.length || (s.total === 0 && lastBeat > 0)) {
    for (const animation of queue.getAnimations()) animation.cancel()
    rows = s.rows.map(createRow)
    queue.replaceChildren(...rows)
  }
  rows.forEach((row, i) => {
    const entry = s.rows[i]
    const active = !idle && !finished && !s.countIn && entry.number === s.currentBar
    row.dataset.group = groupName(entry.colorSlot)
    row.firstChild.textContent = entry.number
    showWord(row.lastChild, entry.word)
    row.classList.toggle('on', active)
    row.setAttribute('aria-current', active ? 'step' : 'false')
    for (let beat = 0; beat < 4; beat++) {
      row.children[beat + 1].classList.toggle('hit', active && beat + 1 === s.currentBeat)
    }
  })
}
function drawControls() {
  const paused = s.status === 'paused'
  const locked = starting || !s.ready
  const fixed = Boolean(tracks[s.track].tempoLocked)
  const speedLocked = starting || s.tempoLocked
  pressed('tracks', 'track', s.target.track)
  $('trackTitle').textContent = tracks[s.track].name
  $('theme').disabled = $('choose').disabled = $('lengthSelect').disabled = locked
  $('themeTitle').textContent = locked ? '練習中鎖定' : s.themes.length === 1
    ? lexicon.categories.get(s.themes[0]).name
    : '已選 ' + s.themes.length + ' 個主題'
  $('bpm').textContent = s.target.bpm
  $('minus').hidden = $('plus').hidden = fixed
  $('minus').disabled = speedLocked || s.target.bpm <= 70
  $('plus').disabled = speedLocked || s.target.bpm >= 110
  $('bpm').closest('.speed').dataset.locked = String(speedLocked)
  const speedLabel = fixed ? '固定速度 ' : locked ? '練習中鎖定 ' : ''
  $('bpm').setAttribute('aria-label', speedLabel + s.target.bpm + ' BPM')
  $('lengthSelect').value = String(s.bars)
  $('practiceLength').hidden = paused
  $('endPractice').hidden = !paused
  $('endPractice').disabled = starting
  $('play').disabled = starting
  $('play').dataset.status = s.status
  $('play').textContent = starting ? '載入伴奏中…' : {idle: '開始即興', running: '暫停', paused: '繼續即興', finished: '重新開始'}[s.status]
}
function draw() {
  drawBoard(s.status === 'idle', s.status === 'finished')
  drawControls()
  lastBeat = s.total - s.countIn
  message()
}
function frame(){
  if(s.status!=='running')return
  const t=now()
  session.advance(t)
  if(s.status==='finished')return stopPlayback()
  if(!quiet)player.retire(t)
  if(s.total-s.countIn!==lastBeat)draw()
  if(!reduce.matches){
    const f=session.phase(t)
    const energy=Math.exp(-5*f)
    for(let i=0;i<bars.length;i++){
      const pos=i%16
      bars[i].style.transform='scaleY('+(.79+energy*.46+.22*Math.sin(.69*pos-(s.total+f)*Math.PI*2))+')'
    }
  }
  raf=requestAnimationFrame(frame)
}
function pause(){
  if(s.status!=='running')return
  session.pause(now())
  stopPlayback()
}
function stopPlayback(){
  if(!quiet && player.ctx)player.halt()
  cancelAnimationFrame(raf)
  for(const bar of bars)bar.style.transform=''
  draw()
}
async function toggle(){
  if(starting)return
  if(s.status==='running'){pause();return}
  if(s.problem){
    session.reset()
    if(s.problem)return draw()
  }
  feedback=''
  endHold()
  starting=true
  draw()
  try{
    try{
      await Promise.race([player.enable(),new Promise((_,reject)=>setTimeout(()=>reject(Error('音訊啟動逾時')),1800))])
      const required = [s.target.track]
      if (tracks[s.target.track].introBeats === undefined) required.push(tracks.findIndex(t=>t.id==='click'))
      await Promise.all([...new Set(required)].map(i=>player.prepare(i)))
      quiet=false
    }catch{
      quiet=true
      feedback='這次先用畫面跟拍。音效無法啟動，暫停再繼續可重試。'
    }
    if(document.hidden||document.querySelector('dialog[open]'))return
    const t=now()+.024
    session.play(t)
    if(s.problem)return
    if(!quiet){
      player.start({track:s.audioTrack,at:t,bpm:s.bpm,offset:s.trackBeat+s.frozen},s.frozen>.001)
      player.plan(session.transitions(),now(),session.endTime())
      player.ctx.onstatechange=()=>{if(!quiet&&player.ctx.state!=='running')pause()}
    }
    draw()
    frame()
  }catch(err){
    pause()
    feedback='無法開始練習，請重新載入。'
    message()
    console.error(err)
  }finally{starting=false;draw()}
}
function setOption(key,value){
  if(key==='track'&&(starting||!['idle','finished'].includes(s.status)))return
  if(!quiet)feedback=''
  const t=now()
  session.advance(t)
  session.set(key,value)
  if(s.status==='finished')return stopPlayback()
  if(!quiet&&s.status==='running')player.plan(session.transitions(),t,session.endTime())
  draw()
}
$('play').onclick=toggle
$('lengthSelect').onchange=()=>setOption('bars',Number($('lengthSelect').value))
$('endPractice').onclick=()=>{
  session.reset()
  feedback=''
  draw()
}

function bpm(value) {
  if (starting || s.tempoLocked) return
  const n = Math.max(70, Math.min(110, value))
  if (n !== s.target.bpm) setOption('bpm', n)
}

const themeInputs = availableCategories(lexicon).map(({id, name, count}) => {
  const label = make('label'), text = make('span'), input = make('input')
  input.type = 'checkbox'
  input.value = id
  input.checked = true
  text.append(make('b',name), make('small', count.toLocaleString('zh-TW') + ' 詞'))
  label.append(text, input)
  $('themeList').append(label)
  return input
})
function updateSelection() {
  $('confirmThemes').disabled = !themeInputs.some(input => input.checked)
}
$('theme').onclick = () => {
  for (const input of themeInputs) input.checked = s.themes.includes(Number(input.value))
  updateSelection()
  $('themes').showModal()
}
$('themeList').onchange = updateSelection
$('confirmThemes').onclick = () => {
  const selected = themeInputs.filter(input => input.checked)
  session.setThemes(selected.map(input => Number(input.value)))
  $('themes').close()
  draw()
}
let hold
function endHold(){clearTimeout(hold)}
for(const [id,step] of [['minus',-1],['plus',1]]){
  const btn=$(id)
  const up=()=>bpm(s.target.bpm+step)
  btn.onclick=e=>{if(e.detail===0)up()}
  btn.onpointerdown=e=>{
    if(e.button!==0)return
    endHold();btn.setPointerCapture(e.pointerId);up()
    const repeat=()=>{if(!btn.disabled){up();hold=setTimeout(repeat,95)}}
    hold=setTimeout(repeat,420)
  }
  btn.onlostpointercapture=btn.onpointerup=btn.onpointercancel=endHold
}
window.addEventListener('blur',endHold)
document.addEventListener('visibilitychange',()=>{if(document.hidden){endHold();pause()}})
window.addEventListener('pagehide',pause)
document.addEventListener('keydown',e=>{
  if(document.querySelector('dialog[open]')||e.target.matches('input,select,#endPractice,#fullscreen,#volumeButton,nav button')||e.ctrlKey||e.metaKey||e.altKey||e.isComposing)return
  if(e.code==='Space'){e.preventDefault();if(!e.repeat)toggle()}
  if(!starting&&!s.tempoLocked&&(e.code==='ArrowLeft'||e.code==='ArrowRight')){e.preventDefault();bpm(s.target.bpm+(e.code==='ArrowLeft'?-1:1))}
})
function volume(v){
  player.level(v,v===0)
  $('level').value=Math.round(v*100)
  $('levelOut').textContent=$('level').value+'%'
  $('level').style.setProperty('--volume',$('levelOut').textContent)
  $('volumeButton').dataset.muted=String(v===0)
}
function showVolume(open){
  $('volumePanel').hidden=!open
  $('volumeButton').setAttribute('aria-expanded',String(open))
}
$('level').oninput=e=>volume(+e.target.value/100)
$('volumeButton').onclick=()=>showVolume($('volumePanel').hidden)
document.addEventListener('click',e=>{
  if(!$('volumePanel').contains(e.target)&&!$('volumeButton').contains(e.target))showVolume(false)
})
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&!$('volumePanel').hidden){showVolume(false);$('volumeButton').focus()}
})
volume(.65)
const sheetHistory = []
for (const button of document.querySelectorAll('[data-sheet]')) {
  button.onclick = () => {
    const from = button.closest('dialog')
    sheetHistory.push({from, button, top:from.scrollTop})
    from.close()
    $(button.dataset.sheet).showModal()
  }
}
for(const d of document.querySelectorAll('dialog')){
  const close = () => {
    d.close()
    const previous = sheetHistory.pop()
    if (!previous) return
    previous.from.showModal()
    previous.button.focus({preventScroll:true})
    previous.from.scrollTop = previous.top
  }
  d.querySelectorAll('.close').forEach(b=>b.onclick=close)
  d.oncancel=e=>{e.preventDefault();close()}
  d.onclick=e=>{if(e.target===d){
    const rect=d.getBoundingClientRect()
    if(e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom)close()
  }}
}
$('choose').onclick=()=>{if(!$('choose').disabled)$('songs').showModal()}
$('info').onclick=()=>{pause();$('about').showModal()}
const guidePages = $('guidePages').querySelectorAll('button')
function showGuidePage(current) {
  for (const button of guidePages) {
    button.setAttribute('aria-pressed', String(button === current))
    $(button.getAttribute('aria-controls')).hidden = button !== current
  }
}
for (const button of guidePages) button.onclick = () => showGuidePage(button)
$('help').onclick=()=>{pause();showGuidePage(guidePages[0]);$('guide').showModal()}
for (const row of $('credits').querySelectorAll('[data-credit]')) {
  const track = tracks.find(tr => tr.id === row.dataset.credit)
  const audioLabel = track.id === 'lofi72' ? '素材包' : '試聽素材'
  for (const [url, label] of [[track.url, audioLabel], [track.videoUrl, '觀看影片']]) {
    if (!url) continue
    const link = $('sourceLink').content.firstElementChild.cloneNode(true)
    link.href = url
    link.querySelector('span').textContent = label
    link.setAttribute('aria-label', row.querySelector('b').textContent + ' ' + label)
    row.append(link)
  }
}
const genreIcons={'Hip-Hop':'mic-vocal','Old School Hip-Hop':'disc','Trap':'zap','Lo-fi Hip-Hop':'headphones','African Percussion':'barrel','四拍提示':'timer'}
const trackIcons={'nicole-kidman':'sparkles'}
tracks.forEach((tr,i)=>{
  const button=make('button',null,'song'),description=make('span'),art=make('span',null,'art')
  button.dataset.track=i
  description.append(make('strong',tr.name))
  if (tr.tempoLocked) description.append(make('small','固定速度'))
  const cover=$('volumeButton').querySelector('svg').cloneNode(true)
  icon(cover,trackIcons[tr.id] ?? genreIcons[tr.style])
  art.append(cover)
  const check=cover.cloneNode(true)
  icon(check,'check')
  check.classList.add('song-check')
  button.append(art,description,make('small',tr.bpm+' BPM','song-bpm'),check)
  button.onclick=()=>{setOption('track',i);$('songs').close()}
  $('tracks').append(button)
})

let query='',cursor=0,variant=0
function showResults(){
  const result=search(query,variant)
  $('found').textContent=result.error||result.message
  $('hits').replaceChildren()
  $('variants').replaceChildren()
  $('more').hidden=true
  if(result.error)return
  const {alternatives,partners}=result
  if (alternatives.length>1) alternatives.forEach((key,i)=>{
    const b=make('button',key)
    b.setAttribute('aria-pressed',String(variant===i))
    b.onclick=()=>{variant=i;cursor=0;showResults()}
    $('variants').append(b)
  })
  for(const v of partners.slice(cursor,cursor+12)){
    const button=make('button',v.text)
    if(v.zhuyin)button.title=v.zhuyin
    button.onclick=()=>lookupTerm(v.text)
    $('hits').append(button)
  }
  $('more').hidden=partners.length<=12
  $('more').onclick=()=>{cursor=cursor+12>=partners.length?0:cursor+12;showResults()}
}
function lookupTerm(text){
  $('phrase').value=query=text
  cursor=variant=0
  showResults()
}
$('queryForm').onsubmit=e=>{e.preventDefault();lookupTerm($('phrase').value.trim())}
$('lookup').onclick=()=>{
  pause()
  lookupTerm(s.words[s.line]?.text ?? '')
  $('find').showModal()
}
draw()
