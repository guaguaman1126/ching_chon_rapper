import {canPair,modes} from './core.mjs'

// Review only: two distinct rhymes per round and separate histories by mode.
export function createSampler(cat,random=Math.random){
  const history={single:[],double:[]}
  const preview={single:null,double:null}
  let lastEnding=null
  function order(list){
    // The previous B and the new A also need different endings.
    return list[0].single===lastEnding?list.slice(2).concat(list.slice(0,2)):[...list]
  }
  const pick=arr=>arr[Math.floor(random()*arr.length)]
  function peek(mode){
    if(!modes.includes(mode)) throw Error('未知模式：'+mode)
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
      throw Error('可配對的末韻不足兩組，'+(except?'缺少「'+except+'」以外的末韻':'沒有可用的第一組')+'，請補詞或檢查例外規則')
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
  return {peek,round}
}
