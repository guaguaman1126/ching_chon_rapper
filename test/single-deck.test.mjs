import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomSeed} from '../src/core.mjs'
import {availableCategories, createSingleDeck} from '../src/single-deck.mjs'
import {groupForSyllable} from '../src/remote-lexicon.mjs'

test('未知詞以末音節查分組，完整音節優先，未命中不猜韻組', () => {
  const rules = new Map([['ㄥ',10], ['ㄈㄥ',11], ['舌尖前',4]])
  assert.equal(groupForSyllable(rules, 'ㄈㄥˊ'), 11)
  assert.equal(groupForSyllable(rules, 'ㄕㄥ'), 10)
  assert.equal(groupForSyllable(rules, '˙ㄗ'), 4)
  assert.equal(groupForSyllable(rules, 'ㄨㄚ'), undefined)
})

// 每個參數代表一個資料庫韻組，主題 7 包含全部詞。
function fixture(...lists) {
  const byId = new Map(), groups = new Map()
  lists.forEach((list, i) => {
    const id = i + 1
    const words = list.map(text => {
      const word = {id:'w' + String(byId.size + 1).padStart(4,'0'), text,
        rhyme_group:id, is_chinese:/\p{Script=Han}/u.test(text)}
      byId.set(word.id, word)
      return word
    })
    groups.set(id, {id, name:'韻組' + id, words})
  })
  const categories = new Map([[7, {id:7, name:'全部', words:[...byId.values()]}]])
  return {byId, groups, categories, rules:new Map()}
}

test('兩種組長可行時各半，預覽不推進抽詞或更動原始索引', () => {
  const lexicon = fixture(['花','家','沙','瓜'], ['海','開','來','白'])
  const before = structuredClone(lexicon)
  for (const value of [0, .4999, .5, .9999]) {
    let calls = 0
    const deck = createSingleDeck(lexicon, {limit:8, random:() => calls++ ? .8 : value})
    const first = deck.peek(), count = calls
    assert.equal(first.words.length, value < .5 ? 2 : 4)
    deck.peek().words.pop()
    assert.deepEqual(deck.peek(), first)
    assert.deepEqual(deck.next(), first)
    assert.equal(calls, count)
  }
  assert.deepEqual(lexicon, before)
})

test('按主題 ID 取聯集、去重且隱藏空主題，單選不混入其他主題', () => {
  const lexicon = fixture(['花','家','沙','瓜'], ['來','白'])
  const words = [...lexicon.byId.values()]
  const {categories} = lexicon
  categories.set(12, {id:12, name:'甲', words:words.slice(0,2)})
  categories.set(34, {id:34, name:'乙', words:words.slice(1,4)})
  categories.set(45, {id:45, name:'空', words:[]})
  assert.deepEqual(availableCategories(lexicon), [
    {id:7,name:'全部',count:6}, {id:12,name:'甲',count:2}, {id:34,name:'乙',count:3}
  ])
  for (const categoryIds of [[], [45], [99], [7,99]]) {
    assert.throws(() => createSingleDeck(lexicon, {categoryIds}))
  }
  for (const [categoryIds, size] of [[[12],2], [[12,34],4]]) {
    const deck = createSingleDeck(lexicon, {categoryIds, random:() => .9})
    assert.deepEqual(new Set(deck.next().words.map(w => w.id)), new Set(words.slice(0,size).map(w => w.id)))
    assert.equal(deck.next(), null)
  }
})

test('中文末字與封鎖配對不可放寬，英文同尾字母及中英同韻可以配對', () => {
  for (const pair of [['節拍','跟拍'], ['舞臺','後台']]) {
    assert.equal(createSingleDeck(fixture(pair)).next(), null)
  }
  for (const pair of [['play','day'], ['飛','day']]) {
    assert.equal(createSingleDeck(fixture(pair)).next().words.length, 2)
    const blockedPairs = [[pair[1], pair[0]]]
    assert.equal(createSingleDeck(fixture(pair), {blockedPairs}).peek(), null)
  }
  const blockedPairs = [['花','家']]
  const four = fixture(['花','家','沙','瓜'])
  for (let seed = 1; seed <= 12; seed++) {
    const {words} = createSingleDeck(four, {limit:4, blockedPairs, random:randomSeed(seed)}).next()
    assert.equal(new Set(words.map(w => w.id)).size, 4)
    for (const i of [0,2]) {
      assert.notDeepEqual(new Set([words[i].text, words[i+1].text]), new Set(blockedPairs[0]))
    }
  }
  assert.equal(createSingleDeck(fixture(['海'],['家'])).next(), null)
})

test('固定長度只抽可收尾的組合，無完整解不先交出部分題目', () => {
  const a = ['花','家','沙','瓜','茶','蛙']
  assert.equal(createSingleDeck(fixture(a, ['來']), {limit:8}).next(), null)
  // 若先用掉第二韻組，剩下六詞同韻，無法合法收尾。
  const deck = createSingleDeck(fixture(a, ['來','白']), {limit:8, random:() => .99})
  const groups = [deck.next(), deck.next(), deck.next()]
  assert.deepEqual(groups.map(g => g.groupId), [1,2,1])
  assert.deepEqual(groups.map(g => g.words.length), [4,2,2])
  assert.equal(deck.next(), null)
})

test('8、16、32 小節精準收尾，無限練習跨越 119 詞歷史，逐組同韻、換韻與去重', () => {
  const lexicon = fixture(...Array.from({length:8}, (_, i) =>
    Array.from({length:24}, (_, j) => `group${i}-${j}x`)))
  for (const limit of [8,16,32,Infinity]) {
    const deck = createSingleDeck(lexicon, {limit, random:randomSeed(73)})
    const history = []
    let last
    while (history.length < Math.min(limit, 700)) {
      const {groupId, words} = deck.next()
      assert.notEqual(groupId, last)
      assert.ok([2,4].includes(words.length))
      for (const word of words) {
        assert.equal(word.rhyme_group, groupId)
        assert.ok(!history.slice(-119).includes(word.id))
        history.push(word.id)
      }
      last = groupId
    }
    if (limit !== Infinity) {
      assert.equal(history.length, limit)
      assert.equal(deck.peek(), null)
      assert.equal(deck.next(), null)
    }
  }
})

test('四詞小詞庫可交替重用至 8、16、32 小節與無限模式 5,000 組', () => {
  const lexicon = fixture(['花','家'], ['來','白'])
  for (const limit of [8,16,32,Infinity]) {
    const deck = createSingleDeck(lexicon, {limit, random:randomSeed(91)})
    let previous
    for (let i = 0; i < Math.min(limit / 2, 5000); i++) {
      const {groupId, words} = deck.next()
      assert.notEqual(groupId, previous)
      assert.equal(words.length, 2)
      assert.deepEqual(new Set(words), new Set(lexicon.groups.get(groupId).words))
      previous = groupId
    }
    if (limit !== Infinity) {
      assert.equal(deck.peek(), null)
      assert.equal(deck.next(), null)
    }
  }
})

test('每韻三詞先補未用詞，再依實際使用先後輪替，重讀預覽不消耗歷史', () => {
  const lexicon = fixture(['花','家','沙'], ['來','白','海'])
  for (const limit of [32, Infinity]) {
    const deck = createSingleDeck(lexicon, {limit, random:randomSeed(82)})
    const queues = new Map()
    for (let i = 0; i < 16; i++) {
      const preview = deck.peek()
      assert.deepEqual(deck.peek(), preview)
      const group = deck.next()
      assert.deepEqual(group, preview)
      const {groupId, words} = group
      assert.equal(words.length, 2)
      const ids = words.map(w => w.id)
      const queue = queues.get(groupId)
      if (queue) assert.deepEqual(new Set(ids), new Set(queue.slice(0,2)))
      const all = lexicon.groups.get(groupId).words.map(w => w.id)
      queues.set(groupId, [...all.filter(id => !ids.includes(id)), ...ids])
    }
  }
})

test('循環重用不放寬末字或封鎖，只有單一可用韻組時安全停止', () => {
  const words = ['節拍','跟拍','彩排']
  const blockedPairs = [['彩排','跟拍']]
  const deck = createSingleDeck(fixture(words, ['花','家']), {blockedPairs, random:randomSeed(23)})
  for (let i = 0; i < 40; i++) {
    const group = deck.next()
    const expected = group.groupId === 1 ? ['節拍','彩排'] : ['花','家']
    assert.deepEqual(new Set(group.words.map(w => w.text)), new Set(expected))
  }
  const single = fixture(words)
  assert.equal(createSingleDeck(single, {limit:8, blockedPairs}).next(), null)
  const endless = createSingleDeck(single, {blockedPairs})
  assert.equal(endless.next().words.length, 2)
  assert.equal(endless.peek(), null)
  assert.equal(endless.next(), null)
})
