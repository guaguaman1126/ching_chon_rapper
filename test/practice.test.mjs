import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readFileSync} from 'node:fs'
import {Script} from 'node:vm'
import {read} from '../tools/io.mjs'
import {createRemotePractice} from '../src/session.mjs'
import {randomSeed} from '../src/core.mjs'
import {LoopPlayer,unpackClip,clipGrid,clipOffset} from '../src/audio.mjs'

const trackList = JSON.parse(read('data/tracks.json'))
const groups = new Map([[1,['花','家','瓜','沙']],[2,['飛','追','杯','推']]].map(([id,texts]) =>
  [id,{id,words:texts.map(text=>({id:text,text,rhyme_group:id,is_chinese:true}))}]))
const words = [...groups.values()].flatMap(group=>group.words)
const categories = new Map([[1,{id:1,name:'練習',words}]])
const newSession = bars => createRemotePractice({groups,categories}, randomSeed(204), bars, trackList)
// Existing beat timelines start at the first practice bar.
function startOnFirstBar(p, at = 0) {
  p.play(at - 4 * 60 / p.s.bpm)
  p.advance(at)
}
const near = (x, y) => assert.ok(Math.abs(x-y)<1e-7, x+' != '+y)
const word = ({s}) => s.words[s.line].text
const visible = ({s}) => s.rows.map(row => row.word.text)
test('預設 16 小節，練習長度只在開場前選擇，暫停續播不會重抽或歸零', () => {
  const p = newSession(), {s} = p
  assert.equal(s.bars,16)
  assert.equal(s.bar,1)
  for (const value of [0,4,12,24,64,-8,NaN,'16']) assert.throws(() => p.set('bars',value), /無效/)
  assert.equal(s.bars,16)
  p.set('bars',8)
  startOnFirstBar(p)
  assert.throws(() => p.set('bars',32), /開場前/)
  assert.throws(() => p.reset(), /暫停/)
  p.pause(13.5*60/90)
  const preview = s.rows
  assert.equal(s.bar,4)
  near(s.frozen,.5)
  assert.throws(() => p.set('bars',Infinity), /開場前/)
  p.play(100)
  assert.equal(s.rows,preview)
  assert.equal(s.bars,8)
  assert.equal(s.total,13)
  near(p.endTime(),100+18.5*60/90)
  p.advance(s.next)
  assert.equal(s.total,14)
  assert.equal(s.bar,4)
})

test('音訊依最後一拍排程停止，無限模式不排終點', () => {
  const player = new LoopPlayer([])
  const stops = [], fades = []
  const gain = {cancelScheduledValues(){},setValueAtTime(){},linearRampToValueAtTime(v,t){fades.push([v,t])}}
  player.ctx = {currentTime:0}
  player.voices = [{at:0,gain,src:{stop:t=>stops.push(t)}}]
  const p = newSession()
  startOnFirstBar(p)
  player.plan(p.transitions(),0,p.endTime())
  near(stops[0],64*60/90)
  assert.deepEqual(fades.at(-1),[0,p.endTime()])
  player.ctx.currentTime = p.endTime()+1
  player.halt()
  assert.equal(player.voices.length,0)
  player.voices = [{at:60,gain,src:{stop:t=>stops.push(t)}}]
  const previous = stops.length
  player.plan([],60,Infinity)
  assert.equal(stops.length,previous)
})

test('三種速度均在第 4 拍結束才換詞，第一句後保持四列，第二句後上移兩列', () => {
  for (const bpm of [70,90,110]) {
    const p = newSession(Infinity), start = 5.42, step = 60 / bpm
    p.set('bpm', bpm)
    startOnFirstBar(p,start)
    for (let i = 0; i < 80; i++) {
      const end = start + (i+1)*4*step
      const rows = visible(p)
      assert.equal(word(p), rows[i%2])
      p.advance(end-step)
      assert.equal(p.s.beat, 3)
      p.advance(end-.0001)
      assert.equal(word(p), rows[i%2])
      p.advance(end)
      assert.equal(word(p), rows[i%2+1])
      assert.equal(p.s.beat, 0)
      if (i%2) assert.deepEqual(visible(p).slice(0,2), rows.slice(2))
      else assert.deepEqual(visible(p), rows)
    }
    assert.equal(p.s.total, 320)
  }
})

test('選曲自動設定原始 BPM，預備拍、播放及暫停鎖定，結束後解鎖', () => {
  const p = newSession(), {s} = p
  const i = trackList.findIndex(t => t.id === 'lofi72')
  p.set('track',i)
  assert.equal(s.bpm,72)
  p.set('bpm',70)
  assert.equal(s.bpm,70)
  assert.throws(() => p.set('bpm',69))
  assert.throws(() => p.set('bpm',111))
  p.play(0)
  assert.throws(() => p.set('track',0))
  p.advance(4*60/70)
  assert.equal(s.audioTrack,i)
  p.set('bpm',110)
  assert.equal(s.bpm,70)
  assert.deepEqual(p.transitions(),[])
  p.pause(s.start)
  assert.throws(() => p.set('track',0))
  p.reset()
  p.set('track',0)
  assert.equal(s.bpm,90)
  startOnFirstBar(p)
  p.advance(p.endTime())
  p.set('track',i)
  assert.equal(s.bpm,72)
})

test('在半拍暫停一分鐘，續播只走剩餘半拍。多次切換以最後選擇為準', () => {
  const p = newSession()
  const [first,second] = visible(p)
  startOnFirstBar(p)
  p.pause(7/3)
  near(p.s.frozen,.5)
  p.advance(62)
  assert.equal(p.s.total,3)
  assert.equal(word(p),first)
  assert.throws(() => p.set('track',1))
  assert.throws(() => p.set('track',0))
  p.play(64)
  assert.deepEqual(p.transitions(),[])
  p.advance(64.333)
  assert.equal(word(p),first)
  p.advance(64+1/3)
  assert.equal(word(p),second)
})

test('模擬前景 10 分鐘，畫面不等距更新仍對上音訊時鐘',()=>{
  for(const bpm of [70,90,110]){
    const p=newSession(Infinity)
    p.set('bpm',bpm)
    startOnFirstBar(p)
    for(let i=1;i<=3000;i++){
      const t=i/5
      p.advance(t)
      assert.equal(p.s.total,Math.floor(i*bpm/300))
    }
    assert.equal(p.s.total,bpm*10)
    near(p.s.start,600)
  }
})
test('獨立音檔長度與循環點、取樣峰值及選曲來源',()=>{
  const page=read('dist/index.html')
  const code=page.split('<script>')[1].split('</script>')[0]
  new Script(code)
  assert.ok(!page.includes('script src=')&&!page.includes('/*UI*/'))
  const tracks=JSON.parse(read('data/tracks.json'))
  for (const id of ['loop37','lofi72','africa1','lofi2','oldskool1','trap1']) {
    const p = newSession(); const i = tracks.findIndex(t => t.id === id)
    p.set('track',i); p.play(0); assert.equal(p.s.audioTrack,tracks.findIndex(t=>t.id==='click'))
    p.advance(4*60/tracks[i].bpm); assert.equal(p.s.audioTrack,i)
  }
  assert.equal(tracks.filter(t=>t.url).length,6)
  assert.deepEqual(tracks.map(t=>t.id),["loop37","oldskool1","trap1","lofi72","lofi2","africa1","nicole-kidman","click"])
  assert.deepEqual(tracks.map(t=>t.bpm),[90,95,72,72,75,98,70.5,90])
  for(const track of tracks){
    const wav=readFileSync(new URL('../dist/audio/'+track.id+'.wav',import.meta.url))
    assert.deepEqual(wav,readFileSync(new URL('../data/'+track.file,import.meta.url)))
    assert.ok(!page.includes(wav.toString('base64')))
    const raw=wav.buffer.slice(wav.byteOffset,wav.byteOffset+wav.byteLength)
    const {rate,samples}=unpackClip(raw,track)
    assert.equal(rate,48000)
    const peak=samples.reduce((m,x)=>Math.max(m,Math.abs(x)),0)
    if (track.introBeats === undefined) {
      assert.ok(peak>.1&&peak<.99)
      assert.ok(Math.abs(samples[0]-samples.at(-1))<.01)
    } else {
      assert.ok(peak>.1&&peak<=1) // Existing source reaches full scale; do not alter the supplied PCM.
      const grid=clipGrid(track)
      assert.ok(grid.loopEnd<samples.length/rate)
    }
    for(const bpm of [70,90,110])assert.ok(Math.abs(samples.length/rate/(bpm/track.bpm)-240*track.bars/bpm)<=0.5/rate*track.bpm/bpm+1e-9)
    assert.throws(()=>unpackClip(raw.slice(0,500),track))
  }
})
const nicole = trackList.findIndex(t=>t.id==='nicole-kidman')

test('Nicole Kidman: 16 拍預備、前 12 拍間奏、倒數及固定 BPM', () => {
  const p=newSession(8), {s}=p
  p.set('track',nicole)
  assert.equal(s.tempoLocked,true)
  near(s.bpm,70.5)
  p.set('bpm',90)
  near(s.target.bpm,70.5)
  const step=60/s.bpm, preview=s.rows
  p.play(10)
  near(p.endTime(),10+48*step)
  for(let i=0;i<16;i++){
    p.advance(10+i*step)
    assert.equal(s.countIn,16-i)
    assert.equal(s.total,0)
    assert.equal(s.trackBeat,i)
    assert.equal(s.audioTrack,nicole)
    assert.equal(s.rows,preview)
    assert.deepEqual(p.transitions(),[])
    if(i===5||i===14){
      p.pause(10+(i+.5)*step)
      near(s.frozen,.5)
      p.set('bpm',110)
      near(s.target.bpm,70.5)
      p.play(10+(i+.5)*step)
      near(s.next,10+(i+1)*step)
    }
  }
  p.advance(10+16*step)
  assert.deepEqual([s.countIn,s.total,s.trackBeat,s.bar,s.beat],[0,0,16,1,0])
  p.advance(10+24*step)
  assert.deepEqual([s.countIn,s.total,s.trackBeat,s.bar,s.beat],[0,8,24,3,0])
  assert.notEqual(s.rows,preview)
  p.pause(10+24.5*step)
  near(s.frozen,.5)
  p.play(100)
  near(s.next,100+.5*step)
  assert.equal(s.trackBeat,24)
  p.advance(p.endTime())
  assert.equal(s.status,'finished')
  assert.equal(s.total,32)
  p.play(200)
  assert.equal(s.countIn,16)
  assert.equal(s.trackBeat,0)
  p.pause(200)
  p.reset()
  p.set('track',0)
  assert.equal(s.tempoLocked,false)
  p.set('bpm',100)
  near(s.bpm,100)
  p.play(300)
  assert.equal(s.countIn,4)
})

test('Nicole Kidman: 原生循環起終點、續播定位、舊曲相容及固定速度', () => {
  const meta=trackList[nicole], grid=clipGrid(meta)
  const step=60/70.5
  near(grid.first,.185)
  near(clipOffset(grid,12),.185+12*step)
  near(grid.loopStart,.185+16*step)
  near(grid.loopEnd,.185+24*step)
  near(clipOffset(grid,16),grid.loopStart)
  near(clipOffset(grid,24),grid.loopStart)
  near(clipOffset(grid,24.5),grid.loopStart+.5*step)
  near(clipOffset(grid,16+8*10000+7.5),grid.loopStart+7.5*step)
  const player=new LoopPlayer(trackList)
  let source
  const gain={connect(){return this}}
  player.ctx={createBufferSource:()=>source={playbackRate:{},connect(){return gain},start(at,offset){this.args=[at,offset]}},createGain:()=>gain}
  player.cache.set(nicole,{duration:108.9361666667})
  player.start({track:nicole,at:10,bpm:110,offset:0})
  assert.equal(source.loop,true)
  near(source.loopStart,grid.loopStart)
  near(source.loopEnd,grid.loopEnd)
  near(source.playbackRate.value,1)
  assert.deepEqual(source.args,[10,.185])
  player.start({track:nicole,at:20,bpm:70.5,offset:24.5})
  near(source.args[1],grid.loopStart+.5*step)
  player.cache.set(0,{duration:240*trackList[0].bars/trackList[0].bpm})
  player.start({track:0,at:30,bpm:100,offset:16.5})
  near(source.loopStart,0)
  near(source.loopEnd,player.cache.get(0).duration)
  near(source.playbackRate.value,100/90)
  near(source.args[1],.5*60/90)
  for(const invalid of [{loopBeats:0},{introBeats:15},{firstBeatOffsetSec:-1},{beatsPerBar:3}]){
    assert.throws(()=>clipGrid({...meta,...invalid}))
  }
  const wav=readFileSync(new URL('../data/'+meta.file,import.meta.url))
  const raw=wav.buffer.slice(wav.byteOffset,wav.byteOffset+wav.byteLength)
  assert.throws(()=>unpackClip(raw,{...meta,loopBeats:128}))
})

test('Nicole Kidman: 8/16/32 小節與無限模式長時間節拍', () => {
  const step=60/70.5
  for(const bars of [8,16,32,Infinity]){
    const p=newSession(bars), {s}=p
    p.set('track',nicole)
    p.play(0)
    if(bars===Infinity){
      const grid=clipGrid(trackList[nicole])
      assert.equal(p.endTime(),Infinity)
      for(let i=0;i<=3000;i++){
        const t=i/5
        p.advance(t)
        const elapsed=Math.floor((t+1e-9)/step)
        assert.equal(s.trackBeat,elapsed)
        assert.equal(s.total,Math.max(0,elapsed-16))
        if(elapsed>=16)near(clipOffset(grid,s.trackBeat),grid.loopStart+(s.total%8)*step)
      }
    }else{
      const end=(16+bars*4)*step
      near(p.endTime(),end)
      p.advance(end-.0001)
      assert.equal(s.status,'running')
      p.advance(end)
      assert.equal(s.status,'finished')
      assert.equal(s.total,bars*4)
    }
  }
})

test('Nicole Kidman: 唯讀速度與間奏畫面已接入 UI', () => {
  const ui=read('src/ui.js'), css=read('src/practice.css')
  assert.match(ui,/s\.countIn > 4 \? '《間奏請稍候》' : s\.countIn/)
  assert.match(ui,/function bpm\(value\) \{\s*if \(starting \|\| s\.tempoLocked\) return/)
  assert.match(css,/\.speed\[data-locked="true"\]/)
  assert.match(css,/\.board\[data-interlude="true"\] #word/)
})

test('查詞單一韻組不顯示分類，多音候選可切換並保留換批', () => {
  const ui = read('src/ui.js')
  const source = ui.slice(ui.indexOf("let query='',cursor=0,variant=0"), ui.indexOf("$('queryForm').onsubmit"))
  const make = (tag, textContent) => ({
    tag, textContent, children: [],
    append(node) { this.children.push(node) },
    replaceChildren() { this.children = [] },
    setAttribute(name, value) { this[name] = value }
  })
  const elements = {}
  const $ = id => elements[id] ??= make('div')
  const search = (text, variant) => ({
    message: text,
    alternatives: text === '單音' ? ['甲'] : ['甲', '乙'],
    partners: Array.from({length: 13}, (_, i) => ({text: variant + ':' + i}))
  })
  new Script(source + "lookupTerm('單音')").runInNewContext({$, make, search})
  assert.equal($('variants').children.length, 0)
  assert.equal($('hits').children.length, 12)
  $('more').onclick()
  assert.equal($('hits').children[0].textContent, '0:12')
  new Script(source + "lookupTerm('多音')").runInNewContext({$, make, search})
  $('variants').children[1].onclick()
  assert.equal($('hits').children[0].textContent, '1:0')
  assert.equal($('variants').children[1]['aria-pressed'], 'true')
})

test('控制列依練習狀態切換，載入與暫停鎖定速度，固定速度隱藏調整鍵', () => {
  const ui = read('src/ui.js')
  const script = new Script(ui.slice(ui.indexOf('function drawControls()'), ui.indexOf('function draw()')) + 'drawControls()')
  const speed = {dataset:{}}
  const el = {bpm:{closest: () => speed, setAttribute(k,v) { this[k] = v }}}
  const $ = id => el[id] ??= {dataset:{}}
  const s = {themes:[1,3], bars:16, target:{track:0, bpm:90}, track:0}
  const ctx = {s, $, tracks:trackList, pressed() {}, starting:false}
  for (const [status, label, ready] of [
    ['idle','開始即興',true], ['running','暫停',false],
    ['paused','繼續即興',false], ['finished','重新開始',true]
  ]) {
    Object.assign(s, {status, ready, tempoLocked:!ready})
    for (const starting of [true,false]) {
      ctx.starting = starting
      script.runInNewContext(ctx)
      const locked = starting || !ready
      for (const name of ['theme','lengthSelect','choose','minus','plus']) assert.equal(el[name].disabled, locked)
      assert.equal(speed.dataset.locked, String(locked))
      assert.equal(el.themeTitle.textContent, locked ? '練習中鎖定' : '已選 2 個主題')
      assert.equal(el.play.textContent, starting ? '載入伴奏中…' : label)
      assert.equal(el.play.dataset.status, status)
      assert.equal(el.play.disabled, starting)
      assert.equal(el.endPractice.hidden, status !== 'paused')
      assert.equal(el.endPractice.disabled, starting)
      assert.equal(el.practiceLength.hidden, status === 'paused')
      assert.equal(el.plus.hidden, false)
      assert.equal(el.minus.hidden, false)
    }
  }
  s.track = s.target.track = trackList.findIndex(t => t.id === 'nicole-kidman')
  s.target.bpm = 70.5
  s.tempoLocked = true
  script.runInNewContext(ctx)
  assert.ok(el.minus.hidden && el.plus.hidden)
  assert.equal(el.bpm['aria-label'], '固定速度 70.5 BPM')
})

test('韻組短線跟隨組長和位置，預備拍與無解不顯示，暫停保留目前進度', () => {
  const ui = read('src/ui.js')
  const script = new Script(ui.slice(ui.indexOf('function drawGroupProgress()'), ui.indexOf('function drawBoard(')) + 'drawGroupProgress()')
  const progress = {children:[], replaceChildren(...items) { this.children = items },
    setAttribute(key, value) { this[key] = value }}
  const s = {groupSize:2, groupPosition:1, status:'idle'}
  const ctx = {s, $: () => progress, make: () => ({classList:{toggle(key, on) { this[key] = on }}})}
  const check = (state, visible = true) => {
    Object.assign(s, state)
    script.runInNewContext(ctx)
    assert.equal(progress.hidden, !visible)
    if (!visible) return
    assert.equal(progress.children.length, s.groupSize)
    assert.deepEqual(progress.children.map(i => i.classList.current),
      Array.from({length:s.groupSize}, (_, i) => i + 1 === s.groupPosition))
    assert.equal(progress['aria-label'], '本組第 ' + s.groupPosition + ' 詞，共 ' + s.groupSize + ' 詞')
  }
  check({})
  check({status:'running', countIn:16}, false)
  check({countIn:4}, false)
  check({countIn:0, groupPosition:2})
  check({groupSize:4, groupPosition:1})
  check({groupPosition:3})
  check({status:'paused'})
  check({status:'running', groupPosition:4})
  check({status:'finished'})
  check({status:'idle', groupSize:2, groupPosition:1})
  check({problem:'無解', groupSize:0}, false)
})

test('綠板當前列使用韻組淺底與同韻組深色編號，第四拍使用整詞高亮', () => {
  const css = read('src/practice.css')
  assert.match(css, /\.line\.on\s*\{[^}]*background: var\(--accent\);[^}]*color: var\(--hit\)/)
  assert.match(css, /\.line \.hit\s*\{[^}]*background: var\(--hit\);[^}]*color: var\(--chalk\)/)
})

test('主提示詞依實測寬度換音波，極長詞縮字，寬度或字型改變後恢復', () => {
  const ui = read('src/ui.js')
  const css = read('src/practice.css')
  assert.match(css, /\.spotlight\s*\{[^}]*gap: 8px;[^}]*304px/)
  assert.match(css, /max-width: calc\(100% - 76px\)/)
  assert.match(css, /flex-shrink: 1; min-width: 30px/)
  let width = 165, space = 304, height, resize, loaded
  const prompt = {id:'word', dataset:{}, classList:{remove(){}}, replaceChildren(label){this.firstChild=label},
    getBoundingClientRect:()=>({width:Math.min(width,space-76)}),
    previousElementSibling:{getBoundingClientRect:()=>({width:Math.max(30,Math.min(61,(space-width-16)/2))})},
    parentElement:{style:{setProperty(_,v){height=parseFloat(v)}}}}
  const board = {querySelector(){},querySelectorAll:()=>[]}
  const script = new Script(ui.slice(ui.indexOf('function fitPrompt('),ui.indexOf('function drawGroupProgress(')) + 'showWord(prompt, word)')
  function show(text, measured) {
    width=measured
    script.runInNewContext({prompt,word:{text,id:text},$:id=>id==='word'?prompt:board,
      make:()=>({style:{},getBoundingClientRect:()=>({width})}),getComputedStyle:()=>({fontSize:'82.5px'}),
      ResizeObserver:class {constructor(fn){resize=fn} observe(){}},
      document:{fonts:{addEventListener(event,fn){assert.equal(event,'loadingdone');loaded=fn}}}})
  }
  show('夜唱',165)
  assert.equal(height,66)
  show('WWW',200)
  assert.ok(height>28 && height<66)
  assert.equal(prompt.firstChild.style.fontSize,'')
  show('即興饒舌練習',495)
  assert.equal(height,28)
  assert.equal(parseFloat(prompt.firstChild.style.fontSize),38)
  space=276; resize()
  assert.ok(parseFloat(prompt.firstChild.style.fontSize)<38)
  show('Internationalization',768)
  assert.ok(parseFloat(prompt.firstChild.style.fontSize)<25)
  width=100; loaded()
  assert.equal(height,66)
  assert.equal(prompt.firstChild.style.fontSize,'')
})

test('正常完成僅讀屏播報總數，無解與全螢幕錯誤仍可見', () => {
  const ui = read('src/ui.js')
  const script = new Script(ui.slice(ui.indexOf('function message()'), ui.indexOf('function setupFullscreen()')) + 'message()')
  const el = {notice:{}, completion:{}}
  const s = {status:'finished', bars:16, total:64}
  const ctx = {s, $:id => el[id], fullscreenFeedback:''}
  script.runInNewContext(ctx)
  assert.equal(el.notice.textContent, '')
  assert.equal(el.completion.textContent, '已完成 16 小節，共 64 拍。')
  assert.match(read('src/practice.html'), /id="completion" role="status"/)
  assert.match(read('src/practice.css'), /#completion\s*\{[^}]*position: absolute;[^}]*clip-path: inset\(50%\)/)
  s.problem = '無解'
  ctx.fullscreenFeedback = '無法切換全螢幕'
  script.runInNewContext(ctx)
  assert.equal(el.notice.textContent, '無解 無法切換全螢幕')
  assert.equal(el.completion.textContent, '')
})

test('英文依可用寬度縮字，極寬預覽可折行，放大後恢復預設字級', () => {
  const ui = read('src/ui.js')
  const script = new Script(ui.slice(ui.indexOf('function fitEnglish('), ui.indexOf('function fitVisibleWords(')) + 'fitEnglish(node)')
  const label = {style:{}, offsetWidth:210, classList:new Set()}
  label.classList.remove = label.classList.delete
  const node = {clientWidth:98, firstChild:label}
  const fit = () => script.runInNewContext({node, getComputedStyle:() => ({fontSize:'19px'})})
  fit()
  assert.ok(label.classList.has('wrap'))
  assert.equal(label.style.fontSize, '12px')
  node.clientWidth = 178
  fit()
  assert.ok(!label.classList.has('wrap'))
  assert.ok(parseFloat(label.style.fontSize) < 19)
  node.clientWidth = 245
  fit()
  assert.equal(label.style.fontSize, '')
})

test('Lucide 對照表涵蓋練習頁，圖示引用均能解析', () => {
  const table = read('docs/ICON_MAPPING.md').split('\n').filter(line => line.startsWith('|'))
  const names = new Set(table.flatMap(line => Array.from(line.split('|')[2].matchAll(/`([\w-]+)`/g), m => m[1])))
  const html = read('src/practice.html')
  const symbols = new Set()
  for (const [,name,body] of html.matchAll(/<symbol id="i-([\w-]+)" viewBox="0 0 24 24"[^>]*>([\s\S]*?)<\/symbol>/g)) {
    assert.ok(!symbols.has(name), name)
    assert.match(body, /<(path|circle|rect|line) /)
    symbols.add(name)
  }
  const used = new Set(['minimize', 'check', 'mic-vocal', 'disc', 'zap', 'headphones', 'barrel', 'sparkles', 'timer'])
  for (const [,href] of html.matchAll(/<use href="([^"]+)"/g)) {
    assert.ok(href.startsWith('#i-') && symbols.has(href.slice(3)), href)
    used.add(href.slice(3))
  }
  assert.deepEqual(symbols, used)
  for (const [id,name] of Object.entries({lookup:'book-open', help:'circle-question-mark', fullscreen:'maximize',
    info:'info', minus:'minus', plus:'plus', volumeButton:'volume-x'})) {
    assert.match(html, new RegExp('id="'+id+'"[^\\n]*href="#i-'+name+'"'))
  }
  const icons = new Set(symbols)
  for (const [,path] of read('src/practice.css').matchAll(/url\("(controls\/[\w-]+\.svg)"\)/g)) {
    if (path.startsWith('controls/pulse')) continue
    const asset = read('src/'+path)
    assert.match(asset, /viewBox="0 0 24 24"[^>]*stroke-width="2"[^>]*><(path|circle|rect) /)
    const name = asset.match(/class="lucide-([\w-]+)"/)[1]
    if (/\/(down|down-locked|length)\.svg$/.test(path)) assert.equal(name, 'chevron-down')
    icons.add(name)
  }
  assert.deepEqual(icons, names)
})

test('音量歸零和恢復同步切換靜音圖示及數值', () => {
  const ui = read('src/ui.js')
  const script = new Script(ui.slice(ui.indexOf('function volume('), ui.indexOf('function showVolume(')) + 'volume(v)')
  const el = {volumeButton:{dataset:{}}, level:{style:{setProperty() {}}}, levelOut:{}}
  for (const v of [.65, 0, .5]) {
    script.runInNewContext({v, $:id => el[id], player:{level() {}}})
    assert.equal(el.volumeButton.dataset.muted, String(v === 0))
    assert.equal(el.levelOut.textContent, v * 100 + '%')
  }
})

test('控制列與拍點圖示由建置複製，沒有引用臨時設計網址', () => {
  const css = read('src/practice.css')
  assert.doesNotMatch(css, /figma\.com\/api/)
  const icons = [...css.matchAll(/url\("(controls\/[\w-]+\.svg)"\)/g)]
  assert.equal(new Set(icons.map(match => match[1])).size, 11)
  assert.match(css, /#choose:disabled [^}]*record-locked\.svg[^}]*down-locked\.svg/)
  assert.match(css, /#themeList input:checked [^}]*check\.svg/)
  assert.match(css, /#volumeButton:not\(\[data-muted="true"\]\) [^}]*volume\.svg/)
  assert.match(css, /#play\[data-status\]:enabled::before [^}]*play\.svg/)
  assert.match(css, /#play\[data-status="running"\]:enabled::before [^}]*pause\.svg/)
  for (const [,path] of icons) {
    const svg = read('dist/'+path)
    assert.match(svg, /<svg /)
    assert.equal(svg, read('src/'+path))
  }
})

test('伴奏按需下載、快取及失敗重試',async()=>{
  const player=new LoopPlayer(trackList)
  player.ctx={createBuffer:()=>({copyToChannel(){}})}
  const original=globalThis.fetch,calls=[]
  globalThis.fetch=async url=>{
    calls.push(url)
    if(calls.length===1)return {ok:false}
    const wav=readFileSync(new URL('../dist/'+url,import.meta.url))
    return {ok:true,arrayBuffer:async()=>wav.buffer.slice(wav.byteOffset,wav.byteOffset+wav.byteLength)}
  }
  try{
    assert.equal(calls.length,0)
    await assert.rejects(player.prepare(0))
    await player.prepare(0)
    await player.prepare(0)
    assert.equal(calls.length,2)
    assert.equal(calls[0],'audio/'+trackList[0].id+'.wav')
    assert.ok(player.load(0))
    assert.throws(()=>player.load(1))
  }finally{globalThis.fetch=original}
})
test('手機主畫面固定 100vh、自然捲動、四列下方留白與安全區，建置產物同步', () => {
  const css = read('src/practice.css')
  const page = read('dist/index.html')
  assert.ok(page.includes(css.trim()))
  const mobile = css.split('@media (max-width: 599px)')[1]
  assert.match(mobile, /\.app\s*\{[^}]*min-height:\s*100vh;/)
  assert.doesNotMatch(mobile, /100dvh|position:\s*sticky/)
  assert.doesNotMatch(css, /--toolbar-travel/)
  assert.match(css, /#lines\s*\{[^}]*overflow:\s*hidden;\s*overflow:\s*clip;[^}]*margin-bottom:\s*8px/)
  assert.match(css, /dialog\s*\{[^}]*max-height:\s*calc\(100dvh/)
  assert.match(css, /env\(safe-area-inset-bottom\)/)
  assert.match(mobile, /env\(safe-area-max-inset-bottom, env\(safe-area-inset-bottom, 0px\)\)/)
  assert.match(mobile, /env\(safe-area-max-inset-top, env\(safe-area-inset-top, 0px\)\)/)
})

test('教學分頁切換、重開回到第一頁，作者與授權頁依序返回入口和焦點', () => {
  const ui = read('src/ui.js')
  const html = read('src/practice.html')
  const code = ui.slice(ui.indexOf('const sheetHistory'), ui.indexOf("for (const row of $('credits')"))
  let active, focused, paused = 0
  const el = {choose:{}, help:{}, info:{}}
  const dialogs = [...html.matchAll(/<dialog id="(\w+)"[^>]*>([\s\S]*?)<\/dialog>/g)].map(([,id,body]) => {
    const exit = {}
    return el[id] = {
      exit, body, scrollTop:0, querySelectorAll:() => [exit],
      showModal() { assert.equal(active, undefined); active = id; this.scrollTop = 0 },
      close() { assert.equal(active, id); active = undefined },
      getBoundingClientRect:() => ({left:0, top:50})
    }
  })
  const buttons = dialogs.flatMap(d => [...d.body.matchAll(/data-sheet="(\w+)"/g)].map(([,sheet]) =>
    d.link = {dataset:{sheet}, closest:() => d, focus() {focused = this}}))
  const pages = [...el.guide.body.matchAll(/aria-controls="(guide\w+)"/g)].map(([,id]) => {
    el[id] = {}
    return {getAttribute:() => id, setAttribute(key,value) { this[key] = value }}
  })
  el.guidePages = {querySelectorAll:() => pages}
  new Script(code).runInNewContext({
    $:id => el[id], pause() {paused++},
    document:{querySelectorAll:selector => selector === 'dialog' ? dialogs : buttons}
  })
  el.help.onclick()
  assert.equal(active,'guide')
  assert.equal(pages.length,2)
  pages[1].onclick()
  assert.deepEqual([el.guideRhythm.hidden, el.guideControls.hidden, pages[1]['aria-pressed']],[true,false,'true'])
  el.guide.exit.onclick()
  el.help.onclick()
  assert.deepEqual([el.guideRhythm.hidden, el.guideControls.hidden, pages[1]['aria-pressed']],[false,true,'false'])
  el.guide.exit.onclick()
  for (const [trigger, entry] of [['info','about'], ['choose','songs']]) {
    el[trigger].onclick()
    el[entry].scrollTop = 80
    el[entry].link.onclick()
    assert.equal(active,'license')
    el.license.link.onclick()
    assert.equal(active,'about')
    el.about.oncancel({preventDefault(){}})
    assert.equal(active,'license')
    assert.equal(focused,el.license.link)
    el.license.onclick({target:el.license,clientY:20})
    assert.equal(active,entry)
    assert.equal(focused,el[entry].link)
    assert.equal(el[entry].scrollTop,80)
    el[entry].exit.onclick()
    assert.equal(active,undefined)
  }
  assert.equal(paused,3)
})

test('練習頁依定稿保留教學插圖和作者頭像，不顯示詞庫出處', () => {
  const page = read('dist/index.html').split('<script>')[0]
  assert.doesNotMatch(page, /詞庫來源|TBCL|CC BY|coct\.naer\.edu\.tw/)
  for (const file of ['author.png','tutorial-spotlight.png']) {
    assert.ok(page.includes('src="' + file + '"'))
    assert.deepEqual(readFileSync(new URL('../dist/'+file, import.meta.url)),
      readFileSync(new URL('../src/'+file, import.meta.url)))
  }
})

test('授權頁涵蓋所有外部伴奏，兩首 Lo-fi 共用素材包，Nicole 使用單支影片', () => {
  const html = read('src/practice.html')
  const ui = read('src/ui.js')
  const links = []
  const credits = [...html.matchAll(/data-credit="([^"]+)"><div><b>([^<]+)<\/b>/g)].map(([,credit,title]) =>
    ({dataset:{credit}, querySelector:() => ({textContent:title}), append:link => links.push(link)}))
  const sourceLink = {content:{firstElementChild:{cloneNode:() => ({
    querySelector() {return this}, setAttribute(key,value) {this[key] = value}
  })}}}
  const el = {sourceLink, credits:{querySelectorAll:() => credits}}
  new Script(ui.slice(ui.indexOf("for (const row of $('credits')"),ui.indexOf('const genreIcons=')))
    .runInNewContext({$:id => el[id], tracks:trackList})
  const urls = trackList.flatMap(t => [t.url,t.videoUrl]).filter(Boolean)
  assert.deepEqual(links.map(link => link.href), [...new Set(urls)])
  assert.equal(links.filter(link => link.textContent === '試聽素材').length,4)
  assert.equal(links.find(link => link.textContent === '素材包')['aria-label'], 'Lo-fi 1 / 2 素材包')
  assert.equal(links.find(link => link.textContent === '觀看影片').href, 'https://www.youtube.com/watch?v=JXCTl_GSGsw')
  assert.match(html, /第三方音樂作品 · 授權待確認/)
  assert.match(html, /href="mailto:neilhsu@gmail\.com"/)
  assert.match(html, /href="https:\/\/neil-portforlio\.vercel\.app\/" target="_blank" rel="noopener noreferrer"/)
  assert.match(html, /id="sourceLink"><a target="_blank" rel="noopener noreferrer"/)
})

test('全螢幕僅在支援時顯示，切換、系統退出與拒絕請求皆維持正確狀態', async () => {
  const ui = read('src/ui.js')
  const start = ui.indexOf('function setupFullscreen() {')
  const end = ui.indexOf("const queue = make('div')", start)
  assert.ok(start >= 0 && end > start)
  const code = new Script(ui.slice(start, end))
  const page = read('dist/index.html')
  assert.match(page, /id="fullscreen"[^>]*aria-pressed="false"[^>]*hidden/)
  assert.match(ui, /e.target.matches\('input,select,#endPractice,#fullscreen,#volumeButton,nav button'\)/)
  for (const supported of [false, true]) {
    const button = {hidden: true, setAttribute(key, value) { this[key] = value }}
    let change, requests = 0, exits = 0, rejected = false
    const doc = {fullscreenEnabled: supported, fullscreenElement: null,
      documentElement: {async requestFullscreen() {
        requests++
        if (rejected) throw Error('denied')
        doc.fullscreenElement = doc.documentElement; change()
      }},
      async exitFullscreen() { exits++; doc.fullscreenElement = null; change() },
      addEventListener(name, fn) { assert.equal(name, 'fullscreenchange'); change = fn }
    }
    const ctx = {document: doc, $: () => button, icon: (_, value) => { button.icon = value }, fullscreenFeedback: '', message() {}}
    code.runInNewContext(ctx)
    assert.equal(button.hidden, !supported)
    if (!supported) { assert.equal(button.onclick, undefined); continue }
    assert.equal(requests, 0)
    assert.equal(button['aria-pressed'], 'false')
    await button.onclick()
    assert.equal(button['aria-pressed'], 'true')
    assert.equal(button.icon, 'minimize')
    await button.onclick()
    assert.equal(exits, 1)
    assert.equal(button['aria-pressed'], 'false')
    await button.onclick()
    doc.fullscreenElement = null; change()
    assert.equal(button.icon, 'maximize')
    rejected = true
    await button.onclick()
    assert.match(ctx.fullscreenFeedback, /無法切換全螢幕/)
    assert.equal(button['aria-pressed'], 'false')
    rejected = false
    await button.onclick()
    assert.equal(ctx.fullscreenFeedback, '')
    assert.equal(button['aria-pressed'], 'true')
  }
})

test('Beat 選單為八首曲目解析有效圖示，Nicole Kidman 優先使用曲目 ID', () => {
  const ui = read('src/ui.js')
  const symbols = new Set(Array.from(read('src/practice.html').matchAll(/<symbol id="(i-[^"]+)"/g), match => match[1]))
  const iconFunction = ui.slice(ui.indexOf('function icon('), ui.indexOf('\n', ui.indexOf('function icon(')))
  const start = ui.indexOf('const genreIcons=')
  const end = ui.indexOf("let query=", start)
  assert.ok(start >= 0 && end > start)
  const rows = []
  const svg = {
    cloneNode() { return {...this} },
    querySelector() { return {setAttribute: (_, href) => { this.href = href }} },
    classList: {add() {}}
  }
  const elements = {volumeButton: {querySelector: () => svg}, tracks: {append: row => rows.push(row)}}
  const make = () => ({dataset: {}, children: [], append(...nodes) { this.children.push(...nodes) }})
  new Script(iconFunction + '\n' + ui.slice(start, end)).runInNewContext({
    $: id => elements[id], tracks: trackList, make
  })
  const icons = rows.map(row => row.children[0].children[0].href)
  assert.deepEqual(icons, [
    '#i-mic-vocal', '#i-disc', '#i-zap', '#i-headphones', '#i-headphones',
    '#i-barrel', '#i-sparkles', '#i-timer'
  ])
  for (const row of rows) assert.equal(row.children[3].href, '#i-check')
  for (const href of icons) assert.ok(symbols.has(href.slice(1)), href)
})

test('正式頁僅使用遠端主題和單押查詞，沒有內嵌舊詞庫', () => {
  const page = read('dist/index.html')
  const [markup, script] = page.split('<script>')
  assert.match(markup, /<div id="themeList"><\/div>/)
  assert.doesNotMatch(markup, /雙押|searchModes|type="checkbox"/)
  assert.doesNotMatch(script, /const data=|catalog\(data\)/)
  assert.match(script, /availableCategories\(lexicon\).map/)
  assert.match(script, /const session = createRemotePractice\(lexicon,/)
  assert.match(script, /const search = createRemoteLookup\(lexicon,/)
  new Script(script.split('</script>')[0])
})

test('完整載入前鎖定練習，失敗僅允許重試，成功後才初始化一次', async () => {
  const el = {play:{}, notice:{}, themeTitle:{}}
  const control = {}, mounted = [], lexicon = {}
  let resolve, reject
  const first = new Script(read('src/boot.js')).runInNewContext({
    document: {getElementById: id => el[id], querySelectorAll: () => [control]},
    supabaseConfig: {}, mountPractice: value => mounted.push(value),
    loadLexicon: () => new Promise((ok, fail) => { resolve = ok; reject = fail })
  })
  assert.ok(el.play.disabled && control.disabled)
  reject(Error('HTTP 403'))
  await first
  assert.equal(mounted.length, 0)
  assert.ok(!el.play.disabled && control.disabled)
  assert.equal(el.play.textContent, '重試載入')
  const retry = el.play.onclick()
  assert.ok(el.play.disabled && control.disabled)
  resolve(lexicon)
  await retry
  assert.equal(control.disabled, false)
  assert.deepEqual(mounted, [lexicon])
})

test('綠板僅正式拍啟用當前列及單一拍點，換組、收尾與重練不殘留', () => {
  const ui = read('src/ui.js')
  const script = new Script(ui.slice(ui.indexOf('function drawBoard('), ui.indexOf('function drawControls(')) +
    "drawBoard(s.status === 'idle', s.status === 'finished')")
  const node = () => ({dataset:{}, style:{setProperty() {}},
    classList:{remove() {}, toggle(key, on) { this[key] = on }}, setAttribute(key, value) { this[key] = value }})
  function createRow() {
    const children = Array.from({length:5}, node)
    return {...node(), children, firstChild:children[0], lastChild:children[4]}
  }
  const el = {board:node(), rhyme:node(), word:node()}
  const preview = start => [0,0,1,1].map((colorSlot,i) => ({colorSlot, number:start + i + 1}))
  const s = {words:[], startIndex:0, currentBar:1, currentBeat:1, colorSlot:0, total:0, countIn:0, rows:preview(0)}
  const ctx = {s, $:id => el[id], rows:s.rows.map(createRow), firstBar:1, lastBeat:-1, createRow,
    queue:{getAnimations:() => [], replaceChildren() {}}, drawGroupProgress() {}, showWord() {},
    groupName:slot => slot ? 'B' : 'A'}
  function check(state, activeBar = 0, hit = 0) {
    Object.assign(s, state)
    script.runInNewContext(ctx)
    ctx.lastBeat = s.total - s.countIn
    ctx.rows.forEach((row,i) => {
      const active = s.rows[i].number === activeBar
      assert.equal(row.classList.on, active)
      assert.equal(row['aria-current'], active ? 'step' : 'false')
      assert.equal(row.dataset.group, i < 2 ? 'A' : 'B')
      for (let beat = 1; beat <= 4; beat++) assert.equal(row.children[beat].classList.hit, active && beat === hit)
    })
  }
  check({status:'idle'})
  check({status:'running', countIn:16})
  for (const countIn of [4,3,2,1]) {
    check({countIn})
    assert.equal(el.board.dataset.group, countIn % 2 ? 'B' : 'A')
  }
  for (let beat = 1; beat <= 4; beat++) check({countIn:0, currentBeat:beat, total:beat-1}, 1, beat)
  check({startIndex:4, rows:preview(4), currentBar:6, currentBeat:4, total:23}, 6, 4)
  check({currentBar:7, colorSlot:1, currentBeat:1, total:24}, 7, 1)
  assert.equal(el.board.dataset.group, 'B')
  check({currentBeat:3, total:26}, 7, 3)
  check({status:'paused'}, 7, 3)
  check({status:'running'}, 7, 3)
  check({currentBar:8, currentBeat:4, total:31}, 8, 4)
  check({status:'finished', total:32, currentBeat:1})
  check({status:'idle', startIndex:0, rows:preview(0), currentBar:1, colorSlot:0, total:0})
  check({status:'running', countIn:4})
  check({countIn:0}, 1, 1)
})
