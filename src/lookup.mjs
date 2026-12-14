import {grouping} from './core.mjs'
// index the last one or two syllables without adding typed text to the deck
export function createLookup(cat,reader,config){
  const norm=s=>s.normalize('NFKC').replaceAll('臺','台')
  const group=grouping(config)
  const canon=new Map(cat.db.words.map(w=>[norm(w.text),w]))
  const chars=Object.assign({},reader.chars)
  for(const w of cat.db.words)[...norm(w.text)].forEach((ch,i)=>{
    if(!chars[ch])chars[ch]=[w.raw[i]]
    else if(!chars[ch].includes(w.raw[i]))chars[ch]=[...chars[ch],w.raw[i]]
  })
  return (input,mode,variant=0)=>{
    const text=norm(input).replace(/[\s，。「」！？、…,.!?]/gu,'')
    if(!text)return {error:'先輸入一個字或詞，例如「夢想」。'}
    if(!/^\p{Script=Han}+$/u.test(text))return {error:'請輸入中文字，例如「開麥」或「不用彩排」。'}
    const known=canon.get(text)
    const ending=[...text].slice(-2)
    const asked=mode
    if(ending.length===1)mode='single'
    const size=mode==='single'?1:2
    const missing=ending.slice(-size).filter(c=>!chars[c])
    if(missing.length)return {error:'還沒有「'+missing.join('、')+'」的讀音。請試試其他字。'}
    const suffix=ending.join('')
    const fixed=known||canon.get(suffix)
    const rawVariants=fixed?[fixed.raw]:(reader.endings[text]||reader.endings[suffix]||
      (size===1?chars[ending.at(-1)].map(b=>[b]):
        chars[ending[0]].flatMap(a=>chars[ending[1]].map(b=>[a,b]))))
    const candidates=new Map()
    for(const raw of rawVariants){
      const groups=raw.map(group), single=groups.at(-1),double=groups.slice(-2).join('+')
      const w=known||{text,single,double,raw,groups,zhuyin:[],tags:[]}
      if(!candidates.has(w[mode]))candidates.set(w[mode],w)
    }
    const alternatives=[...candidates.keys()],w=[...candidates.values()][variant]||[...candidates.values()][0]
    const partners=cat.partners(w,mode)
    const label=mode==='double'?'雙押':'單押'
    const note=asked!==mode?'單字改用單押。':known?'':('依'+(size===2?'末兩字':'末字')+'讀音推估。')
    const message=note+'「'+w.text+'」'+label+'找到 '+partners.length+' 個搭檔。'+
      (partners.length?'':mode==='double'?'試試單押。':'試試換一個字。')
    return {w,mode,partners,alternatives,message}
  }
}
