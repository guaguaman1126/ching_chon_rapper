// Render only the cited public-domain excerpts and an unpitched practice click.
// All samples are synthesized locally. No sample pack or external recording is used.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
const root=new URL('../',import.meta.url)
const scores=JSON.parse(readFileSync(new URL('data/tracks.json',root),'utf8'))
const rate=48000, tau=Math.PI*2, sine=x=>Math.sin(tau*x), hz=key=>440*2**((key-69)/12)
const clip=x=>Math.tanh(x)
const decay=(t,k)=>Math.exp(-t*k)
function render(score){
  const beat=60/score.bpm, n=Math.round(rate*beat*4*score.bars)
  const mix=new Float64Array(n), room=new Float64Array(n)
  let seed=0x956a9304
  const noise=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2147483648-1}
  // Wrap all tails to the head of the loop, including reflections.
  function voice(at,len,level,fn,send=0){
    const length=Math.round(len*rate),start=Math.round(at*rate*beat)
    for(let i=0;i<length;i++){
      const slot=(start+i)%n
      const sample=fn(i/rate)*level*Math.min(1,i/16,(length-i)/160)
      mix[slot]+=sample
      room[slot]+=sample*send
    }
  }
  function lowDrum(at,vel=1,tune=51){
    voice(at,.49,vel,t=>{
      const p=tune*t+.69*(1-decay(t,42))+.22*(1-decay(t,255))
      return .82*clip(1.7*decay(t,11)*(sine(p)+.17*sine(2*p)))+.18*noise()*decay(t,310)
    })
  }
  function snare(at,vel=1,dry=false){
    let last=0,middle=0
    voice(at,.32,vel,t=>{
      const white=noise()
      last+=.72*(white-last);middle+=.24*(last-middle)
      const fizz=last-middle*.78
      const shell=(dry?221:180)*t+.12*(1-decay(t,65))
      const flutter=.72+.28*sine(74*t)
      return .44*(sine(shell)+.25*sine(shell*1.57))*decay(t,26)+
        .98*fizz*flutter*decay(t,dry?27:17)+.12*noise()*decay(t,130)
    },dry?.05:.23)
  }
  function tick(at,vel,tail=65){
    let x=0,y=0
    voice(at,.38,vel,t=>{
      const z=noise(), high=(z-2*x+y)*.36
      y=x;x=z
      return (high+.14*sine(7920*t)*sine(2722*t))*decay(t,tail)
    },.09)
  }
  function bass(at,key,len,vol){
    const f=hz(key)
    voice(at,len,vol,t=>{
      const p=t*f
      const env=(1-decay(t,45))*decay(t,.72)*Math.min(1,(len-t)*11)
      return env*clip(1.18*sine(p)+.4*sine(2*p)+.19*sine(3*p))
    })
  }
  function keys(at,key,vel,muted=false){
    const f=hz(key)
    voice(at,1.62,vel,t=>{
      const phase=f*t, fast=decay(t,10)
      const bell=sine(phase+.11*sine(2*phase)*fast)+.28*sine(2.003*phase)*decay(t,3.1)
          +.12*sine(3.004*phase)*fast+.09*sine(5.012*phase)*fast
      const e=decay(t,muted?4.6:6.3)*(1-decay(t,muted?84:207))
      return (bell+.22*sine(phase*.997))*e
    },.57)
  }
  if(score.id==='moon'){
    // Beethoven Op. 27/2 I, mm. 1-2. Each group follows the opening triplet.
    for(let m=0;m<2;m++){
      const start=4*m
      bass(start,m?35:37,beat*3.98,.4)
      for(let q=0;q<4;q++){
        const t=start+q
        ;[56,61,64].forEach((key,i)=>{
          keys(t+i/3,key,[.167,.124,.113][i]*(1-.085*q),true)
          tick(t+i/3,[.114,.047,.076][i],i===2&&q===3?24:77)
        })
        if(q%2===0)lowDrum(t,q===0?.94:.83)
        else snare(t,.78)
        if(q===1||m===1&&q===3)lowDrum(t+2/3,.51)
      }
    }
  }else if(score.id==='prelude'){
    // Bach BWV 846, mm. 1-4, down one octave. Preserve both eight-note cells.
    const voicings=[[48,52,55,60,64],[48,50,57,62,65],[47,50,55,62,65],[48,52,55,60,64]]
    voicings.forEach((v,m)=>{
      for(let half=0;half<2;half++){
        const cell=m*4+half*2
        bass(cell,v[0]-12,beat*1.92,.31)
        ;[0,1,2,3,4,2,3,4].forEach((index,j)=>{
          const t=cell+j/4+(j%2?.031:0)
          keys(t,v[index],[.227,.17,.13,.11,.145,.117,.1,.095][j])
          if(j%2===0)tick(t,j%4?.14:.084,j===6&&half?30:76)
          if(j===0||j===6&&!half)lowDrum(t,j?.52:.81,58)
          if(j===4)snare(t,.64,true)
        })
      }
    })
  }else if(score.id==='carmen'){
    // Bizet Carmen no. 5. Orchestrate the opening habanera cell as percussion.
    for(let rep=0;rep<4;rep++){
      const cell=rep*2
      lowDrum(cell,.98,54)
      tick(cell,.135)
      lowDrum(cell+.75,rep%2?.57:.72,61)
      tick(cell+.75,.145)
      snare(cell+1,.89,true)
      tick(cell+1,.085)
      tick(cell+1.5,.27,rep===3?23:44)
      if(rep%2)snare(cell+1.5,.17,true)
    }
  }else if(score.id==='click'){
    for(let i=0;i<4;i++){
      let filtered=0
      voice(i,.049,i===0?.95:.58,t=>{
        filtered+=(noise()-filtered)*(i===0?.51:.24)
        return filtered*decay(t,97)
      })
    }
  }else throw Error('Unknown score '+score.id)
  for(const [delay,g] of [[.037,.14],[.067,.12],[.098,.12],[.12,.07],[.163,.059],[.201,.043],[.23,.038],[.312,.037],[.39,.028],[.42,.02]]){
    const samples=Math.round(rate*delay)
    for(let i=0;i<n;i++)mix[(i+samples)%n]+=room[i]*g
  }
  let peak=0,power=0
  const out=Buffer.alloc(44+n*2)
  out.write('RIFF');out.writeUInt32LE(out.length-8,4);out.write('WAVEfmt ',8)
  out.writeUInt32LE(16,16);out.writeUInt16LE(1,20);out.writeUInt16LE(1,22)
  out.writeUInt32LE(rate,24);out.writeUInt32LE(rate*2,28);out.writeUInt16LE(2,32)
  out.writeUInt16LE(16,34);out.write('data',36);out.writeUInt32LE(n*2,40)
  for(let i=0;i<n;i++){
    const s=.91*clip(mix[i]*1.37)
    peak=Math.max(peak,Math.abs(s));power+=s*s
    out.writeInt16LE(Math.round(s*32767),44+i*2)
  }
  console.log(score.name,n,'frames, peak',peak.toFixed(3),'RMS',Math.sqrt(power/n).toFixed(3))
  return out
}
mkdirSync(new URL('dist/audio/',root),{recursive:true})
// Optional regeneration only; normal builds use the checked-in audio.
for(const score of scores.filter(s=>['moon','prelude','carmen','click'].includes(s.id)))writeFileSync(new URL('dist/audio/'+score.id+'.wav',root),render(score))

