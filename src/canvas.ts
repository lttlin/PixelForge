import { SIZE, line } from './art.ts'
import { fill, type Project } from './project.ts'
import { $, type Tool } from './view.ts'
import { paint } from './render.ts'

interface DrawingOptions {
  project(): Project
  tool(): Tool
  ink(): number
  pick(index: number): void
  pause(): void
  commit(before: Project): void
}
type Point = { x: number; y: number }

export function attachCanvas(options: DrawingOptions) {
  const view = $('viewport'),
    drawing = $('drawing'),
    canvas = $<HTMLCanvasElement>('canvas')
  const ghost = $<HTMLCanvasElement>('ghost')
  const size = $<HTMLSelectElement>('size')
  let zoom = 1,
    offset = { x: 0, y: 0 },
    fit = true,
    onion = false,
    grid = false
  let pointer: number | null = null,
    start: Point,
    last: Point,
    pan = false
  let before: Project | undefined
  let keyPoint = { x: 24, y: 24 }

  function layout() {
    const space = Math.min(view.clientWidth, view.clientHeight)
    if (fit) {
      zoom = Math.max(1, Math.floor((space - 18) / SIZE))
      offset = { x: 0, y: 0 }
    }
    const width = SIZE * zoom
    const limit = (n: number, length: number) => {
      const max = Math.max(0, (width - length) / 2 + 10)
      return Math.max(-max, Math.min(max, n))
    }
    offset.x = limit(offset.x, view.clientWidth)
    offset.y = limit(offset.y, view.clientHeight)
    drawing.style.setProperty('--unit', zoom + 'px')
    drawing.style.width = drawing.style.height = width + 'px'
    drawing.style.left = Math.round((view.clientWidth - width) / 2 + offset.x) + 'px'
    drawing.style.top = Math.round((view.clientHeight - width) / 2 + offset.y) + 'px'
    $('zoom').textContent = zoom * 100 + '%'
    $<HTMLButtonElement>('zoomOut').disabled = zoom <= 1
    $<HTMLButtonElement>('zoomIn').disabled = zoom >= 36
    $('cursor').hidden = true
  }
  function adjust(change: number) {
    fit = false
    const newZoom = Math.max(1, Math.min(36, zoom + change))
    offset.x *= newZoom / zoom
    offset.y *= newZoom / zoom
    zoom = newZoom
    layout()
  }
  new ResizeObserver(layout).observe(view)
  $('fit').onclick = () => {
    fit = true
    layout()
  }
  $('zoomIn').onclick = () => adjust(1)
  $('zoomOut').onclick = () => adjust(-1)
  $('grid').setAttribute('aria-pressed', 'false')
  $('onion').setAttribute('aria-pressed', 'false')
  $('grid').onclick = () => {
    grid = !grid
    $('lines').hidden = !grid
    $('grid').setAttribute('aria-pressed', String(grid))
  }
  $('onion').onclick = () => {
    onion = !onion
    $('onion').setAttribute('aria-pressed', String(onion))
    draw()
  }

  function draw() {
    const { current, frames, colors } = options.project()
    paint(canvas, [frames[current]], colors)
    ghost.hidden = !onion || frames.length === 1
    if (!ghost.hidden) paint(ghost, [frames[(current + frames.length - 1) % frames.length]], colors)
  }
  const point = (e: PointerEvent) => {
    const rect = canvas.getBoundingClientRect()
    return {
      x: Math.floor((e.clientX - rect.left) / zoom),
      y: Math.floor((e.clientY - rect.top) / zoom),
    }
  }
  function inside({ x, y }: Point) {
    return x >= 0 && y >= 0 && x < SIZE && y < SIZE
  }
  function cursor(p: Point) {
    const el = $('cursor')
    const visible = inside(p) && options.tool() !== 'hand'
    el.hidden = !visible
    $('position').textContent = visible ? 'X ' + p.x + '  Y ' + p.y : ''
    if (!visible) return
    const n = ['brush', 'eraser'].includes(options.tool()) ? Number(size.value) : 1
    const d = Math.floor(n / 2)
    el.style.width = el.style.height = n * zoom + 'px'
    el.style.left = (p.x - d) * zoom + 'px'
    el.style.top = (p.y - d) * zoom + 'px'
  }
  function stroke(p: Point, erase: boolean) {
    const { frames, current, colors } = options.project()
    const frame = frames[current],
      tool = options.tool(),
      index = p.y * SIZE + p.x
    if (tool === 'picker' && !erase) {
      options.pick(frame[index])
      return
    }
    if (tool === 'fill' && !erase) fill(frame, index, options.ink())
    else {
      const n = Number(size.value),
        d = Math.floor(n / 2),
        color = erase || tool === 'eraser' ? 0 : options.ink()
      line(last.x, last.y, p.x, p.y, (x, y) => {
        for (let j = y - d; j < y - d + n; j++)
          for (let i = x - d; i < x - d + n; i++) {
            if (inside({ x: i, y: j })) frame[j * SIZE + i] = color
          }
      })
    }
    paint(canvas, [frame], colors)
    last = p
  }
  function end() {
    if (before) {
      const frame = options.project().frames[before.current]
      const prev = before.frames[before.current]
      if (prev.some((n, i) => n !== frame[i])) options.commit(before)
      before = undefined
    }
    pointer = null
    pan = false
  }
  canvas.oncontextmenu = (e) => e.preventDefault()
  canvas.onpointerdown = (e) => {
    if (pointer !== null || !e.isPrimary || (e.button !== 0 && e.button !== 2)) return
    e.preventDefault()
    canvas.focus({ preventScroll: true })
    options.pause()
    pointer = e.pointerId
    canvas.setPointerCapture(pointer)
    pan = options.tool() === 'hand'
    if (pan) {
      fit = false
      start = { x: e.clientX - offset.x, y: e.clientY - offset.y }
      return
    }
    last = point(e)
    if (!inside(last)) return end()
    const singleClick = ['picker', 'fill'].includes(options.tool())
    before = structuredClone(options.project())
    keyPoint = last
    cursor(last)
    stroke(last, e.button === 2)
    if (singleClick) end()
  }
  canvas.onpointermove = (e) => {
    if (!e.isPrimary) return
    if (pan && pointer === e.pointerId) {
      offset = { x: e.clientX - start.x, y: e.clientY - start.y }
      layout()
      return
    }
    const p = point(e)
    cursor(p)
    if (pointer === e.pointerId && before) stroke(p, !!(e.buttons & 2))
  }
  canvas.onpointerleave = () => cursor({ x: -1, y: -1 })
  canvas.onlostpointercapture = (e) => {
    if (pointer === e.pointerId) end()
  }
  canvas.onpointerup = (e) => {
    if (pointer !== e.pointerId) return
    if (before && !pan) stroke(point(e), e.button === 2)
    end()
  }
  canvas.onpointercancel = (e) => {
    if (pointer === e.pointerId) end()
  }
  canvas.onfocus = () => cursor(keyPoint)
  canvas.onblur = () => cursor({ x: -1, y: -1 })
  canvas.onkeydown = (e) => {
    if (pointer !== null) return
    const key = e.key
    if (key.startsWith('Arrow')) {
      e.preventDefault()
      const clamp = (v: number) => Math.max(0, Math.min(SIZE - 1, v))
      keyPoint.x = clamp(keyPoint.x + Number(key === 'ArrowRight') - Number(key === 'ArrowLeft'))
      keyPoint.y = clamp(keyPoint.y + Number(key === 'ArrowDown') - Number(key === 'ArrowUp'))
      cursor(keyPoint)
    } else if (key === 'Enter' && options.tool() !== 'hand') {
      e.preventDefault()
      options.pause()
      before = structuredClone(options.project())
      last = keyPoint
      stroke(keyPoint, false)
      end()
    }
  }
  return { draw, end, busy: () => pointer !== null }
}
