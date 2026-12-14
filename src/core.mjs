// No I/O. This module is shared by the browser review tool, Node and future clients.
export const modes = ['single', 'double']
const finals = new Set(('ㄚ ㄛ ㄜ ㄝ ㄞ ㄟ ㄠ ㄡ ㄢ ㄣ ㄤ ㄥ ㄦ ㄧ ㄧㄚ ㄧㄛ ㄧㄝ ㄧㄞ ㄧㄠ ㄧㄡ ㄧㄢ ㄧㄣ ㄧㄤ ㄧㄥ ㄨ ㄨㄚ ㄨㄛ ㄨㄞ ㄨㄟ ㄨㄢ ㄨㄣ ㄨㄤ ㄨㄥ ㄩ ㄩㄝ ㄩㄢ ㄩㄣ ㄩㄥ 舌尖前 舌尖後').split(' '))
const fail = msg => { throw new Error(msg) }
export const norm = text => text.normalize('NFKC').replaceAll('臺','台')
export function finalOf(syllable) {
  // Neutral tone precedes the syllable. Standalone ㄧ/ㄨ/ㄩ are NOT initials.
  if (!/^(?:˙[ㄅ-ㄩ]+|[ㄅ-ㄩ]+[ˊˇˋ]?)$/.test(syllable)) fail('注音格式錯誤：'+syllable)
  const bare = syllable.replace(/[˙ˊˇˋ]/g,'')
  if (/^[ㄗㄘㄙ]$/.test(bare)) return '舌尖前'
  if (/^[ㄓㄔㄕㄖ]$/.test(bare)) return '舌尖後'
  const f = bare.replace(/^[ㄅ-ㄙ]/,'')
  if (!finals.has(f)) fail('無法解析韻母：'+syllable)
  return f
}
export function parseTSV(body) {
  const lines = body.replace(/^\uFEFF/,'').split(/\r?\n/)
  if (lines.shift()?.trim()!=='id\t詞條\t注音\t標籤\t來源\t狀態') fail('欄位順序不符，請保留六欄的 TSV 表頭')
  const ids=new Set(), texts=new Set(), rows=[]
  lines.forEach((line,i)=>{
    if (!line.trim()) return
    const parts=line.split('\t').map(v=>v.trim())
    const [id,text,syllables,tags,source,status]=parts
    const err=msg=>fail('第 '+(i+2)+' 列 '+(text||'')+'：'+msg)
    if (parts.length!==6||!/^w\d{4,}$/.test(id)||!tags||!source) err('缺欄或 ID 錯誤')
    if (ids.has(id)||texts.has(norm(text))) err('ID 或詞條重複')
    if (!/^\p{Script=Han}{2,4}$/u.test(text)) err('需為 2～4 個漢字')
    if (!['試用','通過','待校','退回'].includes(status)) err('未知審核狀態')
    ids.add(id); texts.add(norm(text))
    if (['待校','退回'].includes(status)) return
    const zhuyin=syllables.split(/\s+/)
    if (zhuyin.length!==[...text].length) err('字數和音節數不同')
    let raw
    try {raw=zhuyin.map(finalOf)} catch(e){err(e.message)}
    rows.push({id,text,length:zhuyin.length,zhuyin,raw,tags:tags.split('、'),source,status})
  })
  return rows
}
export function grouping(config){
  if (!config?.groups || typeof config.groups!=='object'||Array.isArray(config.groups)) fail('缺少分韻表')
  const map=new Map()
  for(const [label,list] of Object.entries(config.groups)){
    if (!Array.isArray(list)||!list.length||!label||/[+\s]/.test(label)||label in Object.prototype) fail('韻組格式錯誤：'+label)
    for (const f of list) {
      if(!finals.has(f)||map.has(f)) fail('韻母重複或不存在：'+f)
      map.set(f,label)
    }
  }
  return f=>map.get(f)??f
}
export function pairId(a,b){return a<b?a+'|'+b:b+'|'+a}
export function compile(rows,config){
  const map=grouping(config), words=rows.map(w=>{
    const groups=w.raw.map(map)
    return {...w,groups,single:groups.at(-1),double:groups.slice(-2).join('+')}
  })
  const known=new Set(words.map(w=>w.text))
  const blocked=(config.blockedPairs??[]).map(p=>{
    if(!Array.isArray(p)||p.length!==2||p[0]===p[1]||p.some(x=>!known.has(x))) fail('例外配對含未知詞：'+p)
    return pairId(...p)
  })
  const indexes={single:{},double:{}}
  for(const w of words) for (const mode of modes) (indexes[mode][w[mode]]??=[]).push(w.id)
  const db={version:config.version,words,indexes,blocked}
  // Retain all review entries, but keep unpaired words out of the playable indexes.
  const all=catalog(db)
  for(const mode of modes){
    const usable=words.filter(w=>all.partners(w,mode).length)
    indexes[mode]={}
    for(const w of usable)(indexes[mode][w[mode]]??=[]).push(w.id)
  }
  return db
}
export function canPair(db,mode,a,b){
  if(!modes.includes(mode)) fail('未知模式：'+mode)
  // Also excludes repeated suffixes: 彩排／不用彩排, 已讀不回／不讀不回.
  return a[mode]===b[mode] && [...norm(a.text)].at(-1)!==[...norm(b.text)].at(-1) &&
    !db.blocked.includes(pairId(a.text,b.text))
}
export function catalog(db){
  const byId=new Map(db.words.map(w=>[w.id,w]))
  const byText=new Map(db.words.map(w=>[w.text,w]))
  function partners(w,mode){
    if(!modes.includes(mode)) fail('未知模式：'+mode)
    return (db.indexes[mode][w[mode]]??[]).map(id=>byId.get(id)).filter(v=>canPair(db,mode,w,v))
  }
  return {db,byId,byText,partners}
}
export function pairsFor(cat,mode){
  const result=new Set()
  for(const w of cat.db.words)for(const v of cat.partners(w,mode))if(w.id<v.id)result.add(pairId(w.text,v.text))
  return result
}
export function diffPairs(oldDb,newDb,mode){
  const a=pairsFor(catalog(oldDb),mode), b=pairsFor(catalog(newDb),mode)
  return {added:[...b].filter(pair=>!a.has(pair)).sort(),removed:[...a].filter(pair=>!b.has(pair)).sort()}
}
export function randomSeed(seed){
  let n=seed>>>0
  return ()=>{n=(Math.imul(1664525,n)+1013904223)>>>0;return n/4294967296}
}
// Generate complete pairs before committing any of their IDs to the per-mode history.
export function createSampler(cat,random=Math.random,opening={}){
  const history={single:[],double:[]}
  const preview={single:null,double:null}
  let lastEnding=null
  function order(list){
    // The previous B and the new A also need different endings.
    return list[0].single===lastEnding?list.slice(2).concat(list.slice(0,2)):[...list]
  }
  for(const mode of modes){
    if(!opening[mode])continue
    const list=opening[mode].map(t=>cat.byText.get(t))
    if(list.length===4 && list.every(Boolean) && list[0].single!==list[2].single &&
      canPair(cat.db,mode,list[0],list[1]) && canPair(cat.db,mode,list[2],list[3])) preview[mode]=list
  }
  const pick=arr=>arr[Math.floor(random()*arr.length)]
  function peek(mode){
    if(!modes.includes(mode)) fail('未知模式：'+mode)
    if(preview[mode])return order(preview[mode])
    const avoid=new Set(history[mode])
    const groups=new Map()
    for(const w of cat.db.words) if(!avoid.has(w.id)){
      if(!groups.has(w[mode]))groups.set(w[mode],[])
      groups.get(w[mode]).push(w)
    }
    // A and B must have distinct last sounds, even in double mode.
    const options=[...groups.values()].filter(g=>g.length>=2)
    function draw(except){
      const eligible=options.filter(group=>group[0].single!==except)
      while(eligible.length){
        const group=eligible.splice(Math.floor(random()*eligible.length),1)[0]
        const viable=group.filter(a=>group.some(b=>canPair(cat.db,mode,a,b)))
        if (!viable.length) continue
        const a=pick(viable)
        const choices=group.filter(b=>canPair(cat.db,mode,a,b))
        const short=choices.filter(b=>b.length===2)
        return [a,pick(a.length>2&&short.length?short:choices)]
      }
      fail('可配對的末韻不足兩組，'+(except?'缺少「'+except+'」以外的末韻':'沒有可用的第一組')+'，請補詞或檢查例外規則')
    }
    const first=draw(null), next=first.concat(draw(first[0].single))
    preview[mode]=next
    return order(next)
  }
  function round(mode){
    const next=peek(mode)
    history[mode]=history[mode].concat(next.map(w=>w.id)).slice(-119)
    lastEnding=next[3].single
    preview[mode]=null
    return next
  }
  function shuffle(mode){
    if(!modes.includes(mode))fail('未知模式：'+mode)
    preview[mode]=null
    return peek(mode)
  }
  return {peek,round,shuffle}
}

