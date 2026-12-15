import {canPair, norm} from './core.mjs'

// Probability per group. Single rhyme takes the remaining probability.
export const DOUBLE_PROBABILITY = 0.5
const MAX_SINGLE_PAIRS = 2

// Each theme is a view of the existing tags. Keep the opening examples in the default set.
const themeTags = {
  default: ['生活', '口語', '饒舌', '街景'],
  meme: ['社群', '口語'],
  diva: ['饒舌', '情感'],
  kids: ['校園', '飲食', '街景']
}
const kidExclusions = new Set(['啤酒', '餓死', '趕死線', '翹課', '一路翹課', '夜衝', '通宵', '熬夜'])
export const practiceDefaults = {
  themes: Object.keys(themeTags),
  opening: [['夜唱', '不散場'], ['限動', '失控'], ['開麥', '不用彩排'], ['下班', '吃大餐']]
}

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

function suffixBuckets(words) {
  const buckets = new Map()
  for (const word of words) {
    const suffix = [...norm(word.text)].at(-1)
    if (!buckets.has(suffix)) buckets.set(suffix, [])
    buckets.get(suffix).push(word)
  }
  return [...buckets.values()]
}

// Each pair needs two words, and at least one outside the largest suffix bucket.
function pairCapacity(groups, size) {
  const largest = Math.max(0, ...groups.map(group => group.length))
  return Math.min(Math.floor(size / 2), size - largest)
}

// Match the two most frequent suffixes first so repeated final characters
// cannot strand otherwise usable words. Respect explicit exceptions in canPair.
function pairPool(db, words, random) {
  const groups = suffixBuckets(shuffleList(words, random))
  const capacity = pairCapacity(groups, words.length)
  const pairs = []
  let constrained
  while (groups.length > 1) {
    groups.sort((a, b) => b.length - a.length)
    const first = groups[0].pop()
    for (let i = 1; i < groups.length; i++) {
      const index = groups[i].findIndex(other => canPair(db, 'single', first, other))
      if (index < 0) {
        constrained = first
        continue
      }
      const [second] = groups[i].splice(index, 1)
      pairs.push(random() < .5 ? [first, second] : [second, first])
      if (!groups[i].length) groups.splice(i, 1)
      break
    }
    if (!groups[0].length) groups.shift()
  }
  // A blocked edge can spoil a greedy matching. Try matching its endpoint
  // first (or omitting it) only when the greedy result fell short.
  if (constrained && pairs.length < capacity) {
    const rest = words.filter(word => word !== constrained)
    let best = pairs
    for (const other of rest) {
      if (!canPair(db, 'single', constrained, other)) continue
      const tail = pairPool(db, rest.filter(word => word !== other), random)
      if (tail.length + 1 > best.length) best = [[constrained, other], ...tail]
      if (best.length === capacity) return shuffleList(best, random)
    }
    const skipped = pairPool(db, rest, random)
    return skipped.length > best.length ? skipped : shuffleList(best, random)
  }
  return shuffleList(pairs, random)
}

// A finite level must have enough separators for its most frequent rhyme.
// Each separator opens one more group. A pool can supply several groups.
function canFinish(pools, selected, count, remaining, left = selected.capacity - count) {
  const needed = remaining - count
  if (needed === 0 || remaining === Infinity) return true
  let total = left
  for (const pool of pools) {
    if (pool !== selected) total += pool.capacity
  }
  if (total < needed) return false
  return pools.every(pool => {
    const others = total - (pool === selected ? left : pool.capacity)
    const slots = others + (pool === selected ? 0 : 1)
    return needed <= others + MAX_SINGLE_PAIRS * slots
  })
}

// Only rebuild the theme-specific indexes when the selection changes.
function candidates(cat, themes) {
  const words = themes ? themeWords(cat, themes) : cat.db.words
  const allowed = new Set(words)
  const endings = new Map()
  const doubles = []
  for (const word of words) {
    if (!endings.has(word.single)) endings.set(word.single, [])
    endings.get(word.single).push(word)
    for (const partner of cat.partners(word, 'double')) {
      if (word.id < partner.id && allowed.has(partner)) doubles.push([word, partner])
    }
  }
  return {allowed, endings, doubles}
}

export function createRhymeDeck(cat, {
  random = Math.random, limit = Infinity, themes, opening = [], doubleProbability = DOUBLE_PROBABILITY
} = {}) {
  if (limit !== Infinity && (!Number.isSafeInteger(limit) || limit < 0 || limit % 2)) {
    throw Error('固定題數必須是非負偶數')
  }
  if (!Number.isFinite(doubleProbability) || doubleProbability < 0 || doubleProbability > 1) {
    throw Error('雙押機率必須介於 0 與 1 之間')
  }
  let remaining = limit / 2
  let previous = null
  let history = []
  let preview = null
  let groupIndex = 0
  let available = candidates(cat, themes)
  const pick = list => list[Math.floor(random() * list.length)]

  function measure(group) {
    // With no manual exceptions, only match the chosen ending, not every pool.
    const pairs = cat.db.blocked.length ? pairPool(cat.db, group, random) : null
    const capacity = pairs?.length ?? pairCapacity(suffixBuckets(group), group.length)
    return {group, capacity, pairs}
  }

  function singlePools(recent) {
    const pools = []
    for (const [key, words] of available.endings) {
      if (remaining === Infinity && key === previous) continue
      const group = words.filter(word => !recent.has(word.id))
      if (group.length < 2) continue
      const pool = measure(group)
      if (pool.capacity) pools.push({key, ...pool})
    }
    return pools
  }

  // A double or opening pair may consume two rare suffixes. Recheck the actual
  // remaining capacity instead of subtracting one from the best single matching.
  function afterPair(pool, pair) {
    return measure(pool.group.filter(word => !pair.includes(word)))
  }
  function takePairs(pool, count) {
    if (!count) return []
    const pairs = pool.pairs ?? pairPool(cat.db, pool.group, random)
    return pairs.slice(0, count).flat()
  }

  function drawSingle(pools, example) {
    const options = []
    for (let count = 1; count <= Math.min(MAX_SINGLE_PAIRS, remaining); count++) {
      const eligible = pools.filter(pool => pool.key !== previous && pool.capacity >= count &&
        canFinish(pools, pool, count, remaining))
      if (eligible.length) options.push({count, eligible})
    }
    if (!options.length) return null
    const {count, eligible} = pick(options)
    if (example && canPair(cat.db, 'single', ...example)) {
      const pool = eligible.find(pool => pool.key === example[0].single)
      if (pool) {
        const extras = afterPair(pool, example)
        const left = extras.capacity - (count - 1)
        if (left >= 0 && canFinish(pools, pool, count, remaining, left)) {
          return example.concat(takePairs(extras, count - 1))
        }
      }
    }
    return takePairs(pick(eligible), count)
  }

  function drawDouble(recent, pools, example) {
    function fits(pair) {
      if (remaining === Infinity || remaining === 1) return true
      const pool = pools.find(pool => pool.key === pair[0].single)
      return pool && canFinish(pools, pool, 1, remaining, afterPair(pool, pair).capacity)
    }
    if (example && canPair(cat.db, 'double', ...example) && fits(example)) return example
    const pairs = available.doubles.filter(([a, b]) =>
      a.single !== previous && !recent.has(a.id) && !recent.has(b.id))
    while (pairs.length) {
      const index = Math.floor(random() * pairs.length)
      const [pair] = pairs.splice(index, 1)
      if (fits(pair)) return random() < .5 ? pair : [pair[1], pair[0]]
    }
    return null
  }

  function draw() {
    if (!remaining) return null
    const preferDouble = random() < doubleProbability
    const recent = new Set(history)
    const preset = opening[groupIndex]?.map(text => cat.byText.get(text))
    const example = preset?.length === 2 && preset.every(word => available.allowed.has(word) &&
      word.single !== previous && !recent.has(word.id)) ? preset : null
    // Any legal double is also a legal single. Finite levels therefore only
    // need the capacity by final syllable to prove a completion exists.
    let pools = remaining === Infinity ? null : singlePools(recent)
    for (const mode of preferDouble ? ['double', 'single'] : ['single', 'double']) {
      if (mode === 'single') pools ??= singlePools(recent)
      const words = mode === 'double' ? drawDouble(recent, pools, example) : drawSingle(pools, example)
      if (words) return {mode, rhymeKey: words[0][mode], words}
    }
    throw Error('可配對的末韻不足，請調整詞庫或題數')
  }

  function peek() {
    preview ??= draw()
    if (!preview) return null
    // Preserve the word-array API and keep mutable preview copies out of the cache.
    const {words, mode, rhymeKey} = preview
    return Object.assign(words.slice(), {mode, rhymeKey})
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
    available = candidates(cat, names)
    preview = null
  }
  return {peek, next, setThemes}
}
