import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {resolve} from 'node:path'
import {parseTSV,compile} from '../src/core.mjs'
const base=fileURLToPath(new URL('../', import.meta.url))
export const read=path=>readFileSync(resolve(base,path),'utf8').replace(/^\uFEFF/,'')
export function save(file,body){
  mkdirSync(resolve(base,'dist'),{recursive:true})
  writeFileSync(resolve(base,'dist',file),body)
}
export const table=(rows)=>'\uFEFF'+rows.map(row=>row.map(x=>{
  const v=String(x).replace(/[\t\r\n]/g,' ')
  return /^[=+@-]/.test(v)?"'"+v:v
}).join('\t')).join('\r\n')+'\r\n'
export const config=JSON.parse(read('data/rules.json'))
export const rows=parseTSV(read('data/words.tsv'))
export const attribution={
  publisher:'國家教育研究院',
  title:'TBCL 華語文詞表 2026 修訂版',
  url:'https://coct.naer.edu.tw/page.jsp?ID=41',
  license:'CC BY',
  changes:'部分詞及注音經篩選、切分、補音與分韻。另收自選詞。詳見詞條來源。'
}
export const db={...compile(rows,config),edition:'試讀',attribution}
export function forGame(input,settings){
  const approved=input.filter(w=>w.status==='通過')
  const allowed=new Set(approved.map(w=>w.text))
  const blockedPairs=(settings.blockedPairs??[]).filter(p=>p.every(w=>allowed.has(w)))
  const output=compile(approved,{...settings,blockedPairs})
  const usable=new Set(Object.values(output.indexes).flatMap(idx=>Object.values(idx).flat()))
  output.words=output.words.filter(w=>usable.has(w.id))
  const active=new Set(output.words.map(w=>w.text))
  output.blocked=output.blocked.filter(k=>k.split('|').every(w=>active.has(w)))
  return {...output,edition:'通過',attribution}
}

