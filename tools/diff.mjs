import {resolve} from 'node:path'
import {rows,config,read,table,save} from './io.mjs'
import {compile,diffPairs,modes} from '../src/core.mjs'
const [from,to]=process.argv.slice(2)
const load=p=>JSON.parse(read(resolve(p)))
const before=from?load(from):JSON.parse(read('data/rules-v1.json'))
const after=to?load(to):config
const a=compile(rows,before), b=compile(rows,after)
let output=[['模式','異動','詞一','詞二','原分組一','原分組二','新分組一','新分組二']]
const keys=(db,mode)=>new Map(db.words.map(w=>[w.text,w[mode]]))
for (const mode of modes){
  const delta=diffPairs(a,b,mode)
  const old=keys(a,mode), curr=keys(b,mode)
  console.log(mode,'新增',delta.added.length,'移除',delta.removed.length)
  for(const [state,ids] of Object.entries(delta))for(const id of ids){
    const [x,y]=id.split('|')
    output.push([mode==='single'?'單押':'雙押',state==='added'?'新增':'移除',x,y,old.get(x),old.get(y),curr.get(x),curr.get(y)])
  }
}
save('rule-changes.tsv',table(output))

