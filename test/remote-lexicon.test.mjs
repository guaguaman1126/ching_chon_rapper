import {test} from 'node:test'
import assert from 'node:assert/strict'
import {loadLexicon} from '../src/remote-lexicon.mjs'

const url = 'https://lexicon.invalid'
const key = 'sb_publishable_test'
const fixture = {
  words: [
    {id:'w0001', text:'花', zhuyin:'ㄏㄨㄚ', rhyme_group:1, is_chinese:true},
    {id:'w0002', text:'風', zhuyin:'ㄈㄥ', rhyme_group:11, is_chinese:true},
    {id:'w0003', text:'spring', zhuyin:null, rhyme_group:10, is_chinese:false}
  ],
  categories: [{id:1,name:'生活'}, {id:2,name:'自然'}, {id:3,name:'空主題'}],
  word_categories: [
    {word_id:'w0001', category_id:1}, {word_id:'w0001', category_id:2},
    {word_id:'w0002', category_id:2}, {word_id:'w0003', category_id:1}
  ],
  rhyme_groups: [{id:1,name:'ㄚ韻'}, {id:10,name:'生韻'}, {id:11,name:'風韻'}],
  rhyme_rules: [{rhyme_key:'ㄈㄥ',group_id:11}, {rhyme_key:'ㄥ',group_id:10}, {rhyme_key:'ㄨㄚ',group_id:1}]
}

// 伺服器每頁最多兩筆，不能以回傳筆數小於 limit 判定讀完。
function load(data = fixture, intercept = () => {}) {
  const offsets = new Map()
  return loadLexicon({url, key, async fetchImpl(input, options) {
    const {origin, pathname, searchParams} = new URL(input)
    const table = pathname.split('/').at(-1)
    const headers = new Headers(options.headers)
    assert.equal(origin + pathname, url + '/rest/v1/' + table)
    assert.equal(options.method ?? 'GET', 'GET')
    assert.equal(headers.get('apikey'), key)
    assert.equal(headers.get('Prefer'), 'count=exact')
    assert.equal(options.cache, 'no-store')
    const order = {word_categories:'word_id,category_id', rhyme_rules:'rhyme_key'}[table] ?? 'id'
    assert.equal(searchParams.get('order').replaceAll('.asc',''), order)
    assert.equal(searchParams.get('limit'), '500')
    const start = Number(searchParams.get('offset'))
    assert.equal(start, offsets.get(table) ?? 0)
    const rows = data[table].slice(start, start + 2)
    const total = data[table].length
    offsets.set(table, start + rows.length === total ? -1 : start + rows.length)
    const range = rows.length ? `${start}-${start + rows.length - 1}/${total}` : `*/${total}`
    const init = {status:rows.length < total ? 206 : 200, headers:{'Content-Range':range}}
    return intercept(table, start, rows, init) ?? Response.json(rows, init)
  }})
}

test('五表按唯一鍵逐頁讀完，保留空主題、跨主題詞、完整音節例外與英文人工分類', async () => {
  const {byId, groups, categories, rules} = await load()
  assert.deepEqual([...byId.values()], fixture.words)
  assert.equal(groups.get(11).name, '風韻')
  assert.deepEqual(groups.get(11).words, [byId.get('w0002')])
  assert.deepEqual(groups.get(10).words, [byId.get('w0003')])
  assert.equal(categories.get(1).name, '生活')
  assert.deepEqual(categories.get(1).words, [byId.get('w0001'), byId.get('w0003')])
  assert.deepEqual(categories.get(2).words, [byId.get('w0001'), byId.get('w0002')])
  assert.deepEqual(categories.get(3).words, [])
  assert.deepEqual(rules, new Map(fixture.rhyme_rules.map(r => [r.rhyme_key, r.group_id])))
})

test('拒絕非公開金鑰且不送出請求', async () => {
  let sent = false
  await assert.rejects(loadLexicon({url, key:'invalid', fetchImpl() {sent = true}}), /公開金鑰/)
  assert.equal(sent, false)
})

test('第二頁斷線後可以重試，重新載入不沿用前一次資料', async () => {
  const data = structuredClone(fixture)
  let offline = true
  const retry = () => load(data, (table, start) => {
    if (offline && table === 'words' && start === 2) throw new TypeError('offline')
  })
  await assert.rejects(retry(), /offline/)
  offline = false
  const first = await retry()
  data.words[2].text = 'ring'
  const second = await retry()
  assert.equal(first.byId.get('w0003').text, 'spring')
  assert.equal(second.byId.get('w0003').text, 'ring')
})

test('拒絕權限不足、無效 JSON、非陣列、漏頁與總筆數變動', async () => {
  for (const respond of [
    (rows, init) => Response.json(rows, {...init,status:403}),
    rows => Response.json(rows),
    (_, init) => new Response('{', init),
    (_, init) => Response.json({}, init),
    () => Response.json([], {headers:{'Content-Range':'*/3'}}),
    rows => Response.json(rows, {headers:{'Content-Range':'1-1/3'}}),
    rows => Response.json(rows, {headers:{'Content-Range':'2-2/4'}})
  ]) {
    await assert.rejects(load(fixture, (table, start, rows, init) => {
      if (table === 'words' && start === 2) return respond(rows, init)
    }), error => error.code !== 'ERR_ASSERTION', String(respond))
  }
})

test('拒絕空資料、重複主鍵、孤兒關聯與不一致的讀音或韻組', async () => {
  for (const corrupt of [
    d => { d.words = [] },
    d => { d.words[2].id = 'w0001' },
    d => { d.words[2].text = '花' },
    d => { d.categories[2].id = 1 },
    d => { d.rhyme_groups[1].name = '風韻' },
    d => { d.rhyme_rules.push(d.rhyme_rules[0]) },
    d => { d.rhyme_rules.splice(1, 1) },
    d => { d.word_categories.pop() },
    d => { d.word_categories.push(d.word_categories[0]) },
    d => { d.word_categories[0].word_id = 'w9999' },
    d => { d.word_categories[0].category_id = 99 },
    d => { d.words[2].rhyme_group = 9 },
    d => { d.words[0].zhuyin = null },
    d => { d.words[0].zhuyin = 'bad' },
    d => { d.words[0].zhuyin = 'ㄏㄨㄚ ㄚ' },
    d => { d.words[2].zhuyin = 'ㄥ' },
    d => { d.words[1].rhyme_group = 10 },
    d => { d.rhyme_rules.shift() },
    d => { d.rhyme_rules[0].group_id = 9 }
  ]) {
    const data = structuredClone(fixture)
    corrupt(data)
    await assert.rejects(load(data), String(corrupt))
  }
})
