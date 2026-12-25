import { DEFAULT_SEED, generate, KINDS, MAX_SEED, palette, SIZE, type Kind, type Frame } from './art.ts'

export const MAX_FRAMES = 24
export interface Project {
  source?: 'png'
  kind: Kind
  seed: number
  colors: string[]
  frames: Frame[]
  current: number
  fps: number
}
export function createProject(kind: Kind = 'tree', seed = DEFAULT_SEED): Project {
  return { kind, seed, colors: palette(seed % 4), frames: generate(kind, seed), current: 0, fps: 6 }
}
export function duplicate(project: Project, blank = false) {
  const { frames, current } = project
  if (frames.length >= MAX_FRAMES) return
  frames.splice(current + 1, 0, blank ? new Uint8Array(SIZE * SIZE) : frames[current].slice())
  project.current++
}
export function removeFrame(project: Project) {
  if (project.frames.length < 2) return
  project.frames.splice(project.current, 1)
  project.current = Math.min(project.current, project.frames.length - 1)
}

export class History {
  past: Project[] = []
  future: Project[] = []
  record(before: Project) {
    this.past.push(before)
    if (this.past.length > 64) this.past.shift()
    this.future = []
  }
  move(current: Project, redo = false) {
    const [from, to] = redo ? [this.future, this.past] : [this.past, this.future]
    if (!from.length) return current
    to.push(current)
    return from.pop()!
  }
}

export function fill(frame: Frame, start: number, color: number) {
  const old = frame[start]
  if (old === undefined || old === color) return
  const queue = [start]
  while (queue.length) {
    const i = queue.pop()!
    if (frame[i] !== old) continue
    frame[i] = color
    if (i % SIZE) queue.push(i - 1)
    if (i % SIZE !== SIZE - 1) queue.push(i + 1)
    if (i >= SIZE) queue.push(i - SIZE)
    if (i < frame.length - SIZE) queue.push(i + SIZE)
  }
}

// Keep the original project untouched while choosing a destination. Only the
// frames that actually contain this index need a new pixel buffer.
export function planReplacement(
  project: Project,
  source: number,
  target: number | null,
  scope: 'current' | 'all',
) {
  const { colors, frames, current } = project
  const affected: number[] = []
  let matches = 0
  const next = frames.slice()
  const validTarget = target !== null && within(target, 1, colors.length) && source !== target
  if (within(source, 1, colors.length) && (scope === 'current' || scope === 'all')) {
    frames.forEach((frame, index) => {
      if (scope === 'current' && index !== current) return
      let count = 0
      for (let i = 0; i < frame.length; i++) {
        if (frame[i] !== source) continue
        if (validTarget) {
          if (!count) next[index] = frame.slice()
          next[index][i] = target
        }
        count++
      }
      if (count) affected.push(index)
      matches += count
    })
  }
  return { matches, affected, frames: matches && validTarget ? next : null }
}

export function serialize(p: Project) {
  return JSON.stringify({ version: 1, ...p, frames: p.frames.map((f) => Array.from(f)) })
}
function within(n: number, min: number, max: number) {
  return Number.isInteger(n) && n >= min && n <= max
}
export function readProject(text: string): Project {
  const p = JSON.parse(text)
  if (
    p.version !== 1 ||
    (p.source !== undefined && p.source !== 'png') ||
    !KINDS.includes(p.kind) ||
    !within(p.seed, 0, MAX_SEED) ||
    !within(p.fps, 1, 24) ||
    !Array.isArray(p.colors) ||
    p.colors.length !== 24 ||
    !p.colors.every((c: string) => typeof c === 'string' && /^#[a-f0-9]{6}$/i.test(c)) ||
    !Array.isArray(p.frames) ||
    !within(p.frames.length, 1, MAX_FRAMES) ||
    !within(p.current, 0, p.frames.length - 1) ||
    !p.frames.every(
      (f: number[]) => Array.isArray(f) && f.length === SIZE * SIZE && f.every((i) => within(i, 0, 24)),
    )
  ) {
    throw new Error('invalidProject')
  }
  const { kind, seed, colors, current, fps } = p
  const project: Project = {
    kind,
    seed,
    colors,
    current,
    fps,
    frames: p.frames.map((f: number[]) => Uint8Array.from(f)),
  }
  if (p.source === 'png') project.source = 'png'
  return project
}

export function filename(p: Project) {
  if (p.source === 'png') return 'pixelforge-import'
  return 'pixelforge-' + p.kind + '-' + p.seed
}
export function metadata(p: Project) {
  return {
    version: 1,
    image: filename(p) + '-sheet.png',
    ...(p.source === 'png' ? { source: 'png' } : { kind: p.kind, seed: p.seed }),
    width: p.frames.length * SIZE,
    height: SIZE,
    fps: p.fps,
    loop: true,
    palette: p.colors,
    frames: p.frames.map((_, index) => ({
      index,
      x: index * SIZE,
      y: 0,
      w: SIZE,
      h: SIZE,
      durationMs: Math.round(1000000 / p.fps) / 1000,
    })),
  }
}

export const frameActions = [
  'flipX',
  'flipY',
  'rotateLeft',
  'rotateRight',
  'earlier',
  'later',
  'reverse',
  'pingPong',
] as const
export type FrameAction = (typeof frameActions)[number]

export function canEditFrame({ current, frames }: Project, action: FrameAction) {
  if (action === 'earlier') return current > 0
  if (action === 'later') return current < frames.length - 1
  if (action === 'reverse') return frames.length > 1
  if (action === 'pingPong') return frames.length >= 3 && frames.length * 2 - 2 <= MAX_FRAMES
  return true
}

export function editFrame(project: Project, action: FrameAction) {
  if (!canEditFrame(project, action)) return
  const { frames, current } = project
  if (action === 'earlier' || action === 'later') {
    const target = current + (action === 'earlier' ? -1 : 1)
    frames.splice(target, 0, ...frames.splice(current, 1))
    project.current = target
    return
  }
  if (action === 'reverse') {
    frames.reverse()
    project.current = frames.length - 1 - current
    return
  }
  if (action === 'pingPong') {
    // The loop already shows both endpoints. Return frames must be independently editable.
    frames.push(
      ...frames
        .slice(1, -1)
        .reverse()
        .map((frame) => frame.slice()),
    )
    return
  }

  // Permute original palette indices, including transparent pixels. Never resample colors.
  const source = frames[current]
  const next = new Uint8Array(source.length)
  const last = SIZE - 1
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const pixel = source[y * SIZE + x]
      if (action === 'flipX') next[y * SIZE + last - x] = pixel
      if (action === 'flipY') next[(last - y) * SIZE + x] = pixel
      if (action === 'rotateRight') next[x * SIZE + last - y] = pixel
      if (action === 'rotateLeft') next[(last - x) * SIZE + y] = pixel
    }
  }
  frames[current] = next
}
