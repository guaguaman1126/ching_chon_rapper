// PCM clips use a fixed one-channel, 16-bit WAV header produced by tools/render.mjs.
// All practice tracks are 4/4. bars describes the stored PCM length, not the loop.
export function clipGrid(track){
  const beat=60/track.bpm, first=track.firstBeatOffsetSec??0
  const intro=track.introBeats??0, loop=track.loopBeats??(track.bars*4-intro)
  if(!Number.isFinite(beat)||beat<=0||!Number.isFinite(first)||first<0||
    !Number.isInteger(intro)||intro<0||intro%4||!Number.isInteger(loop)||loop<=0||loop%4||
    (track.beatsPerBar??4)!==4)throw Error('Invalid audio grid')
  return {beat,first,intro,loop,loopStart:first+intro*beat,loopEnd:first+(intro+loop)*beat}
}

export function clipOffset(grid,beat){
  const {first,intro,loop}=grid
  return first+(beat<intro?beat:intro+(beat-intro)%loop)*grid.beat
}

export function unpackClip(raw,track){
  const bytes=new Uint8Array(raw)
  if(bytes.length<44)throw Error('音檔格式錯誤')
  const view=new DataView(raw)
  const rate=view.getUint32(24,true)
  const size=(bytes.length-44)/2
  if(view.getUint32(0)!==0x52494646||view.getUint32(8)!==0x57415645||view.getUint16(22,true)!==1||
    view.getUint16(34,true)!==16||size!==Math.round(rate*240*track.bars/track.bpm))throw Error('音檔格式錯誤')
  const grid=clipGrid(track)
  if(grid.loopEnd>size/rate+.5/rate)throw Error('Invalid audio loop range')
  const samples=new Float32Array(size)
  for(let i=0;i<size;i++)samples[i]=view.getInt16(44+2*i,true)/32768
  return {rate,samples}
}

export class LoopPlayer {
  constructor(tracks){
    this.tracks=tracks
    this.cache=new Map()
    this.voices=[]
    this.stopAt=Infinity
    this.volume=.65
    this.muted=false
  }
  async enable(){
    if(!this.ctx){
      const Context=window.AudioContext||window.webkitAudioContext
      this.ctx=new Context({latencyHint:'interactive'})
      this.master=this.ctx.createGain()
      this.master.connect(this.ctx.destination)
      this.master.gain.value=this.muted?0:this.volume
    }
    if(this.ctx.state!=='running')await this.ctx.resume()
    if(this.ctx.state!=='running')throw Error('音訊未啟用')
  }
  get time(){return this.ctx.currentTime}
  level(volume,muted){
    this.volume=volume
    this.muted=muted
    if(this.ctx)this.master.gain.setTargetAtTime(muted?0:volume,this.time,.01)
  }
  async prepare(i){
    if(this.cache.has(i))return this.cache.get(i)
    const response=await fetch('audio/'+this.tracks[i].id+'.wav',{signal:AbortSignal.timeout(15000)})
    if(!response.ok)throw Error('音檔下載失敗')
    const {rate,samples}=unpackClip(await response.arrayBuffer(),this.tracks[i])
    const buffer=this.ctx.createBuffer(1,samples.length,rate)
    buffer.copyToChannel(samples,0)
    this.cache.set(i,buffer)
    return buffer
  }
  load(i){
    if(!this.cache.has(i))throw Error("音檔尚未載入")
    return this.cache.get(i)
  }
  start({track,at,bpm,offset},fadeIn=false){
    const {ctx}=this,buffer=this.load(track),meta=this.tracks[track]
    const src=ctx.createBufferSource(),fader=ctx.createGain()
    src.buffer=buffer
    src.loop=true
    const grid=clipGrid(meta)
    src.loopStart=grid.loopStart
    src.loopEnd=Math.min(grid.loopEnd,buffer.duration)
    src.playbackRate.value=meta.tempoLocked?1:bpm/meta.bpm
    src.connect(fader).connect(this.master)
    if(fadeIn){
      fader.gain.setValueAtTime(0,at)
      fader.gain.linearRampToValueAtTime(1,at+.004)
    }
    src.onended=()=>{src.disconnect();fader.disconnect()}
    src.start(at,clipOffset(grid,offset))
    this.voices.push({src,gain:fader.gain,at})
  }
  halt(){
    const t=this.time
    for(const {src,gain,at} of this.voices){
      if(t>=this.stopAt)continue
      gain.cancelScheduledValues(t)
      gain.setValueAtTime(at>t?0:gain.value,t)
      gain.linearRampToValueAtTime(0,t+.006)
      src.stop(Math.min(t+.007,this.stopAt))
    }
    this.voices=[]
    this.stopAt=Infinity
  }
  // Only replace future automation, keeping the current playhead intact.
  plan(changes,now,stopAt=Infinity){
    this.stopAt=stopAt
    for(const future of changes)this.load(future.track)
    const active=this.voices.filter(v=>v.at<=now).at(-1)??this.voices[0]
    for(const v of this.voices)if(v!==active)v.src.stop()
    this.voices=[active]
    active.gain.cancelScheduledValues(Math.max(now,active.at+.0041))
    active.gain.setValueAtTime(1,Math.max(now,active.at+.0041))
    for(const change of changes){
      const old=this.voices.at(-1)
      old.gain.setValueAtTime(1,Math.max(now,change.at-.004))
      old.gain.linearRampToValueAtTime(0,change.at)
      this.start(change)
    }
    // Stop on the audio clock even if the last animation frame arrives late.
    if(Number.isFinite(stopAt)){
      const {gain}=this.voices.at(-1)
      gain.setValueAtTime(1,Math.max(now,stopAt-.004))
      gain.linearRampToValueAtTime(0,stopAt)
      for(const {src} of this.voices)src.stop(stopAt)
    }
  }
  retire(now){
    while(this.voices.length>1&&this.voices[1].at<=now)this.voices.shift().src.stop()
  }
}
