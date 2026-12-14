const $=id=>document.getElementById(id)
const make=(tag,value,cls)=>{const n=document.createElement(tag);if(value!=null)n.textContent=value;if(cls)n.className=cls;return n}
function icon(n,name){n.querySelector('use').setAttribute('href','#i-'+name)}
const cat=catalog(data)
const player=new LoopPlayer(tracks,clips)
const deck=createSampler(cat,Math.random,firstRound)
const session=createPractice(deck)
const {s}=session
const search=createLookup(cat,readingKeys,ruleTable)
const reduce=window.matchMedia('(prefers-reduced-motion: reduce)')
const now=()=>player.ctx&&!quiet?player.time:performance.now()/1000
let raf=0,lastBeat=-1,starting=false,quiet=false,feedback=''
const head=[...document.querySelectorAll('.head span')].slice(1)
const rows=['A1','A2','B1','B2'].map(name=>{
  const row=make('div',null,'measure line')
  row.dataset.pair=name[0]
  row.append(make('span',name))
  for(let i=0;i<4;i++)row.append(make('span',null,i===3?'target':'pulse'))
  $('lines').append(row)
  return row
})
const bars=[]
for(const side of ['waveLeft','waveRight']){
  for(let i=0;i<44;i++){
    const x=i/43
    const n=make('b')
    const h=.14+.86*Math.exp(-((x-.61)**2)/.051)
    n.style.height=(5+88*h*(.35+.65*Math.cos(i*.81)**2)*(.71+.29*Math.cos(i*.37)))+'%'
    n.style.opacity=(.25+.47*x).toFixed(2)
    $(side).append(n)
    bars.push(n)
  }
}
const modeName=m=>m==='single'?'單押':'雙押'
const names=['A1','A2','B1','B2']
function pressed(root,attr,value){
  for(const b of $(root).querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset[attr]===String(value)))
}
function message(){
  const p=[]
  if(s.target.bpm!==s.bpm)p.push('下拍 '+s.target.bpm+' BPM')
  if(s.target.bars!==s.bars)p.push('下句每 '+s.target.bars+' 小節換詞')
  if(s.target.mode!==s.mode)p.push('下輪改為'+modeName(s.target.mode))
  if(s.target.track!==s.track)p.push('下小節切換〈'+tracks[s.target.track].name+'〉')
  $('notice').classList.toggle('pending',!!p.length||!!feedback)
  $('notice').textContent=feedback||p.join('，')||(s.status==='idle'?'跟著拍點接詞，把亮色的字放在第 4 拍。':
    s.status==='paused'?'已暫停，按「繼續」接回原本的拍點。':
    s.bar<s.bars-1?'還有 '+(s.bars-1-s.bar)+' 小節，先想好下一句。':
    s.beat===3?'第 4 拍，收尾！':'第 4 拍收尾')
}
function draw(){
  const playing=s.status==='running',idle=s.status==='idle',w=s.words[s.line]
  const group=names[s.line][0],ending=s.mode==='single'?1:2,chars=Array.from(w.text)
  $('app').dataset.group=group
  $('app').classList.toggle('landing',playing&&s.beat===3&&s.bar===s.bars-1)
  $('round').textContent='第 '+s.round+' 輪'
  $('bar').textContent=s.bars>1?'第 '+(s.bar+1)+' / '+s.bars+' 小節':'第 '+(Math.floor(s.total/4)+1)+' 小節'
  $('rhyme').textContent=w[s.mode].replace('+',' ＋ ')+(w.single==='空韻'?'':' 韻')
  if($('word').dataset.key!==w.id+s.mode){
    $('word').dataset.key=w.id+s.mode
    $('word').dataset.count=w.length
    $('word').replaceChildren(chars.slice(0,-ending).join(''),make('em',chars.slice(-ending).join('')))
  }
  $('nextWord').textContent=session.upcoming().text
  $('shuffle').hidden=!idle
  head.forEach((e,i)=>e.classList.toggle('on',!idle&&i===s.beat))
  rows.forEach((row,i)=>{
    const active=i===s.line
    row.classList.toggle('on',active)
    row.classList.toggle('done',i<s.line)
    row.setAttribute('aria-current',active?'step':'false')
    row.lastChild.textContent=s.words[i].text
    for(let j=0;j<4;j++){
      const cell=row.children[j+1]
      cell.classList.toggle('past',active&&j<s.beat)
      cell.classList.toggle('hit',active&&!idle&&j===s.beat)
    }
  })
  pressed('modes','mode',s.target.mode)
  pressed('period','bars',s.target.bars)
  pressed('tracks','track',s.target.track)
  $('trackTitle').textContent=tracks[s.track].name
  if(document.activeElement!==$('bpm'))$('bpm').value=s.target.bpm
  $('minus').disabled=s.target.bpm<=75
  $('plus').disabled=s.target.bpm>=110
  $('play').querySelector('span').textContent=playing?'暫停':idle?'開始練習':'繼續'
  icon($('play'),playing?'pause':'play')
  lastBeat=s.total
  message()
}
function frame(){
  if(s.status!=='running')return
  const t=now()
  session.advance(t)
  if(!quiet)player.retire(t)
  if(s.total!==lastBeat)draw()
  if(!reduce.matches){
    const f=session.phase(t)
    const energy=Math.exp(-5*f)
    for(let i=0;i<bars.length;i++){
      const pos=i%44
      bars[i].style.transform='scaleY('+(.79+energy*.46+.22*Math.sin(.69*pos-(s.total+f)*Math.PI*2))+')'
    }
  }
  raf=requestAnimationFrame(frame)
}
function pause(){
  if(s.status!=='running')return
  session.pause(now())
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
  try{
    try{
      await Promise.race([player.enable(),new Promise((_,reject)=>setTimeout(()=>reject(Error('音訊啟動逾時')),1800))])
      player.load(s.track)
      player.load(s.target.track)
      quiet=false
    }catch{
      quiet=true
      feedback='這次先用畫面跟拍。音效無法啟動，暫停再繼續可重試。'
    }
    if(document.hidden||document.querySelector('dialog[open]'))return
    const t=now()+.024
    session.play(t)
    if(!quiet){
      player.start({track:s.track,at:t,bpm:s.bpm,offset:s.trackBeat+s.frozen},s.frozen>.001)
      player.plan(session.transitions(),now())
      player.ctx.onstatechange=()=>{if(!quiet&&player.ctx.state!=='running')pause()}
    }
    draw()
    frame()
  }catch(err){
    pause()
    feedback='無法開始練習，請重新載入。'
    message()
    console.error(err)
  }finally{starting=false}
}
function setOption(key,value){
  if(key==='track'&&player.ctx&&!quiet){
    try{player.load(value)}catch{feedback='這首音檔讀取失敗，請改選其他曲目。';message();return}
  }
  if(!quiet)feedback=''
  const t=now()
  session.advance(t)
  session.set(key,value)
  if(!quiet&&s.status==='running'&&(key==='track'||key==='bpm'))player.plan(session.transitions(),t)
  draw()
}
$('play').onclick=toggle
$('shuffle').onclick=()=>{session.shuffle();draw()}
for(const b of $('modes').children)b.onclick=()=>setOption('mode',b.dataset.mode)
for(const b of $('period').children)b.onclick=()=>setOption('bars',+b.dataset.bars)
function bpm(v){
  const n=Math.max(75,Math.min(110,Math.round(v)))
  $('bpm').value=n
  if(n!==s.target.bpm)setOption('bpm',n)
}
$('bpm').onchange=()=>bpm($('bpm').valueAsNumber||s.target.bpm)
$('bpm').onfocus=()=>$('bpm').select()
$('bpm').onkeydown=e=>{
  if(e.key==='Enter')$('bpm').blur()
  if(e.key==='Escape'){$('bpm').value=s.target.bpm;$('bpm').blur()}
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
  if(document.querySelector('dialog[open]')||e.target.tagName==='INPUT'||e.ctrlKey||e.metaKey||e.altKey||e.isComposing)return
  if(e.code==='Space'){e.preventDefault();if(!e.repeat)toggle()}
  if(e.code==='ArrowLeft'||e.code==='ArrowRight'){e.preventDefault();bpm(s.target.bpm+(e.code==='ArrowLeft'?-1:1))}
})
function volume(v,muted){
  player.level(v,muted)
  $('level').value=muted?0:Math.round(v*100)
  $('levelOut').textContent=$('level').value+'%'
  $('mute').title=muted?'開啟聲音':'靜音'
  $('mute').setAttribute('aria-label',$('mute').title)
  icon($('mute'),muted?'off':'on')
}
$('level').oninput=e=>volume(+e.target.value/100||player.volume,+e.target.value===0)
$('mute').onclick=()=>volume(player.volume,!player.muted)
volume(.65,false)
for(const d of document.querySelectorAll('dialog')){
  d.querySelectorAll('.close').forEach(b=>b.onclick=()=>d.close())
  d.onclick=e=>{if(e.target===d){
    const rect=d.getBoundingClientRect()
    if(e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom)d.close()
  }}
}
$('choose').onclick=()=>$('songs').showModal()
$('source').textContent='試用詞庫收錄 '+data.words.length.toLocaleString('en-US')+' 個繁體中文詞條。'
$('help').onclick=()=>{pause();$('guide').showModal()}
tracks.forEach((tr,i)=>{
  const button=make('button',null,'song'),description=make('span')
  button.dataset.track=i
  description.append(make('strong',tr.name),make('small',tr.style+' · '+tr.bpm+' BPM'))
  const check=$('play').querySelector('svg').cloneNode(true)
  button.append(make('i',null,'art '+tr.id),description,check)
  icon(button,'check')
  button.onclick=()=>{setOption('track',i);$('songs').close()}
  $('tracks').append(button)
  if(tr.url){
    const a=make('a',tr.composer+'｜'+tr.source)
    a.href=tr.url;a.target='_blank';a.rel='noopener'
    const p=make('p');p.append(a,make('br'),tr.edition+'。'+tr.use)
    $('credits').append(p)
  }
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
    const b=make('button',key.replace('+',' ＋ '))
    b.setAttribute('aria-pressed',String(variant===i))
    if(alternatives.length>1)b.onclick=()=>{variant=i;cursor=0;showResults()}
    else{b.tabIndex=-1;b.style.cursor='default'}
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
  searchMode=s.mode
  lookupTerm(s.words[s.line].text)
  $('find').showModal()
  $('phrase').focus()
  $('phrase').select()
}
draw()
