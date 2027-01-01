import {copyFileSync,mkdirSync,readdirSync,unlinkSync} from 'node:fs'
import {config,read,save} from './io.mjs'

const dump=obj=>JSON.stringify(obj).replaceAll('<','\\u003c')
const inline=file=>read('src/'+file).replace(/^import .*$/gm,'').replace(/^export /gm,'')
const logo=read('src/logo.svg').trim()
const lucideLicense='<!-- Lucide Icons\n'+read('docs/LICENSE-LUCIDE.txt').trimEnd()+'\n-->'
const readingKeys=JSON.parse(read('data/reading-keys.json'))

const {url,key}=JSON.parse(read('data/supabase.json'))
if(!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url)||!/^sb_publishable_[\w-]+$/.test(key)) {
  throw Error('請設定 Supabase 專案網址與公開金鑰')
}
const tracks=JSON.parse(read('data/tracks.json'))
const icons = new URL('../src/controls/',import.meta.url)
const output = new URL('../dist/controls/',import.meta.url)
mkdirSync(output,{recursive:true})
for (const file of ['author.png','tutorial-spotlight.png']) {
  copyFileSync(new URL('../src/'+file,import.meta.url),new URL('../dist/'+file,import.meta.url))
}
for (const file of readdirSync(icons)) {
  if (file.endsWith('.svg')) copyFileSync(new URL(file,icons),new URL(file,output))
}
mkdirSync(new URL('../dist/audio/',import.meta.url),{recursive:true})
for(const track of tracks){
  const source=new URL('../data/'+track.file,import.meta.url)
  copyFileSync(source,new URL('../dist/audio/'+track.id+'.wav',import.meta.url))
}
const practice=read('src/practice.html')
  .replace('<!--LUCIDE-LICENSE-->',()=>lucideLicense)
  .replace('<!--LOGO-->',()=>logo)
  .replace('/*CSS*/',()=>read('src/practice.css'))
  .replace('/*DATA*/',()=> 'const supabaseConfig='+dump({url,key})+', tracks='+dump(tracks)+
    ', blockedPairs='+dump(config.blockedPairs)+', readingKeys='+dump(readingKeys)+';')
  .replace('/*CORE*/',()=>inline('core.mjs'))
  .replace('/*LOOKUP*/',()=>inline('remote-lexicon.mjs')+'\n'+inline('remote-lookup.mjs'))
  .replace('/*RHYMES*/',()=>inline('rhymes.mjs')+'\n'+inline('single-deck.mjs'))
  .replace('/*SESSION*/',()=>inline('session.mjs'))
  .replace('/*AUDIO*/',()=>inline('audio.mjs'))
  .replace('/*UI*/',()=>inline('ui.js'))
  .replace('/*BOOT*/',()=>inline('boot.js'))
save('index.html',practice)

// 只清除停用的校對工具及舊建置輸出，保留其他檔案。
for (const file of ['review.html','lexicon.json','game.json','summary.json','inspection.tsv',
  'review-priority.tsv','rounds.tsv','rule-changes.tsv','test-results.txt']) {
  try {
    unlinkSync(new URL('../dist/'+file,import.meta.url))
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
  }
}

