import { SIZE } from './art.ts'
import { wrapCoordinate, type Point } from './brush.ts'
import type { Project } from './project.ts'

export type ShiftScope = 'current' | 'all'
export type ShiftEdges = 'wrap' | 'transparent'
export type Direction = 'Left' | 'Right' | 'Up' | 'Down'

export function parseStep(value: string) {
  if (!/^[0-9]+$/.test(value)) return null
  const n = Number(value)
  return n >= 1 && n <= SIZE ? n : null
}

export function shiftOffset({ x, y }: Point, direction: Direction, step: number): Point {
  switch (direction) {
    case 'Left':
      return { x: x - step, y }
    case 'Right':
      return { x: x + step, y }
    case 'Up':
      return { x, y: y - step }
    case 'Down':
      return { x, y: y + step }
  }
}

export function directionKey(event: KeyboardEvent) {
  const target = event.target as HTMLElement
  if (
    event.isComposing ||
    event.altKey ||
    event.ctrlKey ||
    event.metaKey ||
    event.shiftKey ||
    target.isContentEditable ||
    ['INPUT', 'SELECT', 'TEXTAREA'].includes(target.tagName)
  )
    return null
  switch (event.key) {
    case 'ArrowLeft':
      return 'Left'
    case 'ArrowRight':
      return 'Right'
    case 'ArrowUp':
      return 'Up'
    case 'ArrowDown':
      return 'Down'
    default:
      return null
  }
}

// Always translate the original pixels by the net displacement. A temporarily
// clipped edge can return when the offset or edge mode changes before Apply.
export function planShift(project: Project, offset: Point, scope: ShiftScope, edges: ShiftEdges) {
  const { frames, current } = project
  const wrap = edges === 'wrap'
  const unchanged = { frames: null, affected: 0, clipped: 0 }
  if (
    !Number.isSafeInteger(offset.x) ||
    !Number.isSafeInteger(offset.y) ||
    (scope !== 'current' && scope !== 'all') ||
    (!wrap && edges !== 'transparent')
  )
    return unchanged
  const dx = wrap ? offset.x % SIZE : offset.x
  const dy = wrap ? offset.y % SIZE : offset.y
  if (dx === 0 && dy === 0) return unchanged

  const next = frames.slice()
  let affected = 0,
    clipped = 0
  frames.forEach((source, index) => {
    if (scope === 'current' && index !== current) return
    const result = new Uint8Array(source.length)
    for (let i = 0; i < source.length; i++) {
      if (source[i] === 0) continue
      const x = (i % SIZE) + dx
      const y = Math.floor(i / SIZE) + dy
      if (wrap) result[wrapCoordinate(y) * SIZE + wrapCoordinate(x)] = source[i]
      else if (x >= 0 && x < SIZE && y >= 0 && y < SIZE) result[y * SIZE + x] = source[i]
      else clipped++
    }
    if (source.some((value, i) => value !== result[i])) {
      next[index] = result
      affected++
    }
  })
  return { frames: affected ? next : null, affected, clipped }
}
