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
export function pairId(a,b){return a<b?a+'|'+b:b+'|'+a}
export function randomSeed(seed){
  let n=seed>>>0
  return ()=>{n=(Math.imul(1664525,n)+1013904223)>>>0;return n/4294967296}
}

