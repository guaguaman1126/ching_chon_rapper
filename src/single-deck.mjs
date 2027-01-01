import {pairId} from './core.mjs'
import {createPairing, pairEnding} from './rhymes.mjs'

export function availableCategories({categories}) {
  return [...categories.values()].filter(c => c.words.length)
    .map(({id, name, words}) => ({id, name, count: words.length}))
}

export function createSingleDeck(lexicon, {
  categoryIds = availableCategories(lexicon).map(c => c.id),
  limit = Infinity, random = Math.random, blockedPairs = []
} = {}) {
  if (limit !== Infinity && (!Number.isSafeInteger(limit) || limit < 0 || limit % 2)) {
    throw Error('固定題數必須是非負偶數')
  }
  if (!Array.isArray(categoryIds) || !categoryIds.length) throw Error('請選擇主題')
  const allowed = new Set()
  for (const id of categoryIds) {
    const category = lexicon.categories.get(id)
    if (!category?.words.length) throw Error('主題不存在或沒有詞條')
    for (const word of category.words) allowed.add(word.id)
  }
  const endings = new Map()
  for (const [id, group] of lexicon.groups) {
    const words = group.words.filter(word => allowed.has(word.id))
    if (words.length >= 2) endings.set(id, words)
  }

  const blocked = blockedPairs.map(([a, b]) => pairId(a, b))
  const {singlePools, drawSingle} = createPairing(blocked, random)
  let previous = null, remaining = limit / 2, preview
  // One timestamp per ID, updated only when next() commits the preview.
  const history = new Map()
  let position = 0
  const lastUse = word => history.get(word.id) ?? -1

  function oldestPair(words) {
    for (let i = 0; i < words.length - 1; i++) {
      const a = words[i]
      for (let j = i + 1; j < words.length; j++) {
        const b = words[j]
        if (pairEnding(a) !== pairEnding(b) && !blocked.includes(pairId(a.text, b.text))) return [a, b]
      }
    }
  }

  function reuse() {
    let best, pool
    for (const [key, words] of endings) {
      if (key === previous) continue
      const ordered = words.slice().sort((a, b) => lastUse(a) - lastUse(b))
      const pair = oldestPair(ordered)
      if (!pair) continue
      if (!best || lastUse(pair[0]) < lastUse(best[0]) ||
          (lastUse(pair[0]) === lastUse(best[0]) && lastUse(pair[1]) < lastUse(best[1]))) {
        best = pair
        pool = ordered
      }
    }
    if (!best) return null
    if (remaining > 1 && random() >= .5) {
      const second = oldestPair(pool.filter(word => !best.includes(word)))
      // Don't shorten the previous 120-word window just to extend a group.
      if (second && (history.size < 120 || lastUse(second[1]) < position - 119)) return best.concat(second)
    }
    return best
  }

  function draw() {
    const pools = singlePools(endings, history, previous, remaining)
    const fresh = drawSingle(pools, previous, remaining)
    if (fresh) return fresh
    if (remaining !== Infinity && remaining > 1) {
      // Two playable rhymes can alternate pairs to finish any even length.
      if (!history.size && pools.length < 2) return null
      const partial = drawSingle(pools, previous, Infinity)
      if (partial) return partial
    }
    return reuse()
  }

  function peek() {
    if (!remaining) return null
    if (preview === undefined) preview = draw()
    return preview && {groupId: preview[0].rhyme_group, words: preview.slice()}
  }

  function next() {
    const group = peek()
    if (!group) return null
    previous = group.groupId
    remaining -= group.words.length / 2
    for (const word of group.words) history.set(word.id, position++)
    preview = undefined
    return group
  }

  return {peek, next}
}
