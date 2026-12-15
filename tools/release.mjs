import {rows,config,forGame,save} from './io.mjs'
import {catalog,randomSeed} from '../src/core.mjs'
import {createRhymeDeck,practiceDefaults} from '../src/rhymes.mjs'
const db=forGame(rows,config)
if(db.words.length<1000||db.words.length>2000){
  console.error('可出題且審核通過的詞有 '+db.words.length+' 筆，未達 1,000～2,000 筆的第一版標準。本次未產生正式詞庫。')
  process.exit(1)
}
const cat=catalog(db)
for(let seed=1;seed<=100;seed++){
  const deck=createRhymeDeck(cat,{...practiceDefaults,random:randomSeed(seed)})
  for(let i=0;i<240;i++)deck.next()
}
save('game.json',JSON.stringify(db))
console.log('已匯出 '+db.words.length+' 個審核通過的詞。')
