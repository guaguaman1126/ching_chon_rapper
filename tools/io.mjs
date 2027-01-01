import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {resolve} from 'node:path'

const base=fileURLToPath(new URL('../', import.meta.url))
export const read=path=>readFileSync(resolve(base,path),'utf8').replace(/^\uFEFF/,'')
export function save(file,body){
  mkdirSync(resolve(base,'dist'),{recursive:true})
  writeFileSync(resolve(base,'dist',file),body)
}
export const config=JSON.parse(read('data/rules.json'))
export const attribution={
  publisher:'國家教育研究院',
  title:'TBCL 華語文詞表 2026 修訂版',
  url:'https://coct.naer.edu.tw/page.jsp?ID=41',
  license:'CC BY',
  changes:'部分詞及注音經篩選、切分、補音與分韻。另收自選詞。詳見詞條來源。'
}
