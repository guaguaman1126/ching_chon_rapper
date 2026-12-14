// Musical positions are integers. All times in seconds use one caller-supplied clock.
export const firstRound={
  single:['夜唱','不散場','限動','失控'],
  double:['開麥','不用彩排','下班','吃大餐']
}
export function createPractice(picker){
  const target={bpm:90,bars:1,mode:'single',track:0}
  const s={...target,target,status:'idle',round:1,line:0,bar:0,beat:0,total:0,trackBeat:0,
    words:picker.peek(target.mode),start:0,next:0,frozen:0}
  function advance(now){
    if(s.status!=='running')return
    while(now+1e-9>=s.next){
      s.start=s.next
      s.bpm=target.bpm
      s.next=s.start+60/s.bpm
      s.total++
      s.trackBeat++
      s.beat=(s.beat+1)%4
      if(s.beat)continue
      if(s.track!==target.track){s.track=target.track;s.trackBeat=0}
      if(++s.bar<s.bars)continue
      s.bar=0
      s.bars=target.bars
      s.line=(s.line+1)%4
      if(s.line===0){
        s.round++
        s.mode=target.mode
        s.words=picker.peek(s.mode)
      }
      // Only commit once all four prompts have actually reached the main display.
      if(s.line===3)picker.round(s.mode)
    }
  }
  function upcoming(){return s.line===3?picker.peek(target.mode)[0]:s.words[s.line+1]}
  function phase(now){
    return s.status==='running'?Math.min(1,Math.max(0,(now-s.start)*s.bpm/60)):s.frozen
  }
  function play(at){
    if(s.status==='running')return
    s.status='running'
    s.start=at-s.frozen*60/s.bpm
    s.next=s.start+60/s.bpm
  }
  function pause(at){
    if(s.status!=='running')return
    advance(at)
    s.frozen=phase(at)
    s.status='paused'
  }
  function set(key,value){
    const valid={bpm:Number.isInteger(value)&&value>=75&&value<=110,
      bars:[1,2,4].includes(value),mode:['single','double'].includes(value),
      track:Number.isInteger(value)&&value>=0&&value<=3}
    if(valid[key]!==true)throw Error('無效的練習設定')
    target[key]=value
    if(s.status==='idle'){
      s[key]=value
      if(key==='mode')s.words=picker.peek(value)
    }
  }
  // Rebuild this schedule on each transport edit. A simultaneous bar and tempo
  // change must produce one transition at the new tempo, never two onsets.
  function transitions(){
    if(s.status!=='running')return []
    const plan=[],speed=s.bpm!==target.bpm,swap=s.track!==target.track
    if(speed&&!(swap&&s.beat===3))plan.push({at:s.next,track:s.track,bpm:target.bpm,offset:s.trackBeat+1})
    if(swap)plan.push({at:s.next+(3-s.beat)*60/target.bpm,track:target.track,bpm:target.bpm,offset:0})
    return plan
  }
  function shuffle(){
    if(s.status==='idle')s.words=picker.shuffle(s.mode)
  }
  return {s,advance,play,pause,phase,set,upcoming,transitions,shuffle}
}
