import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readFileSync} from 'node:fs'
import {Script} from 'node:vm'
import {db,config,read} from '../tools/io.mjs'
import {catalog,randomSeed,createSampler,canPair} from '../src/core.mjs'
import {createPractice,firstRound} from '../src/session.mjs'
import {unpackClip} from '../src/audio.mjs'
import {createLookup} from '../src/lookup.mjs'
const cat=catalog(db)
const newSession=()=>createPractice(createSampler(cat,randomSeed(204),firstRound))
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-7,x+' != '+y)
const word=({s})=>s.words[s.line].text
test('首次預覽、模式切換與隨機預覽不會消耗第一輪',()=>{
  const p=newSession()
  assert.equal(p.s.bpm,90)
  assert.equal(p.s.bars,1)
  assert.equal(p.s.mode,'single')
  assert.equal(word(p),'夜唱')
  p.set('mode','double')
  assert.equal(word(p),'開麥')
  assert.equal(p.upcoming().text,'不用彩排')
  p.set('mode','single')
  assert.equal(word(p),'夜唱')
  p.shuffle()
  const first=word(p)
  p.play(124)
  assert.equal(word(p),first)
  assert.equal(p.s.round,1)
})
test('兩種押韻 × 三種速度 × 三種間隔，末拍整拍保留，新小節才換詞',()=>{
  for(const mode of ['single','double'])for(const bpm of [75,90,110])for(const bars of [1,2,4]){
    const p=newSession(),start=5.42,step=60/bpm
    p.set('mode',mode);p.set('bars',bars);p.set('bpm',bpm)
    p.play(start)
    for(let i=0;i<4;i++){
      const end=start+(i+1)*bars*4*step
      p.advance(end-step)
      assert.equal(word(p),firstRound[mode][i])
      assert.equal(p.s.beat,3)
      assert.equal(p.s.bar,bars-1)
      const next=p.upcoming().id
      p.advance(end-.0001)
      assert.equal(word(p),firstRound[mode][i])
      p.advance(end)
      assert.equal(p.s.words[p.s.line].id,next)
      assert.equal(p.s.beat,0)
      assert.equal(p.s.bar,0)
    }
    assert.equal(p.s.round,2)
    assert.equal(p.s.line,0)
    assert.equal(p.s.total,16*bars)
  }
})
test('換曲與變速競合時重算小節邊界，保留目前詞序',()=>{
  const p=newSession()
  p.play(0);p.advance(.3)
  p.set('bpm',105);p.set('track',2);p.set('bpm',110)
  const schedule=p.transitions()
  assert.equal(schedule.length,2)
  near(schedule[0].at,2/3)
  near(schedule[1].at,2/3+3*60/110)
  p.advance(schedule[0].at)
  assert.equal(p.s.bpm,110)
  assert.equal(p.s.track,0)
  p.advance(schedule[1].at)
  assert.equal(p.s.track,2)
  assert.equal(p.s.trackBeat,0)
  assert.equal(word(p),'不散場')
  p.advance(schedule[1].at+3.3*60/110)
  p.set('track',1);p.set('bpm',75);p.set('bars',4);p.set('mode','double')
  assert.equal(p.transitions().length,1)
  const boundary=p.transitions()[0]
  assert.equal(boundary.track,1)
  assert.equal(boundary.bpm,75)
  p.advance(boundary.at)
  assert.equal(p.s.mode,'single')
  assert.equal(word(p),'限動')
  assert.equal(p.s.bars,4)
  assert.equal(p.s.trackBeat,0)
  p.advance(boundary.at+31*60/75)
  assert.equal(word(p),'失控')
  assert.equal(p.upcoming().text,'開麥')
  p.advance(boundary.at+32*60/75)
  assert.equal(word(p),'開麥')
  assert.equal(p.s.mode,'double')
  assert.equal(p.s.total,40)
})
test('在半拍暫停一分鐘，續播只走剩餘半拍。多次切換以最後選擇為準',()=>{
  const p=newSession()
  p.play(0);p.pause(7/3)
  near(p.s.frozen,.5)
  p.advance(62)
  assert.equal(p.s.total,3)
  assert.equal(word(p),'夜唱')
  p.set('bars',4);p.set('bars',2)
  p.set('mode','double');p.set('mode','single')
  p.set('track',1);p.set('track',0)
  p.play(64)
  assert.deepEqual(p.transitions(),[])
  p.advance(64.333)
  assert.equal(word(p),'夜唱')
  p.advance(64+1/3)
  assert.equal(word(p),'不散場')
  p.advance(64+1/3+4*2/3)
  assert.equal(word(p),'不散場')
  assert.equal(p.s.bar,1)
  p.advance(64+1/3+8*2/3)
  assert.equal(word(p),'限動')
})
test('連續換曲、換模式 120 輪，跨輪也換韻，單雙押各 240 詞驗證滑動視窗',()=>{
  const p=newSession()
  p.play(0)
  let previous=null
  const histories={single:[],double:[]}
  for(let i=0;i<120;i++){
    const {mode,words}=p.s
    assert.notEqual(words[0].single,previous)
    previous=words[3].single
    assert.ok(canPair(db,mode,words[0],words[1])&&canPair(db,mode,words[2],words[3]))
    p.set('mode',i%2?'single':'double')
    for(const w of words){
      assert.equal(word(p),w.text)
      const h=histories[mode]
      assert.ok(!h.slice(-119).includes(w.id))
      h.push(w.id)
      p.set('track',(p.s.track+1)%3)
      const coming=p.upcoming()
      p.advance(p.s.next+3*60/90)
      assert.equal(word(p),coming.text)
    }
  }
  for(const h of Object.values(histories))assert.equal(h.length,240)
})
test('模擬前景 10 分鐘，畫面不等距更新仍對上音訊時鐘',()=>{
  for(const bpm of [75,90,110]){
    const p=newSession()
    p.set('bpm',bpm)
    p.play(0)
    for(let i=1;i<=3000;i++){
      const t=i/5
      p.advance(t)
      assert.equal(p.s.total,Math.floor(i*bpm/300))
    }
    assert.equal(p.s.total,bpm*10)
    near(p.s.start,600)
  }
})
test('內嵌音檔長度與循環點、取樣峰值、選曲來源及單檔啟動',()=>{
  const page=read('dist/index.html')
  const code=page.split('<script>')[1].split('</script>')[0]
  new Script(code)
  assert.ok(!page.includes('script src=')&&!page.includes('/*UI*/'))
  const tracks=JSON.parse(read('data/tracks.json'))
  assert.equal(tracks.filter(t=>t.url).length,3)
  for(const track of tracks){
    const wav=readFileSync(new URL('../dist/audio/'+track.id+'.wav',import.meta.url)).toString('base64')
    assert.ok(page.includes(wav))
    const {rate,samples}=unpackClip(wav,track)
    assert.equal(rate,48000)
    const peak=samples.reduce((m,x)=>Math.max(m,Math.abs(x)),0)
    assert.ok(peak>.1&&peak<.99)
    assert.ok(Math.abs(samples[0]-samples.at(-1))<.01)
    for(const bpm of [75,90,110])near(samples.length/rate/(bpm/track.bpm),240*track.bars/bpm)
    assert.throws(()=>unpackClip(wav.slice(0,500),track))
  }
})
test('查詞支援單字、非詞庫短語與多音字。錯誤查詢不傳回上一筆搭檔',()=>{
  const lookup=createLookup(cat,JSON.parse(read('data/reading-keys.json')),config)
  const original=lookup('不 用 彩 排','double')
  assert.ok(original.partners.some(w=>w.text==='開麥'))
  assert.equal(lookup('愛','double').mode,'single')
  assert.ok(lookup('行','single').alternatives.length>=2)
  assert.notEqual(lookup('行','single',1).w.single,lookup('行','single').w.single)
  assert.ok(!cat.byText.has('政大'))
  assert.ok(lookup('政大','double').partners.length>0)
  assert.equal(lookup('在政大！','double').w.double,'ㄥ+ㄚ')
  for(const query of ['', 'abc',' '])assert.ok(lookup(query,'single').error)
})
