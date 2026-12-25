import test from 'node:test'
import assert from 'node:assert/strict'
import { SIZE } from '../src/art.ts'
import { brushRects, paintSegment } from '../src/brush.ts'

function frame(background = 0) {
  return new Uint8Array(SIZE * SIZE).fill(background)
}

function path(points, wrap = true) {
  const pixels = frame()
  for (let i = 1; i < points.length; i++) {
    paintSegment(pixels, points[i - 1], points[i], 1, 7, wrap)
  }
  return pixels
}

function expected(points) {
  const pixels = frame()
  for (const [x, y] of points) pixels[y * SIZE + x] = 7
  return pixels
}

test('normal strokes clip at the border even after moving off the canvas', () => {
  const pixels = frame()
  paintSegment(pixels, { x: 0, y: 0 }, { x: -5, y: -5 }, 3, 7, false)
  assert.deepEqual(
    pixels,
    expected([
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
    ]),
  )
  const edge = [
    { x: 46, y: 17 },
    { x: 51, y: 17 },
  ]
  assert.deepEqual(
    path(edge, false),
    expected([
      [46, 17],
      [47, 17],
    ]),
  )
  assert.deepEqual(
    path(edge),
    expected([
      [46, 17],
      [47, 17],
      [0, 17],
      [1, 17],
      [2, 17],
      [3, 17],
    ]),
  )
})

test('both axes wrap at the same corner without a diagonal across the center', () => {
  const pixels = path([
    { x: 1, y: 1 },
    { x: -3, y: -3 },
  ])
  assert.deepEqual(
    pixels,
    expected([
      [1, 1],
      [0, 0],
      [47, 47],
      [46, 46],
      [45, 45],
    ]),
  )
  const opposite = path([
    { x: 46, y: 1 },
    { x: 50, y: -3 },
  ])
  assert.deepEqual(
    opposite,
    expected([
      [46, 1],
      [47, 0],
      [0, 47],
      [1, 46],
      [2, 45],
    ]),
  )
})

test('sparse and dense events follow the same continuous stroke through two seams and back', () => {
  const points = [
    { x: 46, y: 45 },
    { x: 49, y: 45 },
    { x: 49, y: 49 },
    { x: 46, y: 46 },
  ]
  const pixels = path(points)
  const dense = [
    [46, 45],
    [47, 45],
    [48, 45],
    [49, 45],
    [49, 46],
    [49, 47],
    [49, 48],
    [49, 49],
    [48, 48],
    [47, 47],
    [46, 46],
  ]
  assert.deepEqual(pixels, path(dense.map(([x, y]) => ({ x, y }))))
  assert.deepEqual(
    pixels,
    expected([
      [46, 45],
      [47, 45],
      [0, 45],
      [1, 45],
      [1, 46],
      [1, 47],
      [1, 0],
      [1, 1],
      [0, 0],
      [47, 47],
      [46, 46],
    ]),
  )
})

test('a complete horizontal or vertical pass covers the row or column even after multiple wraps', () => {
  const row = path([
    { x: 0, y: 8 },
    { x: 48 * 3 + 5, y: 8 },
  ])
  assert.deepEqual(row, expected(Array.from({ length: 48 }, (_, x) => [x, 8])))
  const column = path([
    { x: 5, y: 47 },
    { x: 5, y: -48 * 2 },
  ])
  assert.deepEqual(column, expected(Array.from({ length: 48 }, (_, y) => [5, y])))
})

test('all brush sizes preserve their anchor at every edge, including negative and multi-tile offsets', () => {
  const centers = [-98, -48, -1, 0, 1, 23, 46, 47, 48, 49, 96]
  const mod = (n) => n - SIZE * Math.floor(n / SIZE)
  for (const size of [1, 2, 3, 4, 5, 8]) {
    for (const x of centers)
      for (const y of centers) {
        const point = { x, y }
        const pixels = frame(20)
        const target = frame(20)
        const offset = Math.floor(size / 2)
        for (let i = 0; i < size; i++)
          for (let j = 0; j < size; j++) {
            target[mod(y + j - offset) * SIZE + mod(x + i - offset)] = 11
          }
        paintSegment(pixels, point, point, size, 11, true)
        assert.deepEqual(pixels, target, `stamp at (${x},${y}) with size ${size}`)
        paintSegment(pixels, point, point, size, 0, true)
        assert.deepEqual(
          pixels,
          target.map((c) => (c === 11 ? 0 : c)),
          `erase at (${x},${y}) with size ${size}`,
        )
      }
  }
})

const both = { x: true, y: true }
const axes = [{ x: true, y: false }, { x: false, y: true }, both]

test('reflection is between pixels 23 and 24, with independent axes and an unchanged ordinary pencil', () => {
  const p = { x: 2, y: 3 }
  for (const [mode, points] of [
    [{ x: false, y: false }, [[2, 3]]],
    [
      axes[0],
      [
        [2, 3],
        [45, 3],
      ],
    ],
    [
      axes[1],
      [
        [2, 3],
        [2, 44],
      ],
    ],
    [
      both,
      [
        [2, 3],
        [45, 3],
        [2, 44],
        [45, 44],
      ],
    ],
  ]) {
    const result = frame()
    paintSegment(result, p, p, 1, 7, false, mode)
    assert.deepEqual(result, expected(points))
  }
  const middle = expected([
    [23, 23],
    [24, 23],
    [23, 24],
    [24, 24],
  ])
  for (const [center, size] of [
    [23, 1],
    [24, 1],
    [24, 2],
  ]) {
    const result = frame()
    const point = { x: center, y: center }
    paintSegment(result, point, point, size, 7, false, both)
    assert.deepEqual(result, middle)
  }
})

// Independent pixel-by-pixel reference, without the brush's interval arithmetic.
function reflectPixels(pixels, mode) {
  const mirrored = pixels.slice()
  for (let i = 0; i < pixels.length; i++) {
    if (!pixels[i]) continue
    const x = i % SIZE,
      y = Math.floor(i / SIZE)
    const rx = SIZE - 1 - x,
      ry = SIZE - 1 - y
    if (mode.x) mirrored[y * SIZE + rx] = pixels[i]
    if (mode.y) mirrored[ry * SIZE + x] = pixels[i]
    if (mode.x && mode.y) mirrored[ry * SIZE + rx] = pixels[i]
  }
  return mirrored
}

test('cursor rectangles cover the exact mirrored stamp once at centers, clipped edges and wrapped seams', () => {
  const centers = [-50, -2, 0, 1, 19, 23, 24, 25, 46, 47, 48, 97]
  for (const mode of axes)
    for (const wrap of [false, true])
      for (const size of [1, 2, 3, 4, 5, 8]) {
        for (const x of centers)
          for (const y of centers) {
            const base = frame()
            const point = { x, y }
            paintSegment(base, point, point, size, 7, wrap)
            const rects = brushRects(x, y, size, wrap, mode)
            assert.ok(rects.length <= 4, 'all fragments fit the cursor overlay')
            const actual = frame()
            for (const { left, right, top, bottom } of rects) {
              assert.ok(
                0 <= left && left < right && right <= SIZE && 0 <= top && top < bottom && bottom <= SIZE,
              )
              for (let j = top; j < bottom; j++)
                for (let i = left; i < right; i++) actual[j * SIZE + i] += 7
            }
            assert.deepEqual(
              actual,
              reflectPixels(base, mode),
              `stamp at (${x},${y}), size ${size}, wrap ${wrap}`,
            )
          }
      }
})

test('fast oblique strokes reflect sampled pixels exactly, including rounding ties and crossed corners', () => {
  for (const mode of axes)
    for (const size of [1, 2, 5, 8])
      for (const [from, to, wrap] of [
        [{ x: 2, y: 3 }, { x: 10, y: 7 }, false],
        [{ x: 46, y: 38 }, { x: 2, y: 16 }, false],
        [{ x: 45, y: 44 }, { x: 56, y: 51 }, true],
        [{ x: 2, y: 3 }, { x: -6, y: -13 }, true],
      ]) {
        const ordinary = frame()
        paintSegment(ordinary, from, to, size, 7, wrap)
        const reference = reflectPixels(ordinary, mode)
        const result = frame()
        paintSegment(result, from, to, size, 7, wrap, mode)
        assert.deepEqual(result, reference)
        const opaque = frame(21)
        paintSegment(opaque, from, to, size, 0, wrap, mode)
        assert.deepEqual(
          opaque,
          reference.map((n) => (n ? 0 : 21)),
        )
      }
})
