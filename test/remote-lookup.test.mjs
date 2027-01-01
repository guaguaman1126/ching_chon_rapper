import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createRemoteLookup} from '../src/remote-lookup.mjs'

const groups = new Map([[3,'ㄧ韻'],[9,'ㄤ韻'],[10,'生韻'],[11,'風韻'],[14,'ㄛ韻']]
  .map(([id, name]) => [id, {id, name, words:[]}]))
const byId = new Map()
for (const [text, zhuyin, rhyme_group] of [
  ['微風','ㄨㄟˊ ㄈㄥ',11], ['強風','ㄑㄧㄤˊ ㄈㄥ',11], ['朋友','ㄆㄥˊ ㄧㄡˇ',14],
  ['燈','ㄉㄥ',10], ['夢','ㄇㄥˋ',11], ['Spring',null,11], ['song',null,11],
  ['旅行','ㄌㄩˇ ㄒㄧㄥˊ',3], ['開場','ㄎㄞ ㄔㄤˇ',9]
]) {
  const id = 'w' + (1000 + byId.size)
  const word = {id, text, zhuyin, rhyme_group, is_chinese:zhuyin !== null}
  byId.set(id, word)
  groups.get(rhyme_group).words.push(word)
}
const rules = new Map([['ㄥ',10], ['ㄈㄥ',11], ['ㄆㄥ',11], ['ㄇㄥ',11], ['ㄧㄥ',3], ['ㄤ',9], ['ㄧㄤ',9], ['ㄧㄡ',14]])
const search = createRemoteLookup({byId, groups, rules},
  {chars:{風:['ㄥ'], 行:['ㄧㄥ','ㄤ'], 方:['ㄤ'], 聲:['ㄥ']}}, [['song','微風']])

test('已知詞按資料庫分組，中英文同韻可配，排除自己、中文同尾與雙向封鎖', () => {
  const texts = input => search(input).partners.map(w => w.text)
  assert.deepEqual(texts(' 微 風！'), ['夢','Spring'])
  assert.deepEqual(texts('SONG'), ['強風','夢','Spring'])
  assert.deepEqual(search('旅行').alternatives, ['ㄧ韻'])
  assert.equal(search('微風').partners[0], byId.get('w1004'))
})

test('未知中文保留完整音節例外，讀音表提供多音字補充，無法判別時不猜測', () => {
  assert.deepEqual(search('吹風').alternatives, ['風韻'])
  assert.deepEqual(search('親朋').alternatives, ['風韻'])
  assert.deepEqual(search('行').alternatives, ['ㄧ韻','ㄤ韻'])
  assert.deepEqual(search('行',1).partners.map(w => w.text), ['開場'])
  assert.deepEqual(search('遠方').alternatives, ['ㄤ韻'])
  for (const query of ['回聲','unknown','', '龘']) {
    const result = search(query)
    assert.ok(result.error)
    assert.equal(result.partners, undefined)
  }
})
