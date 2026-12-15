import {createRhymeDeck} from './rhymes.mjs'

const opening = [['夜唱', '不散場'], ['限動', '失控'], ['開麥', '不用彩排'], ['下班', '吃大餐']]

export function createPractice(cat, random = Math.random, bars = 16) {
  const target = {bpm: 90, track: 0}
  const s = {
    target,
    get audioTrack() { return this.countIn ? 3 : this.track }, // Existing four-beat metronome.
    get bar() { return Math.min(this.bars, Math.floor(this.total / 4) + 1) },
    get mode() { return this.words.mode },
    get rhymeKey() { return this.words.rhymeKey }
  }
  let deck
  function prepare(limit, themes) {
    if (![8, 16, 32, Infinity].includes(limit)) throw Error('無效的練習長度')
    const nextDeck = createRhymeDeck(cat, {random, themes, opening, limit})
    Object.assign(s, target, {
      status: 'idle', bars: limit, themes: [...themes], words: nextDeck.next(),
      group: 0, line: 0, beat: 0, total: 0, trackBeat: 0, countIn: 0,
      start: 0, next: 0, frozen: 0
    })
    deck = nextDeck
    prepareRows()
  }
  function reset() {
    if (s.status === 'running') throw Error('請先暫停練習')
    prepare(s.bars, s.themes)
  }

  // The four-row window advances two lines at a time, independently of rhyme changes.
  function rowsFor(words, group, first, count, number) {
    return words.slice(first, first + count).map((word, i) => ({
      word, group, number: number + i, mode: words.mode, rhymeKey: words.rhymeKey
    }))
  }
  function prepareRows() {
    // ponytail: keep the last four rows once the final bar is at the bottom.
    if (s.bar > s.bars - 2) return
    const first = s.line - s.line % 2
    const number = s.bar - s.line % 2
    s.rows = rowsFor(s.words, s.group, first, 4, number)
    if (s.rows.length === 2) {
      s.rows.push(...rowsFor(deck.peek(), s.group + 1, 0, 2, number + 2))
    }
  }
  prepare(bars, ['default', 'meme', 'diva', 'kids'])

  function advance(now) {
    if (s.status !== 'running') return
    while (now + 1e-9 >= s.next) {
      s.start = s.next
      s.bpm = target.bpm
      s.next = s.start + 60 / s.bpm
      s.trackBeat++
      s.beat = (s.beat + 1) % 4
      if (s.countIn) {
        s.countIn--
        if (!s.countIn) {
          s.track = target.track
          s.trackBeat = 0
        }
        continue
      }
      s.total++
      if (s.beat) continue
      // Keep the last word visible. There is no next bar or track switch here.
      if (s.total === s.bars * 4) {
        s.status = 'finished'
        s.next = Infinity
        s.frozen = 0
        return
      }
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
    if (s.status === 'finished') reset()
    if (s.status === 'idle') s.countIn = 4
    s.status = 'running'
    s.start = at - s.frozen * 60 / s.bpm
    s.next = s.start + 60 / s.bpm
  }
  function pause(at) {
    if (s.status !== 'running') return
    advance(at)
    if (s.status === 'finished') return
    s.frozen = phase(at)
    s.status = 'paused'
  }
  function set(key, value) {
    const ready = s.status === 'idle' || s.status === 'finished'
    if (key === 'bars') {
      if (!ready) throw Error('無效的練習設定，請在開場前選擇長度')
      if (s.bars !== value) prepare(value, s.themes)
      return
    }
    const valid = key === 'bpm' ? value >= 75 && value <= 110 :
      key === 'track' && value >= 0 && value <= 3
    if (!Number.isInteger(value) || !valid) throw Error('無效的練習設定')
    target[key] = value
    if (ready) s[key] = value
  }
  function setThemes(names) {
    if (s.themes.join() === names.join()) return
    if (s.status === 'idle' || s.status === 'finished') return prepare(s.bars, names)
    deck.setThemes(names)
    s.themes = [...names]
    prepareRows()
  }

  // The current beat keeps its duration. Pending tempo changes start on the next beat.
  function endTime() {
    if (s.status !== 'running' || s.bars === Infinity) return Infinity
    return s.next + (s.countIn + s.bars * 4 - s.total - 1) * 60 / target.bpm
  }

  // A simultaneous bar and tempo change needs just one onset at the new tempo.
  function transitions() {
    if (s.status !== 'running' || s.total + 1 >= s.bars * 4) return []
    const plan = []
    const swap = s.audioTrack !== target.track && s.bar < s.bars
    if (s.bpm !== target.bpm && !(swap && s.beat === 3)) {
      plan.push({at: s.next, track: s.audioTrack, bpm: target.bpm, offset: s.trackBeat + 1})
    }
    if (swap) plan.push({at: s.next + (3 - s.beat) * 60 / target.bpm, track: target.track, bpm: target.bpm, offset: 0})
    return plan
  }
  return {s, advance, play, pause, reset, phase, set, setThemes, transitions, endTime}
}
