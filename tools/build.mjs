import {rows,config,db,read,save,table} from './io.mjs'

import {readFileSync,copyFileSync,mkdirSync} from 'node:fs'
import {catalog,compile,modes,randomSeed} from '../src/core.mjs'
import {createRhymeDeck,practiceDefaults} from '../src/rhymes.mjs'
const cat=catalog(db),strict=catalog(compile(rows,{...config,groups:{}}))
const tally=items=>items.reduce((acc,k)=>{acc[k]=(acc[k]||0)+1;return acc},Object.create(null))
const report={version:db.version,total:rows.length,lengths:tally(rows.map(w=>w.length)),sources:tally(rows.map(w=>w.source.startsWith('TBCL-')?'TBCL':w.source)),status:tally(rows.map(w=>w.status)),tags:tally(rows.flatMap(w=>w.tags))}
const counts=new Map(db.words.map(w=>[w.id,{}]))
for(const mode of modes){
  const n=db.words.map(w=>cat.partners(w,mode).length)
  const exact=strict.db.words.map(w=>strict.partners(w,mode).length)
  n.forEach((v,i)=>counts.get(db.words[i].id)[mode]=v)
  const sum=arr=>arr.reduce((a,b)=>a+b,0)
  report[mode]={groups:Object.keys(db.indexes[mode]).length,playable:n.filter(v=>v).length,
    pairs:sum(n)/2,exactPairs:sum(exact)/2,onlyOnePartner:n.filter(v=>v===1).length,
    missing:db.words.filter((_,i)=>!n[i]).map(w=>w.text)}
}
const inspect=db.words.map(w=>[w.id,w.text,w.zhuyin.join(' '),w.tags.join('、'),w.raw.join(' '),w.single,w.double,counts.get(w.id).single,counts.get(w.id).double,w.source,w.status,w.length,w.groups.join(' ')])
const head=['id','詞條','注音','標籤','完整韻母','單押鍵','雙押鍵','單押搭檔數','雙押搭檔數','來源','狀態','字數','逐音節韻組']
const priority=[]
for(const row of inspect){
  const w=cat.byId.get(row[0]),{single,double}=counts.get(w.id)
  const reasons=[]
  if(single<2)reasons.push('單押搭檔不足兩個')
  if(double<2)reasons.push('雙押搭檔不足兩個')
  if(w.zhuyin.some(s=>s.startsWith('˙')))reasons.push('含輕聲')
  if(w.raw.some(f=>f.startsWith('舌尖')))reasons.push('含舌尖音')
  if(reasons.length)priority.push([...row,reasons.join('、'),cat.partners(w,'double').slice(0,4).map(v=>v.text).join('、'),'',''])
}
priority.sort((a,b)=>a[8]-b[8]||a[7]-b[7])
report.priority=priority.length
const example=[['組別','詞序','模式','組長','詞彙','韻腳']]
const deck=createRhymeDeck(cat,{...practiceDefaults,random:randomSeed(20261214)})
for(let i=1;i<=120;i++){
  const group=deck.next()
  for(const [j,word] of group.entries()){
    example.push([i,j+1,group.mode==='single'?'單押':'雙押',group.length,word.text,group.rhymeKey])
  }
}
const dump=obj=>JSON.stringify(obj).replaceAll('<','\\u003c')
const inline=file=>read('src/'+file).replace(/^import .*$/gm,'').replace(/^export /gm,'')
const logo=read('src/logo.svg').trim()
const lookup='const readingKeys='+dump(JSON.parse(read('data/reading-keys.json')))+',ruleTable='+dump(config)+';\n'+inline('lookup.mjs')
const tracks=JSON.parse(read('data/tracks.json'))
mkdirSync(new URL('../dist/audio/',import.meta.url),{recursive:true})
const clips=tracks.map(track=>{
  const source=new URL('../data/'+track.file,import.meta.url)
  copyFileSync(source,new URL('../dist/audio/'+track.id+'.wav',import.meta.url))
  return readFileSync(source).toString('base64')
})
const practice=read('src/practice.html')
  .replace('<!--LOGO-->',()=>logo)
  .replace('/*CSS*/',()=>read('src/practice.css'))
  .replace('/*DATA*/',()=> 'const data='+dump(db)+', tracks='+dump(tracks)+', clips='+dump(clips)+';')
  .replace('/*CORE*/',()=>inline('core.mjs'))
  .replace('/*LOOKUP*/',()=>lookup)
  .replace('/*RHYMES*/',()=>inline('rhymes.mjs'))
  .replace('/*SESSION*/',()=>inline('session.mjs'))
  .replace('/*AUDIO*/',()=>inline('audio.mjs'))
  .replace('/*UI*/',()=>inline('ui.js'))
save('index.html',practice)
const page=read('src/review.html')
  .replace('<!--LOGO-->',()=>logo)
  .replace('/*DATA*/',()=> 'const data='+dump(db)+', stats='+dump(report)+';')
  .replace('/*LOOKUP*/',()=>lookup)
  .replace('/*CORE*/',()=>inline('core.mjs')+'\n'+inline('review.mjs'))
save('lexicon.json',JSON.stringify(db))
save('summary.json',JSON.stringify(report,null,2))
save('inspection.tsv',table([head,...inspect]))
save('review-priority.tsv',table([[...head,'優先原因','雙押示例','試唸意見','時間（秒）'],...priority]))
save('rounds.tsv',table(example))
save('review.html',page)
console.log(JSON.stringify(report,null,2))

