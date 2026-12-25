import { line, SIZE, type Frame } from './art.ts'

export type Point = { x: number; y: number }
export type Mirrors = Readonly<{ x: boolean; y: boolean }>
type Span = [number, number]

export function wrapCoordinate(n: number) {
  return ((n % SIZE) + SIZE) % SIZE
}

// A stamp fits inside one tile, so each axis covers at most two half-open intervals.
function spans(center: number, size: number, wrap: boolean): Span[] {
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

// Reflect covered pixels after clipping or wrapping. A half-open interval [a,b)
// becomes [SIZE-b,SIZE-a), including the asymmetric anchor of even brushes.
function reflected(parts: Span[]): Span[] {
  const all = parts.slice()
  for (const [a, b] of parts) all.push([SIZE - b, SIZE - a])
  const merged: Span[] = []
  for (const part of all.sort((a, b) => a[0] - b[0])) {
    const last = merged.at(-1)
    if (last && part[0] <= last[1]) last[1] = Math.max(last[1], part[1])
    else merged.push(part)
  }
  return merged
}

// A split stamp touches both edges, so its reflections merge back into those
// edges. Each axis still has at most two spans, or four cursor rectangles.
export function brushRects(x: number, y: number, size: number, wrap: boolean, mirrors?: Mirrors) {
  let columns = spans(x, size, wrap)
  let rows = spans(y, size, wrap)
  if (mirrors?.x) columns = reflected(columns)
  if (mirrors?.y) rows = reflected(rows)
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
  mirrors?: Mirrors,
) {
  // Interpolate in pointer space. Wrapping the endpoints first would draw through the tile.
  line(from.x, from.y, to.x, to.y, (x, y) => {
    for (const { left, top, right, bottom } of brushRects(x, y, size, wrap, mirrors)) {
      for (let row = top; row < bottom; row++) {
        frame.fill(color, row * SIZE + left, row * SIZE + right)
      }
    }
  })
}
