import test from 'node:test'
import assert from 'node:assert/strict'
import { generate, KINDS, line, SIZE, THEMES, palette } from '../src/art.ts'
import {
  createProject,
  duplicate,
  fill,
  History,
  MAX_FRAMES,
  metadata,
  readProject,
  removeFrame,
  serialize,
} from '../src/project.ts'
import { detect, dictionaries, languages, translate } from '../src/i18n.ts'

for (const kind of KINDS) {
  test(kind + ' reproduces pixels and produces distinct, bounded animation frames', () => {
    for (const seed of [0, 1, 123, 4820, 999999]) {
      const frames = generate(kind, seed)
      assert.deepEqual(generate(kind, seed), frames)
      assert.notDeepEqual(generate(kind, seed + 4), frames)
      assert.equal(frames.length, 6)
      assert.equal(new Set(frames.map((f) => f.join(','))).size, 6)
      for (const f of frames) {
        assert.equal(f.length, SIZE * SIZE)
        assert.ok(f.some(Boolean))
        assert.ok(f.every((i) => i >= 0 && i <= 24))
        assert.equal(f.includes(0), kind !== 'tile')
        if (kind !== 'tile') assert.equal(f[0], 0)
      }
    }
  })
}

test('every palette defines 24 valid swatches', () => {
  THEMES.forEach((_, i) => {
    const ramp = palette(i)
    assert.equal(ramp.length, 24)
    for (const value of ramp) assert.match(value, /^#[0-9a-f]{6}$/)
  })
})

test('fast pencil paths cover every column and include both endpoints', () => {
  const points = []
  line(11, 12, 5, 9, (x, y) => points.push([x, y]))
  assert.deepEqual(points[0], [11, 12])
  assert.deepEqual(points.at(-1), [5, 9])
  assert.equal(new Set(points.map((p) => p[0])).size, 7)
})

test('bucket stays within 4-connected pixels and respects row edges', () => {
  const frame = new Uint8Array(SIZE * SIZE).fill(1)
  for (const i of [SIZE - 2, SIZE - 1, SIZE, 2 * SIZE - 1, 3 * SIZE - 2]) frame[i] = 0
  fill(frame, SIZE - 2, 4)
  assert.equal(frame[SIZE - 1], 4)
  assert.equal(frame[2 * SIZE - 1], 4)
  assert.equal(frame[SIZE], 0)
  assert.equal(frame[3 * SIZE - 2], 0)
  fill(frame, SIZE - 2, 4)
  fill(frame, 0, 8)
  assert.ok(!frame.includes(1))
})

test('copies are independent and inserted immediately after selection, frame bounds hold', () => {
  const p = createProject()
  const second = p.frames[1]
  duplicate(p)
  assert.equal(p.current, 1)
  assert.deepEqual(p.frames[1], p.frames[0])
  p.frames[1][0] = 2
  assert.equal(p.frames[0][0], 0)
  duplicate(p, true)
  assert.ok(!p.frames[2].some(Boolean))
  assert.equal(p.frames[3], second)
  for (let i = 0; i < 30; i++) duplicate(p)
  assert.equal(p.frames.length, MAX_FRAMES)
  for (let i = 0; i < 30; i++) removeFrame(p)
  assert.equal(p.frames.length, 1)
  assert.equal(p.current, 0)
})

test('undo/redo restores project snapshots and branches discard redo', () => {
  const h = new History(),
    p = createProject(),
    next = createProject('chest', 43)
  h.record(p)
  assert.equal(h.move(next), p)
  assert.equal(h.move(p, true), next)
  h.move(next)
  h.record(p)
  assert.equal(h.future.length, 0)
  assert.equal(h.move(next, true), next)
  for (let i = 0; i < 80; i++) h.record(p)
  assert.equal(h.past.length, 64)
})

test('autosave validates malformed frames, palettes and invalid metadata', () => {
  const p = createProject()
  assert.deepEqual(readProject(serialize(p)), p)
  for (const change of [
    { current: -1 },
    { fps: 1.3 },
    { colors: [] },
    { kind: 'other' },
    { seed: 1e8 },
    { frames: [] },
    { frames: [Array(SIZE * SIZE).fill(25)] },
    { colors: Array(24).fill('red') },
  ]) {
    assert.throws(() => readProject(JSON.stringify({ ...JSON.parse(serialize(p)), ...change })))
  }
})

test('sheet metadata describes a horizontal strip in timeline order', () => {
  const p = createProject('crystal', 123)
  p.fps = 8
  duplicate(p)
  const info = metadata(p)
  assert.equal(info.width, 7 * 48)
  assert.equal(info.height, 48)
  assert.equal(info.image, 'pixelforge-crystal-123-sheet.png')
  info.frames.forEach((f, index) =>
    assert.deepEqual(f, { index, x: index * 48, y: 0, w: 48, h: 48, durationMs: 125 }),
  )
})

test('first supported language wins, explicit script takes precedence over region', () => {
  for (const [tags, expected] of [
    [['fr', 'zh-Hant-CN', 'en'], 'zh-TW'],
    [['zh-Hans-HK'], 'zh-CN'],
    [['zh_SG'], 'zh-CN'],
    [['zh-HK'], 'zh-TW'],
    [['zh-MO'], 'zh-TW'],
    [['zh-TW'], 'zh-TW'],
    [['zh'], 'zh-CN'],
    [['zh-CN'], 'zh-CN'],
    [['ko-KR'], 'ko'],
    [['pt', 'es-419'], 'es'],
    [['en-GB', 'ja'], 'en'],
    [['de-DE', 'JA-jp'], 'ja'],
    [['fr', 'it'], 'en'],
    [[], 'en'],
  ])
    assert.equal(detect(null, tags), expected)
  assert.equal(detect('invalid', ['it'], 'ja-JP'), 'ja')
  assert.equal(detect('es', ['zh-Hant'], 'en-US'), 'es')
})

test('all locales have complete keys, strings, and substitution tokens', () => {
  assert.deepEqual(Object.keys(languages), ['en', 'zh-CN', 'zh-TW', 'ja', 'ko', 'es'])
  const entries = Object.entries(dictionaries.en)
  const tokens = (value) => (value.match(/\{\w+\}/g) ?? []).sort()
  for (const locale of Object.keys(languages)) {
    const dict = dictionaries[locale]
    assert.deepEqual(Object.keys(dict).sort(), Object.keys(dictionaries.en).sort())
    for (const [key, value] of entries) {
      assert.ok(dict[key].trim(), locale + ' ' + key)
      assert.deepEqual(tokens(dict[key]), tokens(value), locale + ' ' + key)
      assert.doesNotMatch(translate(locale, key, { n: 3, hex: '#ffcc00' }), /undefined|\{|\}/)
    }
  }
})
test('a missing or empty translation falls back to English', () => {
  const original = dictionaries.es.frame
  try {
    delete dictionaries.es.frame
    assert.equal(translate('es', 'frame', { n: 7 }), 'Frame 7')
    dictionaries.es.frame = ''
    assert.equal(translate('es', 'frame', { n: 4 }), 'Frame 4')
  } finally {
    dictionaries.es.frame = original
  }
})
