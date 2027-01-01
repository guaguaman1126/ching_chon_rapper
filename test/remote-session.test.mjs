import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createRemotePractice} from '../src/session.mjs'
import {randomSeed} from '../src/core.mjs'

const tracks = JSON.parse(readFileSync(new URL('../data/tracks.json', import.meta.url)))
const nicole = tracks.findIndex(track => track.id === 'nicole-kidman')
// Both IDs are odd so a color chosen from database ID parity would fail.
const groups = new Map()
for (const [id, texts] of [[1, ['花','家','沙','瓜']], [3, ['飛機','遊戲','tea','me']]]) {
  groups.set(id, {id, words: texts.map(text => ({id:text, text, rhyme_group:id, is_chinese:/\p{Script=Han}/u.test(text)}))})
}
const categories = new Map([
  [2, {id:2, words:[...groups.values()].flatMap(g => g.words)}],
  [5, {id:5, words:[...groups.values()].flatMap(g => g.words.slice(0, 2))}],
  [7, {id:7, words:groups.get(1).words}],
  [9, {id:9, words:[]}]
])
const lexicon = {groups, categories}

test('Session 與預覽僅使用詞庫韻組，沒有舊版模式和韻鍵', () => {
  const {s} = createRemotePractice(lexicon, randomSeed(9), 8, tracks)
  for (const item of [s, s.rhymeGroup, ...s.rows]) {
    assert.ok(groups.has(item.groupId))
    assert.ok(!('mode' in item))
    assert.ok(!('rhymeKey' in item))
  }
})

test('Session 逐拍比對預覽、韻組位置、交替色與最後四列，固定場精準結束', () => {
  const sizes = new Set()
  for (const bars of [8,16,32,Infinity]) {
    const p = createRemotePractice(lexicon, randomSeed(45), bars, tracks)
    const {s} = p
    assert.deepEqual(s.themes, [2,5,7])
    const step = 60 / s.bpm
    p.play(0)
    const stop = Math.min(bars, 256)
    let lastGroup, lastRows
    for (let i = 0; i < stop; i++) {
      const preview = s.rows.find(row => row.number === i + 1)
      for (let beat = 1; beat <= 4; beat++) {
        p.advance((4 + i * 4 + beat - 1) * step)
        assert.equal(s.currentBar, i + 1)
        assert.equal(s.currentBeat, beat)
        assert.equal(s.startIndex, Math.min(i - i % 2, bars - 4))
        assert.equal(s.rows.length, 4)
        assert.equal(s.words[s.groupPosition - 1], preview.word)
        assert.equal(s.groupId, preview.groupId)
        assert.equal(s.groupId, preview.word.rhyme_group)
        assert.equal(s.colorSlot, preview.colorSlot)
        assert.equal(s.colorSlot, s.group % 2)
      }
      sizes.add(s.groupSize)
      if (lastGroup && lastGroup !== s.rhymeGroup) {
        assert.notEqual(lastGroup.groupId, s.groupId)
        assert.equal(s.groupPosition, 1)
      }
      if (i >= bars - 4) {
        lastRows ??= s.rows
        assert.equal(s.rows, lastRows)
      }
      lastGroup = s.rhymeGroup
    }
    p.advance((4 + stop * 4) * step)
    assert.equal(s.status, bars === Infinity ? 'running' : 'finished')
    assert.equal(s.problem, '')
    assert.equal(s.total, stop * 4)
  }
  assert.deepEqual(sizes, new Set([2,4]))
})

test('一般曲目僅開場前、完成或結束本場後可調速，預備拍、播放及暫停均鎖定', () => {
  const p = createRemotePractice(lexicon, randomSeed(9), 8, tracks)
  const {s} = p
  function checkTempo(locked, value, expected) {
    assert.equal(s.tempoLocked, locked)
    p.set('bpm', value)
    assert.equal(s.bpm, expected)
    assert.equal(s.target.bpm, expected)
  }
  checkTempo(false, 100, 100)
  p.play(0)
  checkTempo(true, 70, 100)
  assert.deepEqual(p.transitions(), [{at:2.4, track:0, bpm:100, offset:0}])
  p.advance(3)
  assert.equal(s.countIn, 0)
  checkTempo(true, 80, 100)
  assert.deepEqual(p.transitions(), [])
  p.pause(3.1)
  checkTempo(true, 90, 100)
  p.play(5)
  checkTempo(true, 110, 100)
  p.advance(p.endTime())
  assert.equal(s.status, 'finished')
  checkTempo(false, 105, 105)
  p.play(50)
  p.pause(51)
  checkTempo(true, 80, 105)
  p.reset()
  checkTempo(false, 95, 95)
})

test('主題僅開場前或完成後可換，固定速度間奏、倒數、暫停續播保留拍點和詞序', () => {
  const p = createRemotePractice(lexicon, randomSeed(9), 8, tracks)
  const {s} = p
  p.setThemes([5])
  p.set('track', nicole)
  p.set('bpm', 100)
  assert.equal(s.bpm, 70.5)
  const step = 60 / s.bpm
  p.play(0)
  for (const beat of [0,12,16]) {
    p.advance(beat * step)
    assert.equal(s.countIn, 16 - beat)
    assert.deepEqual(p.transitions(), [])
    assert.throws(() => p.setThemes([2]), /主題/)
  }
  p.pause(21.5 * step)
  const rows = s.rows
  assert.throws(() => p.setThemes([2]), /主題/)
  assert.deepEqual(s.themes, [5])
  assert.equal(s.groupPosition, 2)
  assert.ok(Math.abs(s.frozen - .5) < 1e-7)
  p.play(50)
  assert.equal(s.rows, rows)
  assert.ok(Math.abs(s.next - (50 + .5 * step)) < 1e-7)
  p.advance(50 + 26.5 * step)
  assert.equal(s.status, 'finished')
  assert.equal(s.tempoLocked, true)
  p.set('bpm', 110)
  assert.equal(s.target.bpm, 70.5)
  p.setThemes([2])
  assert.equal(s.status, 'idle')
  assert.deepEqual(s.themes, [2])
  assert.equal(s.track, nicole)
})

test('單韻或封鎖無解時安全停止，換回可行主題即恢復，重練保留選擇', () => {
  const p = createRemotePractice(lexicon, randomSeed(4), 16, tracks, [['家','花']])
  for (const id of [7,5]) {
    p.setThemes([id])
    p.play(0)
    assert.equal(p.s.status, 'finished')
    assert.match(p.s.problem, /更換主題/)
    assert.deepEqual(p.s.rows, [])
    assert.deepEqual(p.transitions(), [])
    assert.equal(p.s.next, Infinity)
  }
  p.setThemes([2])
  assert.equal(p.s.problem, '')
  p.play(0)
  p.pause(7)
  p.reset()
  assert.deepEqual(p.s.themes, [2])
  assert.deepEqual([p.s.startIndex,p.s.groupPosition,p.s.colorSlot], [0,1,0])
})
