import {createRhymeDeck} from './rhymes.mjs'

const opening = [['夜唱', '不散場'], ['限動', '失控'], ['開麥', '不用彩排'], ['下班', '吃大餐']]

export function createPractice(cat, random = Math.random) {
  const target = {bpm: 90, track: 0}
  const s = {
    ...target, target, status: 'idle', themes: ['default'],
    group: 0, line: 0, beat: 0, total: 0, trackBeat: 0,
    start: 0, next: 0, frozen: 0
  }
  let deck
  function prepare(themes) {
    const nextDeck = createRhymeDeck(cat, {random, themes, opening})
    s.words = nextDeck.next()
    deck = nextDeck
  }

  // The four-row window advances two lines at a time, independently of rhyme changes.
  function prepareRows() {
    const first = s.line - s.line % 2
    s.rows = s.words.slice(first, first + 4).map((word, i) => ({
      word, group: s.group, number: first + i + 1
    }))
    if (s.rows.length === 2) {
      const following = deck.peek()
      s.rows.push(...following.slice(0, 2).map((word, i) => ({
        word, group: s.group + 1, number: i + 1
      })))
    }
  }
  prepare(s.themes)
  prepareRows()

  function advance(now) {
    if (s.status !== 'running') return
    while (now + 1e-9 >= s.next) {
      s.start = s.next
      s.bpm = target.bpm
      s.next = s.start + 60 / s.bpm
      s.total++
      s.trackBeat++
      s.beat = (s.beat + 1) % 4
      if (s.beat) continue
      if (s.track !== target.track) {
        s.track = target.track
        s.trackBeat = 0
      }
      s.line++
      if (s.line === s.words.length) {
        s.words = deck.next()
        s.group++
        s.line = 0
      }
      if (s.line % 2 === 0) prepareRows()
    }
  }
  function phase(now) {
    return s.status === 'running' ? Math.min(1, Math.max(0, (now - s.start) * s.bpm / 60)) : s.frozen
  }
  function play(at) {
    if (s.status === 'running') return
    s.status = 'running'
    s.start = at - s.frozen * 60 / s.bpm
    s.next = s.start + 60 / s.bpm
  }
  function pause(at) {
    if (s.status !== 'running') return
    advance(at)
    s.frozen = phase(at)
    s.status = 'paused'
  }
  function set(key, value) {
    const valid = key === 'bpm' ? value >= 75 && value <= 110 :
      key === 'track' && value >= 0 && value <= 3
    if (!Number.isInteger(value) || !valid) throw Error('無效的練習設定')
    target[key] = value
    if (s.status === 'idle') s[key] = value
  }
  function setThemes(names) {
    if (s.themes.join() === names.join()) return
    if (s.status === 'idle') prepare(names)
    else deck.setThemes(names)
    s.themes = [...names]
    prepareRows()
  }

  // A simultaneous bar and tempo change needs just one onset at the new tempo.
  function transitions() {
    if (s.status !== 'running') return []
    const plan = []
    const swap = s.track !== target.track
    if (s.bpm !== target.bpm && !(swap && s.beat === 3)) {
      plan.push({at: s.next, track: s.track, bpm: target.bpm, offset: s.trackBeat + 1})
    }
    if (swap) plan.push({at: s.next + (3 - s.beat) * 60 / target.bpm, track: target.track, bpm: target.bpm, offset: 0})
    return plan
  }
  return {s, advance, play, pause, phase, set, setThemes, transitions}
}
