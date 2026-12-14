// Optional rebuild using tools/tbcl.py's local reference.json. A compact ending
// lookup for free text. These entries never enter the playable word list.
import {readFileSync,writeFileSync} from 'node:fs'
import {finalOf} from '../src/core.mjs'
import {attribution} from './io.mjs'
const ref=JSON.parse(readFileSync(process.argv[2],'utf8'))
const counts=new Map(), endings={}
for(const [term,variants] of Object.entries(ref)){
  const chars=[...term.replaceAll('臺','台')]
  for(const pronunciation of Object.keys(variants)){
    let raw
    try{raw=pronunciation.split(' ').map(finalOf)}catch{continue}
    chars.forEach((ch,i)=>{
      if(!counts.has(ch))counts.set(ch,new Map())
      const c=counts.get(ch),f=raw[i]
      c.set(f,(c.get(f)||0)+1)
    })
  }
}
const chars={}
for(const [ch,freq] of counts)chars[ch]=[...freq.keys()].sort((a,b)=>freq.get(b)-freq.get(a))
for(const [term,variants] of Object.entries(ref)){
  const word=term.replaceAll('臺','台'),last=[...word].slice(-2)
  if(last.length<2||!last.some(c=>chars[c]?.length>1))continue
  for(const pin of Object.keys(variants)){
    try{
      const raw=pin.split(' ').slice(-2).map(finalOf)
      if(raw.length===2)(endings[word]??=[]).push(raw)
    }catch{continue}
  }
}
writeFileSync(new URL('../data/reading-keys.json',import.meta.url),JSON.stringify({attribution,chars,endings}))
console.log(Object.keys(chars).length,'characters,',Object.keys(endings).length,'word readings')
