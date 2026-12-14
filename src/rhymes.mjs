import {canPair, norm} from './core.mjs'

// Each theme is a view of the existing tags. Keep the opening examples in the default set.
const themeTags = {
  default: ['生活', '口語', '饒舌', '街景'],
  meme: ['社群', '口語'],
  diva: ['饒舌', '情感'],
  kids: ['校園', '飲食', '街景']
}
const kidExclusions = new Set(['啤酒', '餓死', '趕死線', '翹課', '一路翹課', '夜衝', '通宵', '熬夜'])

export function themeWords(cat, themes) {
  if (!themes.length || themes.some(name => !Object.hasOwn(themeTags, name))) {
    throw Error('請至少選擇一個有效的詞庫主題')
  }
  return cat.db.words.filter(word => themes.some(name => {
    if (name === 'kids' && kidExclusions.has(word.text)) return false
    if (name === 'default' && ['限動', '失控', '吃大餐'].includes(word.text)) return true
    return word.tags.some(tag => themeTags[name].includes(tag))
  }))
}

function shuffleList(list, random) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[list[i], list[j]] = [list[j], list[i]]
  }
  return list
}

// Pair the two most frequent distinct suffixes first so a repeated final character
// cannot strand otherwise usable words. Respect explicit exceptions in canPair.
function pairPool(db, words, random) {
  const buckets = new Map()
  for (const word of shuffleList(words, random)) {
    const suffix = [...norm(word.text)].at(-1)
    if (!buckets.has(suffix)) buckets.set(suffix, [])
    buckets.get(suffix).push(word)
  }
  const groups = [...buckets.values()]
  const pairs = []
  while (groups.length > 1) {
    groups.sort((a, b) => b.length - a.length)
    const first = groups[0].pop()
    for (let i = 1; i < groups.length; i++) {
      const index = groups[i].findIndex(other => canPair(db, 'single', first, other))
      if (index < 0) continue
      const [second] = groups[i].splice(index, 1)
      pairs.push(random() < .5 ? [first, second] : [second, first])
      if (!groups[i].length) groups.splice(i, 1)
      break
    }
    if (!groups[0].length) groups.shift()
  }
  return shuffleList(pairs, random)
}

// A finite level must have enough separators for its most frequent rhyme.
// Each intervening pair lets us play up to three more pairs of that rhyme.
function canFinish(pools, selected, count, remaining) {
  const needed = remaining - count
  if (needed === 0) return true
  let total = 0
  for (const pool of pools) total += pool.pairs.length
  if (total < remaining) return false
  return pools.every(pool => {
    const others = total - pool.pairs.length - (pool === selected ? 0 : count)
    const slots = others + (pool === selected ? 0 : 1)
    return needed <= others + 3 * slots
  })
}

export function createRhymeDeck(cat, {random = Math.random, limit = Infinity, themes, opening = []} = {}) {
  if (limit !== Infinity && (!Number.isSafeInteger(limit) || limit < 0 || limit % 2)) {
    throw Error('固定題數必須是非負偶數')
  }
  let remaining = limit / 2
  let previous = null
  let history = []
  let preview = null
  let groupIndex = 0
  let words = themes ? themeWords(cat, themes) : cat.db.words
  const pick = list => list[Math.floor(random() * list.length)]

  function draw() {
    if (!remaining) return null
    const recent = new Set(history)
    const byRhyme = new Map()
    for (const word of words) {
      if (recent.has(word.id)) continue
      if (!byRhyme.has(word.single)) byRhyme.set(word.single, [])
      byRhyme.get(word.single).push(word)
    }
    const pools = []
    for (const [key, group] of byRhyme) {
      if (group.length < 2) continue
      const pairs = pairPool(cat.db, group, random)
      if (pairs.length) pools.push({key, pairs})
    }
    const options = []
    for (const count of [1, 2, 3]) {
      if (count > remaining) break
      const eligible = pools.filter(pool => pool.key !== previous && pool.pairs.length >= count &&
        (remaining === Infinity || canFinish(pools, pool, count, remaining)))
      if (eligible.length) options.push({count, eligible})
    }
    if (!options.length) throw Error('可配對的末韻不足，請調整詞庫或題數')
    const {count, eligible} = pick(options)
    const example = opening[groupIndex]?.map(text => cat.byText.get(text))
    if (example?.length === 2 && example.every(Boolean) && canPair(cat.db, 'single', ...example)) {
      const group = byRhyme.get(example[0].single)
      if (eligible.some(pool => pool.key === example[0].single) && example.every(w => group.includes(w))) {
        const extras = pairPool(cat.db, group.filter(w => !example.includes(w)), random)
        if (extras.length >= count - 1) return example.concat(extras.slice(0, count - 1).flat())
      }
    }
    return pick(eligible).pairs.slice(0, count).flat()
  }

  function peek() {
    preview ??= draw()
    return preview?.slice() ?? null
  }
  function next() {
    const group = peek()
    if (!group) return null
    previous = group[0].single
    remaining -= group.length / 2
    history.push(...group.map(w => w.id))
    if (limit === Infinity) history = history.slice(-119)
    groupIndex++
    preview = null
    return group
  }
  function setThemes(names) {
    words = themeWords(cat, names)
    preview = null
  }
  return {peek, next, setThemes}
}
