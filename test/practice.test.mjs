import {readFileSync as readTrackFile} from 'node:fs'
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readFileSync} from 'node:fs'
import {Script} from 'node:vm'
import {db,config,read} from '../tools/io.mjs'
import {catalog,randomSeed,canPair,compile} from '../src/core.mjs'
import {createPractice as makePractice} from '../src/session.mjs'
const trackList = JSON.parse(readTrackFile(new URL('../data/tracks.json', import.meta.url)))
const createPractice = (cat, random, bars) => makePractice(cat, random, bars, trackList)
import {createRhymeDeck,themeWords,DOUBLE_PROBABILITY} from '../src/rhymes.mjs'
import {LoopPlayer,unpackClip,clipGrid,clipOffset} from '../src/audio.mjs'
import {createLookup} from '../src/lookup.mjs'

const cat = catalog(db)
const newSession = bars => createPractice(cat, randomSeed(204), bars)
// Existing beat timelines start at the first practice bar.
function startOnFirstBar(p, at = 0) {
  p.play(at - 4 * 60 / p.s.bpm)
  p.advance(at)
}
const near = (x, y) => assert.ok(Math.abs(x-y)<1e-7, x+' != '+y)
const word = ({s}) => s.words[s.line].text
const visible = ({s}) => s.rows.map(row => row.word.text)
const tiny = (...names) => catalog(compile(db.words.filter(w => names.includes(w.text)), config))

test('首組單押按等寬區間抽 2、4 句，預覽可重讀，開場與播放一致', () => {
  for (const [value, count] of [[0,2],[1/3,2],[.4999,2],[.5,4],[2/3,4],[.999,4]]) {
    // First draw chooses single rhyme, second draw chooses its length.
    let draw = 0
    const session = createPractice(cat, () => draw++ === 1 ? value : .75)
    assert.equal(session.s.bpm, 90)
    assert.equal(session.s.mode, 'single')
    assert.equal(session.s.words.length, count)
    const rows = visible(session)
    assert.deepEqual(rows.slice(0,count), session.s.words.map(w => w.text))
    session.play(124)
    assert.equal(word(session), rows[0])
  }
  let calls = 0
  const deck = createRhymeDeck(cat, {random: () => { calls++; return .2 }})
  const first = deck.peek()
  assert.equal(first.mode, 'double')
  assert.equal(first.rhymeKey, first[0].double)
  const before = calls
  const copy = deck.peek()
  copy.pop()
  copy.mode = 'single'
  copy.rhymeKey = ''
  assert.deepEqual(deck.next(), first)
  assert.equal(calls, before)
})

test('開場依抽中模式驗證，機率可調整，單雙押都能連續出現', () => {
  assert.equal(DOUBLE_PROBABILITY, .5)
  for (const [probability, value, mode] of [[.5,.499,'double'],[.5,.5,'single'],[.8,.7,'double'],[.1,.2,'single']]) {
    const deck = createRhymeDeck(cat, {random: () => value, doubleProbability: probability})
    let previous = null
    for (let i = 0; i < 2; i++) {
      const group = deck.next()
      assert.equal(group.mode, mode)
      assert.equal(group.rhymeKey, group[0][mode])
      assert.notEqual(group[0].single, previous)
      previous = group[0].single
      if (mode === 'double') assert.equal(group.length, 2)
      for (let j = 0; j < group.length; j += 2) assert.ok(canPair(db, mode, group[j], group[j+1]))
    }
  }
  for (const doubleProbability of [-.01,1.01,NaN]) {
    assert.throws(() => createRhymeDeck(cat, {doubleProbability}), /機率/)
  }
})

test('開場使用一般抽詞，1000 個種子無固定首詞', () => {
  const counts = new Map()
  for (let seed = 1; seed <= 1000; seed++) {
    const p = createPractice(cat, randomSeed(seed))
    const first = word(p)
    counts.set(first, (counts.get(first) ?? 0) + 1)
  }
  assert.ok(counts.size > 100)
  assert.ok(Math.max(...counts.values()) < 100)
  console.log('開場統計', {distinct: counts.size, night: counts.get('夜唱') ?? 0, max: Math.max(...counts.values())})
})

test('連抽 1,500 組單押，兩種長度均衡，整組同韻、相鄰換韻，每對合法，連續 120 詞不重複', () => {
  const deck = createRhymeDeck(cat, {random: randomSeed(745), doubleProbability: 0})
  const counts = {2:0,4:0}
  const history = []
  let last = null
  for (let i = 0; i < 1500; i++) {
    const group = deck.next()
    assert.equal(group.mode, 'single')
    assert.ok([2,4].includes(group.length))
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
  for (const count of Object.values(counts)) assert.ok(Math.abs(count / 1500 - .5) < .05)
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

test('雙押不足時改用單押，主題、共用歷史、末韻與封鎖規則同時有效', () => {
  const small = tiny('夜唱','不散場','開麥','彩排','不用彩排','結帳','下班','吃大餐')
  const deck = createRhymeDeck(small, {
    doubleProbability: 1, themes: ['diva']
  })
  const first = deck.next()
  assert.equal(first.mode, 'double')
  assert.ok(canPair(small.db, 'double', ...first))
  assert.equal(first[0].single, 'ㄞ')
  const second = deck.next()
  assert.equal(second.mode, 'single')
  assert.deepEqual(new Set(second.map(w => w.text)), new Set(['夜唱','不散場']))
  assert.throws(() => deck.next(), /末韻不足/)
  const restricted = compile(tiny('開麥','彩排','下班','吃大餐').db.words,
    {...config,blockedPairs:[['開麥','彩排']]})
  const fallback = createRhymeDeck(catalog(restricted), {doubleProbability: 1}).next()
  assert.equal(fallback.mode, 'single')
  assert.equal(fallback.rhymeKey, 'ㄢ')
})

test('單雙押之間也要換末韻，兩個雙押鍵即使第一字不同也不能連押同一末韻', () => {
  const small = tiny('開麥','彩排','後台','走拍','夜唱','結帳')
  for (const [first, second] of [['single','double'], ['double','single'], ['double','double'], ['single','single']]) {
    let mode = first
    const deck = createRhymeDeck(small, {random: () => mode === 'double' ? 0 : .5})
    const a = deck.next()
    mode = second
    const b = deck.next()
    assert.equal(a.mode, first)
    assert.equal(a.rhymeKey, a[0][first])
    assert.equal(b.mode, second)
    assert.notEqual(b[0].single, a[0].single)
  }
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
        assert.ok([2,4].includes(group.length))
        if (group.mode === 'double') assert.equal(group.length, 2)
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

test('同末韻三對必須拆組，不能先用掉唯一的換韻機會', () => {
  const same = ['夜唱','全場','散場','登場','開唱','追上']
  assert.throws(() => createRhymeDeck(tiny(...same), {limit: 6}).next(), /末韻不足/)
  const separator = ['下班','吃大餐']
  const deck = createRhymeDeck(tiny(...same, ...separator), {
    limit: 8, random: () => 0, doubleProbability: 0
  })
  const groups = [deck.next(), deck.next(), deck.next()]
  assert.deepEqual(groups.map(g => g.rhymeKey), ['ㄤ','ㄢ','ㄤ'])
  assert.deepEqual(groups.map(g => g.length), [2,2,4])
  assert.equal(deck.next(), null)
})

test('固定關卡拒絕會耗盡稀有末字的雙押，封鎖配對有其他解時能重配', () => {
  // Taking 開麥／彩排 leaves two 台 suffixes. A six-word level needs both ㄞ pairs.
  const small = tiny('開麥','彩排','上台','下台','下班','吃大餐')
  const restricted = compile(tiny('開麥','彩排','上台','再來').db.words,
    {...config,blockedPairs:[['上台','再來']]})
  for (let seed = 0; seed < 30; seed++) {
    const deck = createRhymeDeck(small, {
      limit: 6, random: randomSeed(seed), doubleProbability: 1
    })
    const groups = []
    while (deck.peek()) {
      const group = deck.next()
      assert.equal(group.mode, 'single')
      assert.notEqual(group.rhymeKey, groups.at(-1)?.rhymeKey)
      for (let j = 0; j < group.length; j += 2) {
        assert.ok(canPair(small.db, 'single', group[j], group[j+1]))
      }
      groups.push(group)
    }
    assert.equal(groups.flat().length, 6)
    assert.deepEqual(new Set(groups.flat()), new Set(small.db.words))
    assert.equal(deck.next(), null)
    const four = createRhymeDeck(catalog(restricted), {limit: 4, random: randomSeed(seed)}).next()
    assert.equal(four.length, 4)
    assert.equal(four.mode, 'single')
    assert.ok(canPair(restricted, 'single', four[0], four[1]))
    assert.ok(canPair(restricted, 'single', four[2], four[3]))
  }
})

test('固定題數混合出題，預覽與實際出詞一致，只取剩餘題數可完成的組長', () => {
  const modes = new Set()
  for (const limit of [8,16,20,32,48,120]) {
    const deck = createRhymeDeck(cat, {limit, random: randomSeed(limit)})
    const ids = new Set()
    let last = null
    while (ids.size < limit) {
      const preview = deck.peek()
      const group = deck.next()
      assert.deepEqual(group, preview)
      modes.add(group.mode)
      assert.ok(group.mode === 'double' ? group.length === 2 : [2,4].includes(group.length))
      assert.notEqual(group[0].single, last)
      last = group[0].single
      for (const [j, w] of group.entries()) {
        assert.equal(w[group.mode], group.rhymeKey)
        if (j % 2) assert.ok(canPair(db, group.mode, group[j-1], w))
        assert.ok(!ids.has(w.id))
        ids.add(w.id)
      }
    }
    assert.equal(ids.size, limit)
    assert.equal(deck.peek(), null)
    assert.equal(deck.next(), null)
  }
  assert.deepEqual(modes, new Set(['single', 'double']))
})

test('四拍預備不消耗小節或詞，暫停、調速後仍在倒數結束時開始', () => {
  const p = newSession(), {s} = p
  const preview = s.rows
  p.play(0)
  const click = JSON.parse(read('data/tracks.json')).findIndex(t => t.id === 'click')
  assert.equal(s.audioTrack,click)
  near(p.transitions()[0].at,4*60/90)
  near(p.endTime(),68*60/90)
  for (const n of [4,3,2,1]) {
    assert.equal(s.countIn,n)
    assert.equal(s.total,0)
    assert.equal(s.rows,preview)
    if (n === 3) {
      p.pause(s.start+30/90)
      p.set('bpm',100)
      assert.throws(() => p.set('track',2), /換曲/)
      p.play(10)
      assert.equal(s.countIn,3)
      near(s.next,10+30/90)
      const [tempo, song] = p.transitions()
      assert.equal(tempo.track,click)
      assert.equal(song.track,0)
      near(song.at,s.next+2*60/100)
      near(p.endTime(),song.at+64*60/100)
    }
    p.advance(s.next)
  }
  assert.deepEqual([s.countIn,s.bar,s.total,s.beat,s.trackBeat,s.audioTrack],[0,1,0,0,0,0])
  assert.equal(word(p),preview[0].word.text)
  p.advance(p.endTime())
  assert.equal(s.total,64)
  p.play(100)
  assert.equal(s.countIn,4)
})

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

test('8、16、32 小節各主題組合逐拍驗收，最後一小節到達底列便固定四列，不超抽', () => {
  const topics = ['default','meme','diva','kids']
  for (const limit of [8,16,32]) {
    for (let mask=1; mask<16; mask++) {
      const rng = randomSeed(limit*100 + mask)
      let draws = 0
      const p = createPractice(cat, () => { draws++; return rng() })
      const {s} = p
      p.set('bars',limit)
      p.setThemes(topics.filter((_,i) => mask & (1<<i)))
      p.set('bpm',[70,90,110][mask%3])
      const start = 10, step = 60/s.bpm, end = start + limit*4*step
      startOnFirstBar(p,start)
      near(p.endTime(),end)
      let lastPairDraws, lastWord
      const seen = new Set()
      for (let i=0; i<limit; i++) {
        const first = Math.min(i - i%2 + 1,limit-3)
        const numbers = [first,first+1,first+2,first+3]
        const rows = s.rows
        assert.deepEqual(rows.map(r => r.number),numbers)
        assert.equal(s.bar,i+1)
        assert.equal(rows[s.bar-first].word,s.words[s.line])
        assert.equal(rows[s.bar-first].mode,s.mode)
        assert.ok(s.words.length + i - s.line <= limit)
        assert.ok(!seen.has(word(p)))
        seen.add(word(p))
        if (i === limit-4) lastPairDraws = draws
        lastWord = word(p)
        for (let beat=0; beat<4; beat++) {
          p.advance(start + (i*4+beat+1)*step - .0001)
          assert.equal(s.status,'running')
          assert.equal(s.total,i*4+beat)
          assert.equal(s.beat,beat)
          assert.equal(s.rows,rows)
          assert.equal(word(p),lastWord)
        }
        p.advance(start + (i+1)*4*step)
        if (i>=limit-4) assert.equal(s.rows,rows)
        else if (i%2) assert.deepEqual(s.rows.slice(0,2),rows.slice(2))
      }
      assert.equal(s.status,'finished')
      near(s.start,end)
      assert.equal(s.next,Infinity)
      assert.deepEqual(p.transitions(),[])
      p.advance(end+1000)
      p.pause(end+1000)
      assert.equal(s.status,'finished')
      assert.equal(s.total,limit*4)
      assert.equal(s.bar,limit)
      assert.equal(word(p),lastWord)
      assert.equal(draws,lastPairDraws)
      assert.deepEqual(s.rows.map(r=>r.number),[limit-3,limit-2,limit-1,limit])
    }
  }
})

test('最後一小節調速、鎖定換曲、暫停及延遲更新都不排入下一小節', () => {
  const p = newSession(), {s} = p
  startOnFirstBar(p)
  p.advance(60*60/90)
  assert.equal(s.bar,16)
  assert.throws(() => p.set('track',2), /換曲/)
  p.set('bpm',110)
  const deadline = s.next + 3*60/110
  near(p.endTime(),deadline)
  assert.deepEqual(p.transitions(),[{at:s.next,track:0,bpm:110,offset:61}])
  p.pause(deadline - .5*60/110)
  assert.equal(s.total,63)
  near(s.frozen,.5)
  const last = word(p)
  p.set('bpm',75)
  p.play(80)
  assert.deepEqual(p.transitions(),[])
  near(p.endTime(),80+.5*60/110)
  p.pause(p.endTime())
  assert.equal(s.status,'finished')
  assert.equal(s.total,64)
  assert.equal(s.track,0)
  assert.equal(word(p),last)
  const deckWords = s.words
  p.play(100)
  assert.notEqual(s.words,deckWords)
  assert.deepEqual([s.bar,s.line,s.group,s.total,s.beat,s.trackBeat,s.frozen],[1,0,0,0,0,0,0])
  assert.deepEqual(s.rows.map(r=>r.number),[1,2,3,4])
  assert.deepEqual([s.bpm,s.track,s.bars],[75,0,16])
  p.advance(1000)
  assert.equal(s.status,'finished')
  assert.equal(s.total,64)
  p.set('bars',32)
  assert.deepEqual([s.status,s.bars,s.bar,s.total],['idle',32,1,0])
})

test('無限循環可跨過 32 小節，手動結束後從第 1 小節重建預覽和抽詞歷史', () => {
  const p = createPractice(cat,()=>.99)
  p.set('bars',Infinity)
  startOnFirstBar(p)
  assert.equal(p.endTime(),Infinity)
  p.advance(400*60/90)
  assert.deepEqual([p.s.status,p.s.bar,p.s.total],['running',101,400])
  assert.deepEqual(p.s.rows.map(r=>r.number),[101,102,103,104])
  p.pause(p.s.start+.1)
  p.reset()
  assert.deepEqual([p.s.status,p.s.bar,p.s.total,p.s.frozen],['idle',1,0,0])
  assert.equal(p.s.bars,Infinity)
  assert.deepEqual(p.s.rows.map(r=>r.number),[1,2,3,4])
  assert.deepEqual(visible(p).slice(0,2),p.s.words.slice(0,2).map(w=>w.text))
  p.set('bars',8)
  p.play(400)
  p.advance(500)
  assert.equal(p.s.total,32)
})

test('音訊依最後一拍排程停止，調速會更新停止時間，無限模式不排終點', () => {
  const player = new LoopPlayer([])
  const stops = [], fades = []
  const gain = {cancelScheduledValues(){},setValueAtTime(){},linearRampToValueAtTime(v,t){fades.push([v,t])}}
  player.ctx = {currentTime:0}
  player.voices = [{at:0,gain,src:{stop:t=>stops.push(t)}}]
  const p = newSession()
  startOnFirstBar(p)
  player.plan(p.transitions(),0,p.endTime())
  near(stops[0],64*60/90)
  p.set('bpm',75)
  player.load = () => {}
  player.start = change => player.voices.push({...change,gain,src:{stop:t=>stops.push(t)}})
  player.plan(p.transitions(),.1,p.endTime())
  assert.deepEqual(stops.slice(1),[p.endTime(),p.endTime()])
  assert.deepEqual(fades.at(-1),[0,p.endTime()])
  player.ctx.currentTime = p.endTime()+1
  player.halt()
  assert.equal(stops.length,3)
  assert.equal(player.voices.length,0)
  player.start({at:60})
  player.plan([],60,Infinity)
  assert.equal(stops.length,3)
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

test('四句跨組捲動維持組別與編號，切換主題到下一組生效', () => {
  const p = createPractice(cat, () => .99)
  const labels = () => p.s.rows.map(r => [r.group, r.number])
  assert.deepEqual(labels(), [[0,1],[0,2],[0,3],[0,4]])
  startOnFirstBar(p)
  p.advance(8*60/90)
  assert.deepEqual(labels(), [[0,3],[0,4],[1,5],[1,6]])
  const previous = p.s.words
  p.setThemes(['kids'])
  assert.deepEqual(p.s.words, previous)
  const preview = visible(p).slice(2)
  p.advance(16*60/90)
  assert.deepEqual(visible(p).slice(0,2), preview)
  assert.deepEqual(labels(), [[1,5],[1,6],[1,7],[1,8]])
  p.advance(24*60/90)
  assert.deepEqual(labels(), [[1,7],[1,8],[2,9],[2,10]])
  const kids = new Set(themeWords(cat, ['kids']))
  assert.ok(p.s.words.every(w => kids.has(w)))
  assert.notEqual(p.s.words[0].single, previous[0].single)
  assert.throws(() => p.setThemes([]), /至少/)
  assert.throws(() => p.set('mode','double'), /無效/)
  assert.throws(() => p.set('bars',4), /無效/)
})

test('預覽各列使用所屬組的模式與韻腳，暫停和跨組後仍與預告相同', () => {
  const p = newSession(Infinity)
  const {s} = p
  const transitions = new Set()
  startOnFirstBar(p)
  for (let i = 0; i < 100; i++) {
    const preview = s.rows.slice(2)
    const mode = s.mode
    for (const row of s.rows) {
      assert.equal(row.rhymeKey, row.word[row.mode])
      if (row.group === s.group) assert.equal(row.mode, s.mode)
    }
    const pauseAt = s.next + 6.5 * 60 / s.bpm
    p.pause(pauseAt)
    near(s.frozen, .5)
    assert.equal(s.mode, mode)
    assert.deepEqual(s.rows.slice(2), preview)
    p.play(pauseAt + 10)
    p.advance(s.next)
    assert.deepEqual(s.rows.slice(0,2), preview)
    assert.equal(s.mode, preview[0].mode)
    assert.equal(s.rhymeKey, preview[0].rhymeKey)
    if (s.line === 0) transitions.add(mode + '-' + s.mode)
  }
  assert.deepEqual(transitions, new Set(['single-single','single-double','double-single','double-double']))
})

test('15 種非空主題組合各跑 1,000 組，兩模式共用歷史、末韻限制與主題聯集', () => {
  const themes = ['default','meme','diva','kids']
  const groups = {single: 0, double: 0}
  const words = {single: 0, double: 0}
  const lengths = {2: 0, 4: 0}
  for (let mask = 1; mask < 16; mask++) {
    const names = themes.filter((_,i) => mask & (1<<i))
    const allowed = new Set(names.flatMap(name => themeWords(cat,[name])))
    const p = createPractice(cat,randomSeed(mask),Infinity)
    p.setThemes(names)
    startOnFirstBar(p)
    const lastSeen = new Map()
    let last = null, position = 0, doubles = 0
    for (let i = 0; i < 1000; i++) {
      const {mode, rhymeKey, words: group} = p.s
      assert.equal(p.s.group, i)
      assert.equal(p.s.line, 0)
      assert.notEqual(group[0].single, last)
      last = group[0].single
      if (mode === 'double') {
        assert.equal(group.length, 2)
        doubles++
      } else {
        assert.equal(mode, 'single')
        assert.ok([2,4].includes(group.length))
        lengths[group.length]++
      }
      groups[mode]++
      words[mode] += group.length
      for (const [j,w] of group.entries()) {
        assert.equal(word(p), w.text)
        assert.equal(w[mode], rhymeKey)
        assert.equal(w.single, last)
        assert.equal(p.s.mode, mode)
        if (j % 2) assert.ok(canPair(db, mode, group[j-1], w))
        assert.ok(allowed.has(w))
        assert.ok(position - (lastSeen.get(w.id) ?? -Infinity) >= 120)
        lastSeen.set(w.id, position)
        position++
        p.advance(p.s.next + 3 * 60 / p.s.bpm)
        assert.equal(p.s.total, position * 4)
      }
    }
    assert.ok(doubles > 400 && doubles < 600, names.join(',') + ' 雙押組數 ' + doubles)
  }
  assert.ok(Math.abs(groups.double / 15000 - DOUBLE_PROBABILITY) < .02)
  for (const count of Object.values(lengths)) assert.ok(Math.abs(count / groups.single - .5) < .03)
  console.log('混合出題統計', {groups, words, lengths})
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
  const [change] = p.transitions()
  assert.equal(change.track,i)
  assert.equal(change.bpm,110)
  assert.throws(() => p.set('track',0))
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
  assert.match(ui,/\$\('minus'\)\.hidden = \$\('plus'\)\.hidden = s\.tempoLocked/)
  assert.match(ui,/function bpm\(value\) \{\s*if \(s\.tempoLocked\) return/)
  assert.match(css,/\.speed\[data-locked="true"\]/)
  assert.match(css,/\.board\[data-interlude="true"\] #word/)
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

test('全螢幕僅在支援時顯示，切換、系統退出與拒絕請求皆維持正確狀態', async () => {
  const ui = read('src/ui.js')
  const start = ui.indexOf('function setupFullscreen() {')
  const end = ui.indexOf("const queue = make('div')", start)
  assert.ok(start >= 0 && end > start)
  const code = new Script(ui.slice(start, end))
  const page = read('dist/index.html')
  assert.match(page, /id="fullscreen"[^>]*aria-pressed="false"[^>]*hidden/)
  assert.match(ui, /e.target.matches\('input,select,#endPractice,#fullscreen,#volumeButton'\)/)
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
    assert.equal(button.icon, 'exit-fullscreen')
    await button.onclick()
    assert.equal(exits, 1)
    assert.equal(button['aria-pressed'], 'false')
    await button.onclick()
    doc.fullscreenElement = null; change()
    assert.equal(button.icon, 'fullscreen')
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

test('四種詞庫主題預設全選，初始抽詞與介面一致，重練保留手動選擇', () => {
  const themes = ['default','meme','diva','kids']
  const p = newSession()
  assert.deepEqual(p.s.themes, themes)
  const allowed = new Set(themeWords(cat, themes))
  assert.ok(p.s.rows.every(row => allowed.has(row.word)))
  const page = read('dist/index.html')
  assert.match(page, /<span id="themeTitle">已選 4 個主題<\/span>/)
  for (const name of themes) assert.ok(page.includes('type="checkbox" value="'+name+'" checked'))
  p.setThemes(['kids'])
  p.reset()
  assert.deepEqual(p.s.themes, ['kids'])
  const kids = new Set(themeWords(cat, ['kids']))
  assert.ok(p.s.rows.every(row => kids.has(row.word)))
  assert.throws(() => p.setThemes([]), /至少/)
})
