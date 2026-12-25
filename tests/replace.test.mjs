import test from 'node:test'
import assert from 'node:assert/strict'
import { SIZE } from '../src/art.ts'
import {
  createProject,
  History,
  MAX_FRAMES,
  metadata,
  planReplacement,
  readProject,
  serialize,
} from '../src/project.ts'

function fixture() {
  const p = createProject()
  p.frames = Array.from({ length: 4 }, () => new Uint8Array(SIZE * SIZE))
  p.frames[0].set([10, 11, 12, 0, 10])
  p.frames[2].set([11, 10, 0, 12])
  p.frames[2][SIZE * SIZE - 1] = 10
  p.frames[3].set([11, 12, 24])
  p.current = 2
  p.fps = 17
  p.colors[10] = p.colors[9]
  return p
}

test('current-frame preview preserves the source, other frames, transparency and same-RGB neighbors', () => {
  const p = fixture()
  const original = structuredClone(p)
  const { matches, affected, frames } = planReplacement(p, 10, 24, 'current')
  assert.equal(matches, 2)
  assert.deepEqual(affected, [2])
  assert.deepEqual(p, original)
  const expected = structuredClone(p)
  expected.frames[2][1] = 24
  expected.frames[2][SIZE * SIZE - 1] = 24
  assert.deepEqual(frames, expected.frames)
  assert.deepEqual(p, original)
})

test('all-frame reindexing between identical colors is one reversible, version-1 edit', () => {
  const p = fixture()
  const before = serialize(p)
  const history = new History()
  const plan = planReplacement(p, 10, 11, 'all')
  assert.equal(plan.matches, 4)
  assert.deepEqual(plan.affected, [0, 2])
  assert.equal(serialize(p), before)
  history.record(structuredClone(p))
  p.frames = plan.frames
  const expected = readProject(before)
  for (const frame of expected.frames)
    for (let i = 0; i < frame.length; i++) if (frame[i] === 10) frame[i] = 11
  assert.deepEqual(p, expected)
  assert.deepEqual(metadata(p), metadata(readProject(before)))
  assert.deepEqual(readProject(serialize(p)), expected)
  const undone = history.move(p)
  assert.equal(serialize(undone), before)
  assert.deepEqual(history.move(undone, true), expected)
})

test('blank frames, absent colors, invalid indices and no-op choices cannot be applied', () => {
  const p = fixture()
  p.current = 1
  const before = serialize(p)
  assert.deepEqual(planReplacement(p, 10, 1, 'current'), { matches: 0, affected: [], frames: null })
  assert.equal(planReplacement(p, 10, 1, 'all').matches, 4)
  assert.equal(planReplacement(p, 23, 1, 'all').frames, null)
  for (const target of [null, 10, 0, -1, 25, 1.5, NaN, Infinity, '1']) {
    assert.deepEqual(planReplacement(p, 10, target, 'all'), {
      matches: 4,
      affected: [0, 2],
      frames: null,
    })
  }
  for (const source of [0, -1, 25, 1.5, NaN, Infinity, '10']) {
    assert.deepEqual(planReplacement(p, source, 1, 'all'), { matches: 0, affected: [], frames: null })
  }
  assert.equal(planReplacement(p, 10, 1, 'other').frames, null)
  assert.equal(serialize(p), before)
})

test('a full 24-frame sheet counts every pixel and keeps frame buffers independent', () => {
  const p = fixture()
  p.source = 'png'
  p.frames = Array.from({ length: MAX_FRAMES }, () => new Uint8Array(SIZE * SIZE).fill(24))
  const plan = planReplacement(p, 24, 1, 'all')
  assert.equal(plan.matches, MAX_FRAMES * SIZE * SIZE)
  assert.equal(plan.affected.length, MAX_FRAMES)
  assert.equal(new Set(plan.frames).size, MAX_FRAMES)
  assert.ok(plan.frames.every((f) => f.every((v) => v === 1)))
  assert.ok(p.frames.every((f) => f.every((v) => v === 24)))
  const restored = readProject(serialize({ ...p, frames: plan.frames }))
  assert.equal(restored.source, 'png')
  assert.deepEqual(restored.frames, plan.frames)
})
