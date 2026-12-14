import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readFileSync} from 'node:fs'
import {Script} from 'node:vm'
import {db,config,read} from '../tools/io.mjs'
import {catalog,randomSeed,canPair,compile} from '../src/core.mjs'
import {createPractice} from '../src/session.mjs'
import {createRhymeDeck,themeWords} from '../src/rhymes.mjs'
import {unpackClip} from '../src/audio.mjs'
import {createLookup} from '../src/lookup.mjs'

const cat = catalog(db)
const newSession = () => createPractice(cat, randomSeed(204))
const near = (x, y) => assert.ok(Math.abs(x-y)<1e-7, x+' != '+y)
const word = ({s}) => s.words[s.line].text
const visible = ({s}) => s.rows.map(row => row.word.text)
const tiny = (...names) => catalog(compile(db.words.filter(w => names.includes(w.text)), config))

test('首組按等寬區間抽 2、4、6 句，預覽可重讀，開場與播放一致', () => {
  for (const [value, count] of [[0,2],[.333,2],[1/3,4],[.666,4],[2/3,6],[.999,6]]) {
    const session = createPractice(cat, () => value)
    assert.equal(session.s.bpm, 90)
    assert.equal(session.s.words.length, count)
    assert.deepEqual(visible(session).slice(0,2), ['夜唱','不散場'])
    if (count === 2) assert.deepEqual(visible(session).slice(2), ['限動','失控'])
    session.play(124)
    assert.equal(word(session), '夜唱')
  }
  let calls = 0
  const deck = createRhymeDeck(cat, {random: () => { calls++; return .5 }})
  const first = deck.peek()
  const before = calls
  deck.peek().pop()
  assert.deepEqual(deck.next(), first)
  assert.equal(calls, before)
})

test('連抽 1,500 組，三種長度均衡，整組同韻、相鄰換韻，每對合法，連續 120 詞不重複', () => {
  const deck = createRhymeDeck(cat, {random: randomSeed(745)})
  const counts = {2:0,4:0,6:0}
  const history = []
  let last = null
  for (let i = 0; i < 1500; i++) {
    const group = deck.next()
    assert.ok([2,4,6].includes(group.length))
    counts[group.length]++
    assert.notEqual(group[0].single, last)
    last = group[0].single
    group.forEach((w, j) => {
      assert.equal(w.single, last)
      assert.ok(!history.slice(-119).includes(w.id))
      history.push(w.id)
      if (j % 2) assert.ok(canPair(db, 'single', group[j-1], w))
    })
  }
  for (const count of Object.values(counts)) assert.ok(count > 420 && count < 580)
})

test('可配對數量限制組長，排除孤詞、相同末字與封鎖詞對', () => {
  const few = tiny('夜唱','限動','失控','開麥','彩排','不用彩排')
  const deck = createRhymeDeck(few, {random: () => .999})
  const drawn = [...deck.next(), ...deck.next()]
  assert.equal(drawn.length, 4)
  assert.equal(new Set(drawn.map(w => w.single)).size, 2)
  assert.ok(!drawn.some(w => w.text === '夜唱'))
  const four = tiny('開麥','彩排','上台','再來','夜唱')
  assert.equal(createRhymeDeck(four, {random: () => .999}).next().length, 4)
  const blocked = compile(few.db.words, {...config,blockedPairs:[['失控','限動']]})
  const only = createRhymeDeck(catalog(blocked))
  assert.equal(only.next()[0].single, 'ㄞ')
  assert.throws(() => only.next(), /末韻不足/)
})

test('固定題數精準收尾，預留其他韻腳做間隔，無解或奇數明確回報', () => {
  const small = tiny('夜唱','全場','散場','登場','開唱','追上','下班','吃大餐')
  for (const limit of [0,2,4,6,8]) {
    for (let seed = 1; seed <= 30; seed++) {
      const deck = createRhymeDeck(small, {limit,random:randomSeed(seed)})
      const used = new Set()
      let last = null
      while (used.size < limit) {
        const group = deck.next()
        assert.ok([2,4,6].includes(group.length))
        assert.notEqual(group[0].single, last)
        last = group[0].single
        for (const w of group) {
          assert.ok(!used.has(w.id))
          used.add(w.id)
        }
      }
      assert.equal(used.size, limit)
      assert.equal(deck.peek(), null)
      assert.equal(deck.next(), null)
    }
  }
  assert.throws(() => createRhymeDeck(small, {limit: 3}), /偶數/)
  assert.throws(() => createRhymeDeck(small, {limit: 12}).next(), /末韻不足/)
})

test('三種速度均在第 4 拍結束才換詞，第一句後保持四列，第二句後上移兩列', () => {
  for (const bpm of [75,90,110]) {
    const p = newSession(), start = 5.42, step = 60 / bpm
    p.set('bpm', bpm)
    p.play(start)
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

test('六句跨兩次捲動維持組別與編號，切換主題到下一組生效', () => {
  const p = createPractice(cat, () => .99)
  const labels = () => p.s.rows.map(r => [r.group, r.number])
  assert.deepEqual(labels(), [[0,1],[0,2],[0,3],[0,4]])
  p.play(0)
  p.advance(8*60/90)
  assert.deepEqual(labels(), [[0,3],[0,4],[0,5],[0,6]])
  p.advance(16*60/90)
  assert.deepEqual(labels(), [[0,5],[0,6],[1,1],[1,2]])
  const previous = p.s.words
  p.setThemes(['kids'])
  assert.deepEqual(p.s.words, previous)
  const preview = visible(p).slice(2)
  p.advance(24*60/90)
  assert.deepEqual(visible(p).slice(0,2), preview)
  const kids = new Set(themeWords(cat, ['kids']))
  assert.ok(p.s.words.every(w => kids.has(w)))
  assert.notEqual(p.s.words[0].single, previous[0].single)
  assert.throws(() => p.setThemes([]), /至少/)
  assert.throws(() => p.set('mode','double'), /無效/)
  assert.throws(() => p.set('bars',4), /無效/)
})

test('詞庫主題的 15 種非空組合均可持續出題，複選只用原詞庫聯集', () => {
  const themes = ['default','meme','diva','kids']
  for (let mask = 1; mask < 16; mask++) {
    const names = themes.filter((_,i) => mask & (1<<i))
    const allowed = new Set(names.flatMap(name => themeWords(cat,[name])))
    const p = createPractice(cat,randomSeed(mask))
    p.setThemes(names)
    p.play(0)
    const history = []
    for (let i = 0; i < 180; i++) {
      const w = p.s.words[p.s.line]
      assert.ok(allowed.has(w))
      assert.ok(!history.slice(-119).includes(w.id))
      history.push(w.id)
      p.advance((i+1)*4*60/90)
    }
  }
})

test('換曲與變速競合時重算小節邊界，保留目前詞序', () => {
  const p = newSession()
  const preview = visible(p)
  p.play(0)
  p.advance(.3)
  p.set('bpm',105)
  p.set('track',2)
  p.set('bpm',110)
  const schedule = p.transitions()
  assert.equal(schedule.length,2)
  near(schedule[0].at,2/3)
  near(schedule[1].at,2/3+3*60/110)
  p.advance(schedule[0].at)
  assert.equal(p.s.bpm,110)
  assert.equal(p.s.track,0)
  p.advance(schedule[1].at)
  assert.equal(p.s.track,2)
  assert.equal(p.s.trackBeat,0)
  assert.equal(word(p),preview[1])
  p.advance(schedule[1].at+3.3*60/110)
  p.set('track',1)
  p.set('bpm',75)
  assert.equal(p.transitions().length,1)
  const boundary = p.transitions()[0]
  assert.equal(boundary.track,1)
  assert.equal(boundary.bpm,75)
  p.advance(boundary.at)
  assert.equal(word(p),preview[2])
  assert.equal(p.s.trackBeat,0)
  p.advance(boundary.at+4*60/75)
  assert.equal(word(p),preview[3])
})

test('在半拍暫停一分鐘，續播只走剩餘半拍。多次切換以最後選擇為準', () => {
  const p = newSession()
  p.play(0)
  p.pause(7/3)
  near(p.s.frozen,.5)
  p.advance(62)
  assert.equal(p.s.total,3)
  assert.equal(word(p),'夜唱')
  p.set('track',1)
  p.set('track',0)
  p.play(64)
  assert.deepEqual(p.transitions(),[])
  p.advance(64.333)
  assert.equal(word(p),'夜唱')
  p.advance(64+1/3)
  assert.equal(word(p),'不散場')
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
  assert.equal(lookup('政大','double').partners.length,0)
  assert.ok(lookup('政大','single').partners.length>0)
  assert.equal(lookup('在政大！','double').w.double,'ㄥ+ㄚ')
  for(const query of ['', 'abc',' '])assert.ok(lookup(query,'single').error)
})
