import { line, SIZE, type Frame } from './art.ts'

export type Point = { x: number; y: number }

export function wrapCoordinate(n: number) {
  return ((n % SIZE) + SIZE) % SIZE
}

// A stamp fits inside one tile, so each axis covers at most two half-open intervals.
function spans(center: number, size: number, wrap: boolean): [number, number][] {
  const start = center - Math.floor(size / 2)
  if (!wrap) {
    const left = Math.max(0, start)
    const right = Math.min(SIZE, start + size)
    return left < right ? [[left, right]] : []
  }
  const left = wrapCoordinate(start)
  const right = left + size
  return right <= SIZE
    ? [[left, right]]
    : [
        [left, SIZE],
        [0, right - SIZE],
      ]
}

// The cursor and the paint operation use exactly the same footprint, including corners.
export function brushRects(x: number, y: number, size: number, wrap: boolean) {
  const columns = spans(x, size, wrap)
  const rows = spans(y, size, wrap)
  const rects = []
  for (const [top, bottom] of rows) {
    for (const [left, right] of columns) rects.push({ left, top, right, bottom })
  }
  return rects
}

export function paintSegment(
  frame: Frame,
  from: Point,
  to: Point,
  size: number,
  color: number,
  wrap: boolean,
) {
  // Interpolate in pointer space. Wrapping the endpoints first would draw through the tile.
  line(from.x, from.y, to.x, to.y, (x, y) => {
    for (const { left, top, right, bottom } of brushRects(x, y, size, wrap)) {
      for (let row = top; row < bottom; row++) {
        frame.fill(color, row * SIZE + left, row * SIZE + right)
      }
    }
  })
}
