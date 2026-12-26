const $=id=>document.getElementById(id)
const make=(tag,value,cls)=>{const n=document.createElement(tag);if(value!=null)n.textContent=value;if(cls)n.className=cls;return n}
function icon(n,name){n.querySelector('use').setAttribute('href','#i-'+name)}
const cat=catalog(data)
const player=new LoopPlayer(tracks)
const session = createPractice(cat, undefined, undefined, tracks)
const {s} = session
const search = createLookup(cat, readingKeys, ruleTable)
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
  if (s.status === 'finished') {
    $('notice').textContent = ['已完成 ' + s.bars + ' 小節，共 ' + s.total + ' 拍。', fullscreenFeedback].filter(Boolean).join(' ')
    return
  }
  const pending = []
  if (s.target.bpm !== s.bpm && s.total + 1 < s.bars * 4) pending.push('下拍 ' + s.target.bpm + ' BPM')
  $('notice').textContent = [feedback || pending.join('，'), fullscreenFeedback].filter(Boolean).join(' ')
}

function setupFullscreen() {
  const button = $('fullscreen')
  if (!document.fullscreenEnabled || !document.documentElement.requestFullscreen || !document.exitFullscreen) return
  button.hidden = false
  const sync = () => {
    const active = Boolean(document.fullscreenElement)
    button.setAttribute('aria-pressed', String(active))
    button.title = active ? '退出全螢幕' : '進入全螢幕'
    icon(button, active ? 'exit-fullscreen' : 'fullscreen')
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
    row.lastChild.classList.remove('hit')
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

function highlight(node, word, mode) {
  const key = word.id + '/' + mode
  if (node.dataset.key === key) return false
  const chars = Array.from(word.text)
  const start = mode === 'double' ? -2 : -1
  node.dataset.key = key
  node.replaceChildren(chars.slice(0, start).join(''), make('em', chars.slice(start).join('')))
  return true
}

function draw() {
  const word = s.words[s.line]
  const idle = s.status === 'idle'
  const finished = s.status === 'finished'
  const paused = s.status === 'paused'
  const rolled = s.rows[0].number > firstBar
  firstBar = s.rows[0].number
  $('board').dataset.group = groupName(s.countIn > 4 ? s.group : s.countIn || s.group)
  $('board').dataset.interlude = String(s.countIn > 4)
  const digits = String(s.rows.at(-1).number).length
  $('board').style.setProperty('--bar-width', Math.max(28, digits * 9) + 'px')
  const label = s.mode === 'double' ? '雙押' : '單押'
  $('rhyme').textContent = s.countIn ? '預備拍' : label + ' · ' + s.rhymeKey.replace('+', ' ＋ ') + ' 韻'
  if (s.countIn) {
    $('word').dataset.key = ''
    $('word').dataset.count = 1
    $('word').textContent = s.countIn > 4 ? '《間奏請稍候》' : s.countIn
  } else if (highlight($('word'), word, s.mode)) {
    $('word').dataset.count = word.length
    if (!idle && !finished && !reduce.matches) {
      $('word').animate([{opacity: .45}, {opacity: 1}], {duration: rolled ? 350 : 150, easing: 'ease-in-out'})
      if (rolled) rollRows()
    }
  }
  if (s.total === 0 && lastBeat > 0) {
    for (const animation of queue.getAnimations()) animation.cancel()
    rows = s.rows.map(createRow)
    queue.replaceChildren(...rows)
  }
  rows.forEach((row, i) => {
    const entry = s.rows[i]
    const active = !finished && !s.countIn && entry.number === s.bar
    row.dataset.group = groupName(entry.group)
    row.firstChild.textContent = entry.number
    highlight(row.lastChild, entry.word, entry.mode)
    row.classList.toggle('on', active)
    row.setAttribute('aria-current', active ? 'step' : 'false')
    for (let beat = 0; beat < 4; beat++) {
      row.children[beat + 1].classList.toggle('hit', active && !idle && beat === s.beat)
    }
  })
  pressed('tracks', 'track', s.target.track)
  $('trackTitle').textContent = tracks[s.track].name
  $('bpm').textContent = s.target.bpm + ' BPM'
  $('choose').disabled = starting || (!idle && !finished)
  $('minus').hidden = $('plus').hidden = s.tempoLocked
  $('minus').disabled = s.tempoLocked || s.target.bpm <= 70
  $('plus').disabled = s.tempoLocked || s.target.bpm >= 110
  $('bpm').parentElement.dataset.locked = String(s.tempoLocked)
  $('bpm').setAttribute('aria-label', s.tempoLocked ? '固定速度 ' + s.target.bpm + ' BPM' : s.target.bpm + ' BPM')
  $('lengthSelect').value = String(s.bars)
  $('lengthSelect').disabled = !idle && !finished
  $('practiceLength').hidden = paused
  $('endPractice').hidden = !paused
  $('play').disabled = starting
  $('play').textContent = starting ? '載入伴奏中…' : {idle: '開始即興', running: '暫停', paused: '繼續即興', finished: '重新開始'}[s.status]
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
  if(!quiet)player.halt()
  cancelAnimationFrame(raf)
  for(const bar of bars)bar.style.transform=''
  draw()
}
async function toggle(){
  if(starting)return
  if(s.status==='running'){pause();return}
  feedback=''
  starting=true
  draw()
  try{
    try{
      await Promise.race([player.enable(),new Promise((_,reject)=>setTimeout(()=>reject(Error('音訊啟動逾時')),1800))])
      $('play').textContent='載入伴奏中…'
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
  if (s.tempoLocked) return
  const n = Math.max(70, Math.min(110, value))
  if (n !== s.target.bpm) setOption('bpm', n)
}

const themeInputs = [...$('themeList').querySelectorAll('input')]
function updateSelection() {
  $('confirmThemes').disabled = !themeInputs.some(input => input.checked)
}
$('theme').onclick = () => {
  pause()
  for (const input of themeInputs) input.checked = s.themes.includes(input.value)
  updateSelection()
  $('themes').showModal()
}
$('themeList').onchange = updateSelection
$('confirmThemes').onclick = () => {
  const selected = themeInputs.filter(input => input.checked)
  session.setThemes(selected.map(input => input.value))
  $('themeTitle').textContent = selected.length === 1
    ? selected[0].closest('label').querySelector('b').textContent
    : '已選 ' + selected.length + ' 個主題'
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
  if(document.querySelector('dialog[open]')||e.target.matches('input,select,#endPractice,#fullscreen,#volumeButton')||e.ctrlKey||e.metaKey||e.altKey||e.isComposing)return
  if(e.code==='Space'){e.preventDefault();if(!e.repeat)toggle()}
  if(!s.tempoLocked&&(e.code==='ArrowLeft'||e.code==='ArrowRight')){e.preventDefault();bpm(s.target.bpm+(e.code==='ArrowLeft'?-1:1))}
})
function volume(v){
  player.level(v,v===0)
  $('level').value=Math.round(v*100)
  $('levelOut').textContent=$('level').value+'%'
  $('level').style.setProperty('--volume',$('levelOut').textContent)
  icon($('volumeButton'),v===0?'off':'on')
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
for(const d of document.querySelectorAll('dialog')){
  d.querySelectorAll('.close').forEach(b=>b.onclick=()=>d.close())
  d.onclick=e=>{if(e.target===d){
    const rect=d.getBoundingClientRect()
    if(e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom)d.close()
  }}
}
$('choose').onclick=()=>{if(!$('choose').disabled)$('songs').showModal()}
$('source').textContent='試用詞庫收錄 '+data.words.length.toLocaleString('en-US')+' 個繁體中文詞條。'
$('help').onclick=()=>{pause();$('guide').showModal()}
const genreIcons={'Hip-Hop':'repeat','Old School Hip-Hop':'disc','Trap':'zap','Lo-fi Hip-Hop':'headphones','African Percussion':'drum','四拍提示':'metronome'}
tracks.forEach((tr,i)=>{
  const button=make('button',null,'song'),description=make('span'),art=make('span',null,'art')
  button.dataset.track=i
  description.append(make('strong',tr.name),make('small',tr.bpm+' BPM'+(tr.tempoLocked?' · 固定速度':'')))
  const cover=$('volumeButton').querySelector('svg').cloneNode(true)
  icon(cover,genreIcons[tr.style])
  art.append(cover)
  const check=cover.cloneNode(true)
  icon(check,'check')
  check.classList.add('song-check')
  button.append(art,description,check)
  button.onclick=()=>{setOption('track',i);$('songs').close()}
  $('tracks').append(button)
})

let searchMode='single',query='',cursor=0,variant=0
function showResults(){
  const result=search(query,searchMode,variant)
  $('found').textContent=result.error||result.message
  $('hits').replaceChildren()
  $('variants').replaceChildren()
  $('more').hidden=true
  pressed('searchModes','mode',result.mode||searchMode)
  if(result.error)return
  if(result.mode==='single')searchMode='single'
  const {w,alternatives,partners,mode}=result
  alternatives.forEach((key,i)=>{
    const b=make(alternatives.length>1?'button':'span',key.replace('+',' ＋ '))
    if(alternatives.length>1){
      b.setAttribute('aria-pressed',String(variant===i))
      b.onclick=()=>{variant=i;cursor=0;showResults()}
    }
    $('variants').append(b)
  })
  const n=mode==='single'?1:2,raw=x=>x.raw.slice(-n).join('+')
  partners.sort((a,b)=>Number(raw(b)===raw(w))-Number(raw(a)===raw(w)))
  for(const v of partners.slice(cursor,cursor+12)){
    const button=make('button',v.text)
    button.title=v.zhuyin.join(' ')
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
for(const b of $('searchModes').children)b.onclick=()=>{searchMode=b.dataset.mode;lookupTerm($('phrase').value.trim())}
$('lookup').onclick=()=>{
  pause()
  searchMode='single'
  lookupTerm(s.words[s.line].text)
  $('find').showModal()
}
draw()
