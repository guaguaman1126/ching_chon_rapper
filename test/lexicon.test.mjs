import {test} from 'node:test'
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {Script} from 'node:vm'
import {finalOf, norm, pairId} from '../src/core.mjs'
import {read, attribution, config} from '../tools/io.mjs'

test('保留完整注音，處理聲調、輕聲、單獨韻母和舌尖音',()=>{
  for(const [s,f] of Object.entries({'ㄧ':'ㄧ','ㄨˇ':'ㄨ','ㄩˊ':'ㄩ','ㄦˇ':'ㄦ','ㄕˋ':'舌尖後','˙ㄗ':'舌尖前','˙ㄉㄜ':'ㄜ','ㄋㄩˇ':'ㄩ','ㄨㄤˋ':'ㄨㄤ','ㄆㄞˊ':'ㄞ'}))assert.equal(finalOf(s),f)
  for(const s of ['','ㄚ˙','ㄆ','ㄙㄙ','ㄎㄞˊˋ','hui','˙ㄗˇ'])assert.throws(()=>finalOf(s))
  assert.equal(norm('臺Ａ'), '台A')
  assert.equal(pairId('冰箱','夢想'),pairId('夢想','冰箱'))
})

test('留存的來源表維持六欄、穩定 ID、原詞、標籤與合法字音',()=>{
  const [head,...rows]=read('data/words.tsv').trimEnd().split(/\r?\n/)
  assert.equal(head,'id\t詞條\t注音\t標籤\t來源\t狀態')
  assert.ok(rows.length>=1000&&rows.length<=2000)
  const ids=new Set(), words=new Map(), tags=new Set(), lengths=[0,0,0,0,0]
  for(const line of rows){
    const fields=line.split('\t')
    assert.equal(fields.length,6)
    const [id,text,syllables,labels,source,status]=fields
    assert.match(id,/^w\d{4,}$/)
    assert.match(text,/^\p{Script=Han}{2,4}$/u)
    assert.ok(!ids.has(id)&&!words.has(norm(text)),text)
    ids.add(id)
    const zhuyin=syllables.split(' ')
    assert.equal(zhuyin.length,[...text].length,text)
    words.set(norm(text),{zhuyin,raw:zhuyin.map(finalOf)})
    lengths[zhuyin.length]++
    assert.ok(labels)
    for(const label of labels.split('、'))tags.add(label)
    assert.match(source,/^(自選|TBCL-\d+)$/)
    assert.ok(['試用','通過'].includes(status))
  }
  assert.ok(lengths[2]>rows.length/2&&lengths[3]&&lengths[4])
  for(const tag of ['饒舌','校園','社群','生活','口語','飲食','街景','情感'])assert.ok(tags.has(tag))
  assert.equal(words.get('銀行').raw[1],'ㄤ')
  assert.equal(words.get('旅行').raw[1],'ㄧㄥ')
  assert.equal(words.get('音樂祭').zhuyin[1],'ㄩㄝˋ')
  assert.equal(words.get('重修').zhuyin[0],'ㄔㄨㄥˊ')
  const trials=read('data/trials.tsv').trim().split(/\r?\n/).slice(1)
  assert.equal(trials.length,8)
  for(const trial of trials)for(const word of trial.split('\t').slice(2,6))assert.ok(words.has(norm(word)),word)
})

test('正式頁保留字音與署名，建置不發佈舊校對頁、詞庫或報表',()=>{
  const keys=JSON.parse(read('data/reading-keys.json'))
  assert.deepEqual(keys.attribution,attribution)
  assert.equal(keys.attribution.publisher,'國家教育研究院')
  assert.equal(keys.attribution.license,'CC BY')
  assert.ok(Object.keys(keys.chars).length>0)
  assert.ok(!('endings' in keys))
  const html=read('dist/index.html')
  const script=html.split('<script>')[1].split('</script>')[0]
  new Script(script)
  assert.ok(script.includes('readingKeys='+JSON.stringify(keys).replaceAll('<','\\u003c')))
  assert.ok(script.includes('blockedPairs='+JSON.stringify(config.blockedPairs).replaceAll('<','\\u003c')))
  assert.doesNotMatch(script,/createSampler|createRhymeDeck|parseTSV|DOUBLE_PROBABILITY|createLookup\(|createPractice\(/)
  assert.doesNotMatch(html,/review\.html|lexicon\.json|words\.tsv/)
  for(const file of ['review.html','lexicon.json','game.json','summary.json','inspection.tsv',
    'review-priority.tsv','rounds.tsv','rule-changes.tsv','test-results.txt']){
    assert.equal(existsSync(new URL('../dist/'+file,import.meta.url)),false,file)
  }
})
