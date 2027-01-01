import {norm, pairId} from './core.mjs'
import {groupForSyllable} from './remote-lexicon.mjs'
import {pairEnding} from './rhymes.mjs'

export function createRemoteLookup({byId, groups, rules}, readingKeys, blockedPairs = []) {
  const known = new Map(), readings = new Map()
  const blocked = new Set(blockedPairs.map(([a, b]) => pairId(a, b)))
  for (const word of byId.values()) {
    const text = norm(word.text)
    known.set(text.toLowerCase(), word)
    if (!word.is_chinese) continue
    const chars = [...text]
    word.zhuyin.trim().split(/\s+/).forEach((syllable, i) => {
      const id = groupForSyllable(rules, syllable)
      if (!id) return
      if (!readings.has(chars[i])) readings.set(chars[i], new Set())
      readings.get(chars[i]).add(id)
    })
  }

  // A final alone cannot distinguish e.g. ㄈㄥ from ㄕㄥ.
  const ambiguous = new Set()
  for (const [key, id] of rules) {
    if (/^[ㄅ-ㄙ][ㄚ-ㄩ]/.test(key) && rules.get(key.slice(1)) !== id) ambiguous.add(key.slice(1))
  }

  return (input, variant = 0) => {
    const raw = norm(input).trim()
    const text = raw.replace(/[\s，。「」！？、…,.!?]/gu, '')
    const word = known.get(raw.toLowerCase()) ?? known.get(text)
    if (!word && !text) return {error:'請輸入要查詢的詞。'}
    if (!word && !/^\p{Script=Han}+$/u.test(text)) return {error:'請輸入中文或詞庫已收錄的英文詞。'}
    const ending = pairEnding(word ?? {text})
    const ids = word ? new Set([word.rhyme_group]) : new Set(readings.get(ending))
    if (!word) {
      for (const key of readingKeys.chars[ending] ?? []) {
        if (!ambiguous.has(key) && rules.has(key)) ids.add(rules.get(key))
      }
    }
    if (!ids.size) return {error:'無法確認「' + ending + '」的讀音，請試試其他詞。'}
    const options = [...ids].map(id => groups.get(id))
    const group = options[variant] ?? options[0]
    const query = word?.text ?? text
    const partners = group.words.filter(other => pairEnding(other) !== ending &&
      !blocked.has(pairId(query, other.text)))
    const note = word ? '' : '依末字讀音推估。'
    const message = note + '「' + query + '」找到 ' + partners.length + ' 個搭檔。'
    return {message, partners, alternatives:options.map(g => g.name)}
  }
}
