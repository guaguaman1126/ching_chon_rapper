import {norm, pairId} from './core.mjs'

const MAX_SINGLE_PAIRS = 2

function shuffleList(list, random) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[list[i], list[j]] = [list[j], list[i]]
  }
  return list
}

// English words are grouped by sound, never by the last letter.
export const pairEnding = word => word.is_chinese === false ? word.id : [...norm(word.text)].at(-1)

function suffixBuckets(words) {
  const buckets = new Map()
  for (const word of words) {
    const suffix = pairEnding(word)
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
// cannot strand otherwise usable words. Each pool already belongs to one rhyme.
function pairPool(blocked, words, random) {
  const groups = suffixBuckets(shuffleList(words, random))
  const capacity = pairCapacity(groups, words.length)
  const pairs = []
  let constrained
  while (groups.length > 1) {
    groups.sort((a, b) => b.length - a.length)
    const first = groups[0].pop()
    for (let i = 1; i < groups.length; i++) {
      const index = groups[i].findIndex(other => !blocked.length || !blocked.includes(pairId(first.text, other.text)))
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
      if (pairEnding(constrained) === pairEnding(other) || blocked.includes(pairId(constrained.text, other.text))) continue
      const tail = pairPool(blocked, rest.filter(word => word !== other), random)
      if (tail.length + 1 > best.length) best = [[constrained, other], ...tail]
      if (best.length === capacity) return shuffleList(best, random)
    }
    const skipped = pairPool(blocked, rest, random)
    return skipped.length > best.length ? skipped : shuffleList(best, random)
  }
  return shuffleList(pairs, random)
}

// A finite level must have enough separators for its most frequent rhyme.
// Each separator opens one more group. A pool can supply several groups.
function canFinish(pools, selected, count, remaining) {
  const needed = remaining - count
  if (needed === 0 || remaining === Infinity) return true
  const left = selected.capacity - count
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

export function createPairing(blocked, random) {
  const pick = list => list[Math.floor(random() * list.length)]

  function measure(group) {
    // With no manual exceptions, only match the chosen ending, not every pool.
    const pairs = blocked.length ? pairPool(blocked, group, random) : null
    const capacity = pairs?.length ?? pairCapacity(suffixBuckets(group), group.length)
    return {group, capacity, pairs}
  }

  function singlePools(endings, recent, previous, remaining) {
    const pools = []
    for (const [key, words] of endings) {
      if (remaining === Infinity && key === previous) continue
      const group = words.filter(word => !recent.has(word.id))
      if (group.length < 2) continue
      const pool = measure(group)
      if (pool.capacity) pools.push({key, ...pool})
    }
    return pools
  }

  function takePairs(pool, count) {
    const pairs = pool.pairs ?? pairPool(blocked, pool.group, random)
    return pairs.slice(0, count).flat()
  }

  function drawSingle(pools, previous, remaining) {
    const options = []
    for (let count = 1; count <= Math.min(MAX_SINGLE_PAIRS, remaining); count++) {
      const eligible = pools.filter(pool => pool.key !== previous && pool.capacity >= count &&
        canFinish(pools, pool, count, remaining))
      if (eligible.length) options.push({count, eligible})
    }
    if (!options.length) return null
    const {count, eligible} = pick(options)
    return takePairs(pick(eligible), count)
  }

  return {singlePools, drawSingle}
}
