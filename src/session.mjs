import {availableCategories, createSingleDeck} from './single-deck.mjs'

export function createRemotePractice(lexicon, random = Math.random, bars = 16, trackList, blockedPairs = []) {
  const click = trackList.findIndex(t => t.id === 'click')
  const target = {bpm: 90, track: 0}
  const s = {
    target,
    get audioTrack() { return this.countIn && trackList[this.track].introBeats === undefined ? click : this.track },
    get ready() { return this.status === 'idle' || this.status === 'finished' },
    get tempoLocked() { return !this.ready || trackList[this.track].tempoLocked === true },
    get bar() { return Math.min(this.bars, Math.floor(this.total / 4) + 1) },
    get currentBar() { return this.bar },
    get currentBeat() { return this.beat + 1 },
    get words() { return this.rhymeGroup?.words ?? [] },
    get groupId() { return this.rhymeGroup?.groupId },
    get groupSize() { return this.words.length },
    get groupPosition() { return this.rhymeGroup ? this.line + 1 : 0 },
    get colorSlot() { return this.group % 2 },
    get startIndex() { return (this.rows[0]?.number ?? 1) - 1 }
  }
  let deck
  function stopForWords() {
    Object.assign(s, {
      status: 'finished', problem: '找不到可配對的詞，請更換主題或調整練習長度。',
      next: Infinity, frozen: 0, countIn: 0, line: 0, rhymeGroup: null, rows: []
    })
  }
  function prepare(limit, themes) {
    if (![8, 16, 32, Infinity].includes(limit)) throw Error('無效的練習長度')
    const nextDeck = createSingleDeck(lexicon, {random, limit, categoryIds: themes, blockedPairs})
    Object.assign(s, target, {
      status: 'idle', problem: '', bars: limit, themes: [...themes], rhymeGroup: nextDeck.next(),
      group: 0, line: 0, beat: 0, total: 0, trackBeat: 0, countIn: 0,
      start: 0, next: 0, frozen: 0
    })
    deck = nextDeck
    if (!s.rhymeGroup) return stopForWords()
    prepareRows()
  }
  function reset() {
    if (s.status === 'running') throw Error('請先暫停練習')
    prepare(s.bars, s.themes)
  }

  // The four-row window advances two lines at a time, independently of rhyme changes.
  function rowsFor({words, groupId}, group, first, count, number) {
    return words.slice(first, first + count).map((word, i) => ({
      word, group, number: number + i, groupId, colorSlot: group % 2
    }))
  }
  function prepareRows() {
    // ponytail: keep the last four rows once the final bar is at the bottom.
    if (s.bar > s.bars - 2) return
    const first = s.line - s.line % 2
    const number = s.bar - s.line % 2
    s.rows = rowsFor(s.rhymeGroup, s.group, first, 4, number)
    if (s.rows.length === 2) {
      const upcoming = deck.peek()
      if (!upcoming) return stopForWords()
      s.rows.push(...rowsFor(upcoming, s.group + 1, 0, 2, number + 2))
    }
  }
  prepare(bars, availableCategories(lexicon).map(category => category.id))

  function advance(now) {
    if (s.status !== 'running') return
    while (now + 1e-9 >= s.next) {
      s.start = s.next
      s.next = s.start + 60 / s.bpm
      s.trackBeat++
      s.beat = (s.beat + 1) % 4
      if (s.countIn) {
        s.countIn--
        if (!s.countIn && trackList[s.track].introBeats === undefined) s.trackBeat = 0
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
      s.line++
      if (s.line === s.words.length) {
        s.rhymeGroup = deck.next()
        if (!s.rhymeGroup) return stopForWords()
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
    if (s.problem) return
    if (s.status === 'idle') s.countIn = trackList[s.track].introBeats ?? 4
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
    if (key === 'bars') {
      if (!s.ready) throw Error('無效的練習設定，請在開場前選擇長度')
      if (s.bars !== value) prepare(value, s.themes)
      return
    }
    const valid = key === 'bpm' ? Number.isFinite(value) && value >= 70 && value <= 110 :
      key === 'track' && Number.isInteger(value) && value >= 0 && value < trackList.length
    if (!valid) throw Error('無效的練習設定')
    if (key === 'bpm' && s.tempoLocked) return
    if (key === 'track') {
      if (!s.ready) throw Error('請在開場前或結束本場後換曲')
      target.bpm = s.bpm = trackList[value].bpm
    }
    target[key] = s[key] = value
  }
  function setThemes(ids) {
    if (!s.ready) throw Error('請在開場前或結束本場後更換主題')
    if (s.themes.length === ids.length && s.themes.every((id, i) => id === ids[i])) return
    prepare(s.bars, ids)
  }

  function endTime() {
    if (s.status !== 'running' || s.bars === Infinity) return Infinity
    return s.next + (s.countIn + s.bars * 4 - s.total - 1) * 60 / s.bpm
  }

  // Only tracks without their own intro need a handoff from the count-in click.
  function transitions() {
    if (s.status !== 'running' || s.audioTrack === s.track) return []
    return [{at: s.next + (s.countIn - 1) * 60 / s.bpm, track: s.track, bpm: s.bpm, offset: 0}]
  }
  return {s, advance, play, pause, reset, phase, set, setThemes, transitions, endTime}
}
