import {finalOf} from './core.mjs'

const tables = [
  ['words', 'id', 'id,text,zhuyin,rhyme_group,is_chinese'],
  ['categories', 'id', 'id,name'],
  ['word_categories', 'word_id,category_id', 'word_id,category_id'],
  ['rhyme_groups', 'id', 'id,name'],
  ['rhyme_rules', 'rhyme_key', 'rhyme_key,group_id']
]

function check(valid, message) {
  if (!valid) throw new Error(message)
}

async function readTable({url, key, fetchImpl = fetch}, [table, order, select]) {
  const endpoint = new URL('/rest/v1/' + table, url)
  const rows = []
  let total
  do {
    endpoint.search = new URLSearchParams({select, order, limit: 500, offset: rows.length})
    const response = await fetchImpl(endpoint.href, {
      headers: {apikey: key, Prefer: 'count=exact'},
      cache: 'no-store',
      signal: AbortSignal.timeout(15000)
    })
    check(response.ok, table + ' 讀取失敗：HTTP ' + response.status)
    const page = await response.json()
    check(Array.isArray(page) && page.length > 0, table + ' 空白或格式錯誤')
    // The server may cap the page size below the requested limit.
    const range = response.headers.get('content-range')?.match(/^(\d+)-(\d+)\/(\d+)$/)
    check(range && +range[1] === rows.length && +range[2] === rows.length + page.length - 1,
      table + ' 分頁範圍錯誤')
    total ??= +range[3]
    check(Number.isSafeInteger(total) && total === +range[3] && +range[2] < total,
      table + ' 分頁總數錯誤')
    rows.push(...page)
  } while (rows.length < total)
  return rows
}

const nonblank = value => typeof value === 'string' && value.trim().length > 0

function buckets(rows, table) {
  const result = new Map(), names = new Set()
  for (const {id, name} of rows) {
    check(Number.isSafeInteger(id) && !result.has(id) && nonblank(name) && !names.has(name),
      table + ' 名稱或 ID 無效或重複')
    names.add(name)
    result.set(id, {id, name, words: []})
  }
  return result
}

// For a word outside the lexicon, the caller supplies its last syllable.
export function groupForSyllable(rules, syllable) {
  const ending = finalOf(syllable)
  return rules.get(syllable.replace(/[˙ˊˇˋ]/g, '')) ?? rules.get(ending)
}

function indexLexicon([words, topics, links, rhymes, mappings]) {
  const categories = buckets(topics, 'categories')
  const groups = buckets(rhymes, 'rhyme_groups')
  const rules = new Map(), byId = new Map(), texts = new Set()
  for (const {rhyme_key, group_id} of mappings) {
    check(nonblank(rhyme_key) && !rules.has(rhyme_key) && groups.has(group_id), '韻組規則無效或重複')
    rules.set(rhyme_key, group_id)
  }
  const covered = new Set(rules.values())
  for (const id of groups.keys()) {
    check(id >= 1 && id <= 16 && covered.has(id), '韻組 ID 無效或缺少規則')
  }

  for (const word of words) {
    const {id, text, zhuyin, rhyme_group, is_chinese} = word
    check(typeof id === 'string' && /^w\d{4,}$/.test(id) && !byId.has(id) &&
      nonblank(text) && !texts.has(text), '詞條或 ID 無效或重複')
    check(groups.has(rhyme_group) && typeof is_chinese === 'boolean', id + ' 韻組或語言無效')
    if (is_chinese) {
      check(nonblank(zhuyin), id + ' 缺少注音')
      const syllables = zhuyin.trim().split(/\s+/)
      check(syllables.length === [...text].length, id + ' 字數與音節數不符')
      const group = groupForSyllable(rules, syllables.pop())
      syllables.forEach(finalOf)
      check(group === rhyme_group, id + ' 注音與韻組不符')
    } else {
      check(zhuyin === null, id + ' 英文詞不應有注音')
    }
    byId.set(id, word)
    texts.add(text)
    groups.get(rhyme_group).words.push(word)
  }

  const memberships = new Map()
  for (const {word_id, category_id} of links) {
    const topic = categories.get(category_id)
    check(topic && byId.has(word_id), '主題關聯不存在')
    if (!memberships.has(word_id)) memberships.set(word_id, new Set())
    const ids = memberships.get(word_id)
    check(!ids.has(category_id), '主題關聯重複')
    ids.add(category_id)
    topic.words.push(byId.get(word_id))
  }
  check(memberships.size === byId.size, '詞條缺少主題')
  return {byId, groups, categories, rules}
}

export async function loadLexicon(options) {
  check(/^sb_publishable_[\w-]+$/.test(options.key), '需要 Supabase 公開金鑰')
  return indexLexicon(await Promise.all(tables.map(table => readTable(options, table))))
}
