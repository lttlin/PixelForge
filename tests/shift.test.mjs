import test from 'node:test'
import assert from 'node:assert/strict'
import { SIZE } from '../src/art.ts'
import { createProject, History, MAX_FRAMES, metadata, readProject, serialize } from '../src/project.ts'
import { directionKey, parseStep, planShift, shiftOffset } from '../src/shift.ts'
import { paint } from '../src/render.ts'

const blank = () => new Uint8Array(SIZE * SIZE)
const origin = { x: 0, y: 0 }
const noChange = { frames: null, affected: 0, clipped: 0 }

test('the step field accepts positive pixel counts up to one tile, never partial numbers', () => {
  for (let n = 1; n <= SIZE; n++) assert.equal(parseStep(String(n)), n)
  for (const invalid of ['', ' ', '0', '49', '-1', '1.5', '1e1', '2px', '+2', 'x', '9999999'])
    assert.equal(parseStep(invalid), null)
})

test('arrow keys respect text editing, modifiers and composition and share the button offsets', () => {
  const event = { key: 'ArrowLeft', target: { tagName: 'BUTTON' } }
  for (const tagName of ['INPUT', 'SELECT', 'TEXTAREA'])
    assert.equal(directionKey({ ...event, target: { tagName } }), null)
  assert.equal(directionKey({ ...event, target: { isContentEditable: true } }), null)
  for (const flag of ['altKey', 'metaKey', 'ctrlKey', 'shiftKey', 'isComposing'])
    assert.equal(directionKey({ ...event, [flag]: true }), null)
  assert.equal(directionKey({ ...event, key: 'Enter' }), null)
  for (const [direction, x, y] of [
    ['Left', -4, 0],
    ['Right', 4, 0],
    ['Up', 0, -4],
    ['Down', 0, 4],
  ]) {
    const key = directionKey({ ...event, key: 'Arrow' + direction })
    assert.equal(key, direction)
    assert.deepEqual(shiftOffset(origin, key, 4), { x, y })
  }
})

test('current frame offsets use the original indices, even when two entries share an RGB value', () => {
  const p = createProject()
  p.colors[1] = p.colors[0]
  p.current = 3
  const frame = blank()
  frame[0] = 1
  frame[1] = 2
  frame[47] = 24
  frame[48] = 7
  p.frames[p.current] = frame
  const before = structuredClone(p)
  const offset = { x: -1, y: -1 }
  const wrap = planShift(p, offset, 'current', 'wrap')
  const expected = blank()
  expected[47 * 48 + 47] = 1
  expected[47 * 48] = 2
  expected[47 * 48 + 46] = 24
  expected[47] = 7
  assert.deepEqual(wrap.frames[3], expected)
  assert.equal(wrap.clipped, 0)
  assert.equal(wrap.affected, 1)
  for (let i = 0; i < p.frames.length; i++) if (i !== 3) assert.equal(wrap.frames[i], p.frames[i])
  const clipped = planShift(p, offset, 'current', 'transparent')
  assert.deepEqual(clipped.frames[3], blank())
  assert.equal(clipped.clipped, 4)
  assert.deepEqual(p, before)
})

test('reversing a clipped move or switching modes restores pixels without consuming redo', () => {
  const p = createProject('tree', 4820)
  const history = new History()
  const original = serialize(p)
  const redo = structuredClone(p)
  redo.fps = 17
  history.record(p)
  history.move(redo)
  let offset = shiftOffset(origin, 'Right', 48)
  const preview = planShift(p, offset, 'all', 'transparent')
  assert.equal(preview.affected, 6)
  assert.ok(preview.frames.every((f) => !f.some(Boolean)))
  assert.deepEqual(planShift(p, offset, 'all', 'wrap'), noChange)
  offset = shiftOffset(offset, 'Left', 47)
  const one = planShift(p, offset, 'current', 'transparent')
  assert.equal(one.clipped, 0)
  assert.equal(one.frames[0][24 * SIZE + 25], 7)
  offset = shiftOffset(offset, 'Left', 1)
  assert.deepEqual(planShift(p, offset, 'current', 'transparent'), noChange)
  assert.equal(serialize(p), original)
  assert.equal(history.move(p, true), redo)
})

test('zero offsets, blank frames, periodic images, malformed displacements and scopes are inert', () => {
  const p = createProject()
  p.frames = [blank(), blank().fill(2)]
  for (const mode of ['wrap', 'transparent']) {
    assert.deepEqual(planShift(p, origin, 'all', mode), noChange)
    assert.deepEqual(planShift(p, { x: 4, y: 8 }, 'current', mode), noChange)
    for (const x of [NaN, Infinity, 1.2, Number.MAX_SAFE_INTEGER + 1, '4'])
      assert.deepEqual(planShift(p, { x, y: 2 }, 'all', mode), noChange)
    assert.deepEqual(planShift(p, { x: 1, y: 1 }, 'invalid', mode), noChange)
  }
  assert.deepEqual(planShift(p, { x: 1, y: 1 }, 'all', 'invalid'), noChange)
  assert.deepEqual(planShift(p, { x: -10, y: 17 }, 'all', 'wrap'), noChange)
  const result = planShift(p, { x: 48, y: 0 }, 'all', 'transparent')
  assert.equal(result.affected, 1)
  assert.equal(result.clipped, 2304)
  assert.ok(result.frames.every((f) => !f.some(Boolean)))
})

// Independent reference: look up the source of each destination pixel.
function expectedFrame(source, dx, dy, wrap) {
  const frame = blank()
  const mod = (n) => n - SIZE * Math.floor(n / SIZE)
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      const u = x - dx,
        v = y - dy
      if (wrap || (u >= 0 && u < SIZE && v >= 0 && v < SIZE))
        frame[y * SIZE + x] = source[mod(v) * SIZE + mod(u)]
    }
  return frame
}

test('all directions, corner overlaps, multiple wraps and transparent margins agree pixel for pixel', () => {
  const p = createProject()
  const source = blank().map((_, i) => (i * 13 + Math.floor(i / 17)) % 25)
  p.frames = [source]
  const positions = [-97, -48, -47, -8, -1, 0, 1, 7, 47, 48, 99]
  for (const edges of ['wrap', 'transparent'])
    for (const x of positions)
      for (const y of positions) {
        const plan = planShift(p, { x, y }, 'all', edges)
        const expected = expectedFrame(source, x, y, edges === 'wrap')
        assert.deepEqual((plan.frames ?? p.frames)[0], expected)
        assert.equal(plan.clipped, source.filter(Boolean).length - expected.filter(Boolean).length)
      }
})

test('one undo/redo covers all 24 imported frames in order and keeps timing and the v1 format', () => {
  const p = createProject()
  p.source = 'png'
  p.fps = 13
  p.frames = Array.from({ length: MAX_FRAMES }, (_, i) => {
    const frame = blank()
    frame[i] = i + 1
    return frame
  })
  p.current = 13
  const before = structuredClone(p)
  const history = new History()
  const preview = planShift(p, { x: 8, y: 2 }, 'all', 'wrap')
  assert.equal(preview.affected, MAX_FRAMES)
  assert.deepEqual(p, before)
  history.record(structuredClone(p))
  p.frames = preview.frames
  assert.equal(new Set(p.frames).size, MAX_FRAMES)
  for (const [i, f] of p.frames.entries()) assert.equal(f[2 * SIZE + i + 8], i + 1)
  assert.deepEqual(metadata(p), metadata(before))
  assert.equal(p.current, 13)
  assert.deepEqual(readProject(serialize(p)), p)
  const undone = history.move(p)
  assert.deepEqual(undone, before)
  assert.deepEqual(history.move(undone, true), p)
})

// Capture the real RGBA renderer's output in memory, without a DOM.
function render(frames, colors, repeat = 1) {
  let result
  const canvas = {
    getContext: () => ({
      createImageData: (width, height) => ({ width, height, data: Buffer.alloc(width * height * 4) }),
      putImageData: (image) => {
        result = image
      },
    }),
  }
  paint(canvas, frames, colors, repeat)
  return result
}

test('meadow 3360 has predictable tiled previews, exact clipping counts and a six-frame RGBA strip', () => {
  const p = createProject('tile', 3360)
  const offset = { x: 4, y: -4 }
  const wrap = planShift(p, offset, 'all', 'wrap')
  const clear = planShift(p, offset, 'all', 'transparent')
  assert.equal(wrap.affected, 6)
  assert.equal(wrap.clipped, 0)
  assert.equal(clear.clipped, 2208)
  assert.equal(planShift(p, offset, 'current', 'transparent').clipped, 368)
  assert.equal(p.frames[0][4 * 48 + 45], 11)
  assert.equal(wrap.frames[0][1], 11)
  assert.equal(clear.frames[0][1], 0)
  const tiled = render([wrap.frames[0]], p.colors, 3)
  assert.deepEqual([tiled.width, tiled.height], [144, 144])
  for (const x of [1, 49, 97])
    for (const y of [0, 48, 96]) assert.equal(tiled.data.readUInt32BE(4 * (y * 144 + x)), 0x83da54ff)
  const sheet = render(clear.frames, p.colors)
  assert.deepEqual([sheet.width, sheet.height], [288, 48])
  for (const [i, f] of p.frames.entries()) {
    const expected = expectedFrame(f, 4, -4, false)
    for (const [j, index] of expected.entries()) {
      const rgba = index ? parseInt(p.colors[index - 1].slice(1) + 'ff', 16) : 0
      assert.equal(sheet.data.readUInt32BE(4 * (288 * Math.floor(j / 48) + i * 48 + (j % 48))), rgba)
    }
  }
})
