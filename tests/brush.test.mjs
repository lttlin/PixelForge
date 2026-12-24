import test from 'node:test'
import assert from 'node:assert/strict'
import { SIZE } from '../src/art.ts'
import { paintSegment } from '../src/brush.ts'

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
