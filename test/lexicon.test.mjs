import {readFileSync as readTrackFile} from 'node:fs'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Script} from 'node:vm'
import {catalog,canPair,compile,diffPairs,finalOf,modes,pairId,parseTSV,randomSeed} from '../src/core.mjs'
import {createSampler} from '../src/review.mjs'
import {createPractice as makePractice} from '../src/session.mjs'
const trackList = JSON.parse(readTrackFile(new URL('../data/tracks.json', import.meta.url)))
const createPractice = (cat, random, bars) => makePractice(cat, random, bars, trackList)
import {db,config,rows,read,forGame} from '../tools/io.mjs'

const cat=catalog(db)
const word=name=>{const w=cat.byText.get(name);assert.ok(w,'缺詞 '+name);return w}
const subset=(...names)=>rows.filter(w=>names.includes(w.text))
const pair=(m,x,y)=>canPair(db,m,word(x),word(y))

test('詞庫數量、詞長、情境、穩定 ID 與來源',()=>{
  const n=rows.length
  assert.ok(n>=1000&&n<=2000)
  assert.equal(new Set(rows.map(w=>w.id)).size,n)
  assert.equal(new Set(rows.map(w=>w.text)).size,n)
  assert.ok(rows.filter(w=>w.length===2).length>n/2)
  for(const k of [3,4])assert.ok(rows.some(w=>w.length===k))
  for(const tag of ['饒舌','校園','社群','生活','口語','飲食','街景','情感'])assert.ok(rows.some(w=>w.tags.includes(tag)))
  for(const w of rows){
    assert.equal(w.zhuyin.length,w.length)
    assert.match(w.source,/^(自選|TBCL-\d+)$/)
    assert.ok(['試用','通過'].includes(w.status))
  }
})

test('保留完整注音，處理聲調、輕聲、單獨韻母和舌尖音',()=>{
  for(const [s,f] of Object.entries({'ㄧ':'ㄧ','ㄨˇ':'ㄨ','ㄩˊ':'ㄩ','ㄦˇ':'ㄦ','ㄕˋ':'舌尖後','˙ㄗ':'舌尖前','˙ㄉㄜ':'ㄜ','ㄋㄩˇ':'ㄩ','ㄨㄤˋ':'ㄨㄤ','ㄆㄞˊ':'ㄞ'}))assert.equal(finalOf(s),f)
  for(const s of ['','ㄚ˙','ㄆ','ㄙㄙ','ㄎㄞˊˋ','hui','˙ㄗˇ'])assert.throws(()=>finalOf(s))
  assert.equal(word('銀行').raw[1],'ㄤ')
  assert.equal(word('旅行').raw[1],'ㄧㄥ')
  assert.equal(word('音樂祭').zhuyin[1],'ㄩㄝˋ')
  assert.equal(word('重修').zhuyin[0],'ㄔㄨㄥˊ')
})

test('完整韻母雙押依序比兩音節，單押只比末音節',()=>{
  assert.ok(pair('single','夢想','冰箱'))
  assert.ok(!pair('single','夢想','瘋狂'))
  assert.ok(!pair('double','夢想','冰箱'))
  assert.ok(!pair('double','夢想','瘋狂'))
  assert.deepEqual(word('不用彩排').raw,['ㄨ','ㄩㄥ','ㄞ','ㄞ'])
  assert.equal(word('不用彩排').double,'ㄞ+ㄞ')
  assert.ok(pair('double','開麥','不用彩排'))
  assert.ok(pair('single','上台','不用彩排'))
  assert.ok(!pair('double','上台','不用彩排'))
  assert.ok(pair('single','夜唱','不散場'))
  assert.ok(!pair('double','夜唱','不散場'))
  for(const m of modes){
    assert.ok(!pair(m,'冰箱','冰箱'))
    assert.ok(!pair(m,'不用彩排','彩排'))
    assert.ok(!pair(m,'汽車','機車'))
  }
})

test('改分韻規則可雙向列出新增和移除的詞對，人工排除不分順序',()=>{
  const input=subset('夢想','冰箱','瘋狂','開麥','不用彩排')
  const wide=compile(input,JSON.parse(read('data/rules-v1.json'))),strict=compile(input,config)
  for(const mode of modes){
    const change=diffPairs(strict,wide,mode)
    assert.ok(change.added.includes(pairId('瘋狂','夢想')))
    assert.deepEqual(change.removed,[])
    assert.deepEqual(diffPairs(wide,strict,mode).removed,change.added)
    const blocked=compile(input,{...config,blockedPairs:[['不用彩排','開麥']]})
    assert.deepEqual(diffPairs(strict,blocked,mode),{added:[],removed:[pairId('開麥','不用彩排')]})
    const c=catalog(blocked)
    for(const name of ['開麥','不用彩排'])assert.deepEqual(c.partners(c.byText.get(name),mode),[])
  }
  assert.throws(()=>compile(input,{groups:{'甲':['ㄞ'],'乙':['ㄞ']}}),/重複/)
  assert.throws(()=>compile(input,{...config,blockedPairs:[['開麥','未知詞組']]}),/未知詞/)
})

test('表格可讀 BOM 與 CRLF，拒絕重複、缺欄、錯字數或錯音節',()=>{
  const head='\uFEFFid\t詞條\t注音\t標籤\t來源\t狀態\r\n'
  const row='w0001\t上台\tㄕㄤˋ ㄊㄞˊ\t口語、饒舌\t自選\t試用'
  const other='w0002\t開麥\tㄎㄞ ㄇㄞˋ\t饒舌\t自選\t通過'
  assert.deepEqual(parseTSV(head+row+'\r\n'+other)[0].tags,['口語','饒舌'])
  for(const bad of [row.replace('ㄕㄤˋ ',''),row.replace('台',''),row.replace('台','1'),row.replace('ㄊㄞˊ','x'),row.replace('試用','未知'),row.replace('\t自選','')])assert.throws(()=>parseTSV(head+bad))
  assert.throws(()=>parseTSV(head+row+'\n'+row.replace('0001','0002').replace('台','臺')),/重複/)
  assert.throws(()=>parseTSV(head+row+'\n'+other.replace('0002','0001')),/重複/)
  for(const status of ['待校','退回'])assert.equal(parseTSV(head+row.replace('試用',status).replace('ㄕㄤˋ ㄊㄞˊ','')).length,0)
  assert.throws(()=>parseTSV('title\n'+row),/表頭/)
})

test('試用詞不進正式版，無搭檔只退出對應模式，兩者都無才移除',()=>{
  const input=subset('開麥','不用彩排','上台','夢想','冰箱').map(w=>({...w,status:w.text==='冰箱'?'試用':'通過'}))
  const ready=forGame(input,config),c=catalog(ready)
  assert.deepEqual(ready.words.map(w=>w.text).sort(),['開麥','不用彩排','上台'].sort())
  assert.equal(c.partners(c.byText.get('上台'),'single').length,2)
  assert.deepEqual(c.partners(c.byText.get('上台'),'double'),[])
  assert.equal(ready.indexes.double['ㄤ+ㄞ'],undefined)
  assert.ok(ready.words.every(w=>w.status==='通過'))
})

test('全詞庫至少一種模式可用，兩份索引與缺詞及詞對統計一致',()=>{
  const report=JSON.parse(read('dist/summary.json'))
  assert.equal(report.total,db.words.length)
  for(const w of db.words)assert.ok(modes.some(m=>cat.partners(w,m).length),w.text)
  for(const mode of modes){
    const counts=db.words.map(w=>cat.partners(w,mode).length)
    const idx=Object.values(db.indexes[mode]).flat()
    assert.equal(new Set(idx).size,idx.length)
    assert.equal(idx.length,counts.filter(Boolean).length)
    assert.equal(report[mode].playable,idx.length)
    assert.equal(report[mode].onlyOnePartner,counts.filter(n=>n===1).length)
    assert.equal(report[mode].pairs,counts.reduce((a,b)=>a+b,0)/2)
    assert.deepEqual(report[mode].missing,db.words.filter((_,i)=>!counts[i]).map(w=>w.text))
  }
})

test('預覽不消耗詞，切回來仍保留預排組合。無法換末韻時明確報錯',()=>{
  const sampler=createSampler(cat,randomSeed(777))
  const first=sampler.peek('double')
  sampler.peek('double').pop()
  sampler.round('single')
  assert.deepEqual(first,sampler.peek('double'))
  assert.deepEqual(first,sampler.round('double'))
  assert.throws(()=>sampler.round('other'),/未知模式/)
  const tiny=catalog(compile(subset('夢想','冰箱','瘋狂'),config))
  assert.throws(()=>createSampler(tiny).round('double'),/末韻不足/)
})

test('100 組種子 × 雙模式各 60 輪，交替切換，共 12,000 輪 AABB，每模式連續 120 詞不重複',()=>{
  let rounds=0,short=0
  for(let seed=1;seed<=100;seed++){
    const sampler=createSampler(cat,randomSeed(seed)),last={single:new Map(),double:new Map()}
    for(let r=0;r<60;r++)for(const mode of modes){
      const four=sampler.round(mode)
      assert.equal(four.length,4)
      assert.ok(canPair(db,mode,four[0],four[1]))
      assert.ok(canPair(db,mode,four[2],four[3]))
      assert.notEqual(four[1].single,four[2].single)
      for(const [i,w] of four.entries()){
        const pos=r*4+i
        assert.ok(pos-(last[mode].get(w.id)??-Infinity)>=120,[seed,mode,pos,w.text].join(' '))
        last[mode].set(w.id,pos)
        if(w.length===2)short++
      }
      rounds++
    }
  }
  assert.equal(rounds,12000)
  assert.ok(short>rounds*2&&short<rounds*4)
})

test('優先試唸表能追溯缺伴、輕聲和舌尖音，示例可實際配對',()=>{
  const entries=read('dist/review-priority.tsv').trim().split(/\r?\n/).slice(1).map(line=>line.split('\t'))
  const ids=new Set(entries.map(row=>row[0]))
  assert.equal(ids.size,JSON.parse(read('dist/summary.json')).priority)
  for(const w of db.words)if(w.zhuyin.some(s=>s.startsWith('˙'))||w.raw.some(f=>f.startsWith('舌尖'))||modes.some(m=>cat.partners(w,m).length<2))assert.ok(ids.has(w.id))
  for(const row of entries){
    assert.ok(row[13])
    for(const t of row[14].split('、').filter(Boolean))assert.ok(pair('double',row[1],t))
  }
})

test('固定種子報表逐詞比對 120 組無限練習，詞序、模式、組長與韻腳一致',()=>{
  const lines=read('dist/rounds.tsv').trimEnd().split(/\r?\n/)
  assert.equal(lines[0],'組別\t詞序\t模式\t組長\t詞彙\t韻腳')
  const p=createPractice(cat,randomSeed(20261214),Infinity)
  p.play(0)
  p.advance(4*60/p.s.bpm)
  let row=1,previous=null
  for(let i=1;i<=120;i++){
    const {words,mode,rhymeKey}=p.s
    assert.equal(p.s.group,i-1)
    assert.notEqual(words[0].single,previous)
    previous=words[0].single
    for(const [j,w] of words.entries()){
      assert.equal(lines[row++],[i,j+1,mode==='single'?'單押':'雙押',words.length,w.text,rhymeKey].join('\t'))
      assert.equal(w[mode],rhymeKey)
      if(j%2)assert.ok(canPair(db,mode,words[j-1],w))
      p.advance(p.s.next+3*60/p.s.bpm)
    }
  }
  assert.equal(row,lines.length)
})

test('交付的 JSON、試讀頁、來源署名與 8 輪精選表一致',()=>{
  const data=JSON.parse(read('dist/lexicon.json'))
  assert.deepEqual(data,db)
  assert.equal(data.attribution.publisher,'國家教育研究院')
  const html=read('dist/review.html')
  assert.ok(!html.includes('/*DATA*/')&&!html.includes('/*CORE*/'))
  assert.ok(html.includes(JSON.stringify(db).replaceAll('<','\\u003c')))
  assert.ok(html.includes('CC BY'))
  new Script(html.split('<script>')[1].split('</script>')[0])
  assert.ok(!read('dist/index.html').includes('createSampler'))
  const trials=read('data/trials.tsv').trim().split(/\r?\n/).slice(1)
  assert.equal(trials.length,8)
  for(const line of trials){
    const [mode,,a,b,c,d,ka,kb]=line.split('\t'),m=mode==='單押'?'single':'double'
    assert.ok(pair(m,a,b)&&pair(m,c,d))
    assert.equal(word(a)[m],ka)
    assert.equal(word(c)[m],kb)
    assert.notEqual(word(a).single,word(c).single)
  }
})
