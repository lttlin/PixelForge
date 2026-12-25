import { SIZE } from './art.ts'
import { brushRects, paintSegment, wrapCoordinate, type Point } from './brush.ts'
import { fill, type Project } from './project.ts'
import { $, type Tool } from './view.ts'
import { paint } from './render.ts'

interface DrawingOptions {
  project(): Project
  tool(): Tool
  ink(): number
  pick(index: number): void
  pause(): void
  wrap(): boolean
  previewStroke(): void
  commit(before: Project): void
}

export function attachCanvas(options: DrawingOptions) {
  const view = $('viewport'),
    drawing = $('drawing'),
    canvas = $<HTMLCanvasElement>('canvas')
  const ghost = $<HTMLCanvasElement>('ghost')
  const size = $<HTMLSelectElement>('size')
  const cursorParts = Array.from($('cursor').querySelectorAll('span'))
  const mirrors = { x: false, y: false }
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
  let cursorPoint: Point | undefined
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
    cursor()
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
  function usesBrush() {
    return options.tool() === 'brush' || options.tool() === 'eraser'
  }
  function activeMirrors() {
    return usesBrush() && (mirrors.x || mirrors.y) ? mirrors : undefined
  }
  function refreshCursor() {
    const active = activeMirrors()
    $('mirrorAxisX').hidden = !active?.x
    $('mirrorAxisY').hidden = !active?.y
    cursor(cursorPoint)
  }
  for (const [axis, id] of [
    ['x', 'mirrorX'],
    ['y', 'mirrorY'],
  ] as const) {
    $(id).onclick = () => {
      if (pointer !== null) return
      mirrors[axis] = !mirrors[axis]
      $(id).setAttribute('aria-pressed', String(mirrors[axis]))
      refreshCursor()
    }
  }
  function cursor(p?: Point) {
    cursorPoint = p
    const el = $('cursor')
    const wrap = options.wrap() && usesBrush()
    if (!p || options.tool() === 'hand' || (!inside(p) && !(wrap && before))) {
      el.hidden = true
      $('position').textContent = ''
      return
    }
    el.hidden = false
    $('position').textContent = 'X ' + wrapCoordinate(p.x) + '  Y ' + wrapCoordinate(p.y)
    const rects = brushRects(p.x, p.y, usesBrush() ? Number(size.value) : 1, wrap, activeMirrors())
    cursorParts.forEach((part, i) => {
      part.hidden = !rects[i]
      if (part.hidden) return
      const { left, top, right, bottom } = rects[i]
      part.style.left = left * zoom + 'px'
      part.style.top = top * zoom + 'px'
      part.style.width = (right - left) * zoom + 'px'
      part.style.height = (bottom - top) * zoom + 'px'
    })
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
      const color = erase || tool === 'eraser' ? 0 : options.ink()
      const active = activeMirrors()
      paintSegment(frame, last, p, Number(size.value), color, options.wrap(), active)
      if (options.wrap() || active) options.previewStroke()
    }
    paint(canvas, [frame], colors)
    last = p
  }
  function end() {
    const id = pointer
    pointer = null
    pan = false
    if (id !== null && canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id)
    if (before) {
      const frame = options.project().frames[before.current]
      const prev = before.frames[before.current]
      if (prev.some((n, i) => n !== frame[i])) options.commit(before)
      before = undefined
    }
    if (cursorPoint && !inside(cursorPoint)) cursor()
  }
  function interrupt() {
    end()
    cursor()
  }
  function cancel() {
    // Esc rolls back only this stroke, leaving the undo and redo stacks intact.
    if (before) {
      options.project().frames[before.current].set(before.frames[before.current])
      before = undefined
      draw()
      options.previewStroke()
    }
    interrupt()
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
    // Capture can disappear before gotpointercapture, without a corresponding loss event.
    if (pointer === e.pointerId && (!canvas.hasPointerCapture(pointer) || !e.buttons)) return interrupt()
    if (pan && pointer === e.pointerId) {
      offset = { x: e.clientX - start.x, y: e.clientY - start.y }
      layout()
      return
    }
    const p = point(e)
    cursor(p)
    if (pointer === e.pointerId && before) stroke(p, !!(e.buttons & 2))
  }
  canvas.onpointerleave = (e) => {
    if (pointer === e.pointerId && !canvas.hasPointerCapture(pointer)) end()
    cursor()
  }
  canvas.onlostpointercapture = (e) => {
    if (pointer === e.pointerId) interrupt()
  }
  canvas.onpointerup = (e) => {
    if (pointer !== e.pointerId) return
    const p = point(e)
    if (before && canvas.hasPointerCapture(pointer)) stroke(p, e.button === 2)
    end()
    if (e.pointerType === 'touch') cursor()
  }
  canvas.onpointercancel = (e) => {
    if (pointer === e.pointerId) interrupt()
  }
  canvas.onfocus = () => cursor(keyPoint)
  canvas.onblur = interrupt
  window.addEventListener('blur', interrupt)
  canvas.onkeydown = (e) => {
    if (pointer !== null) {
      if (e.key === 'Escape' && !e.isComposing) {
        e.preventDefault()
        cancel()
      }
      return
    }
    const key = e.key
    if (key.startsWith('Arrow')) {
      e.preventDefault()
      const constrain =
        options.wrap() && usesBrush()
          ? wrapCoordinate
          : (v: number) => Math.max(0, Math.min(SIZE - 1, v))
      keyPoint.x = constrain(keyPoint.x + Number(key === 'ArrowRight') - Number(key === 'ArrowLeft'))
      keyPoint.y = constrain(keyPoint.y + Number(key === 'ArrowDown') - Number(key === 'ArrowUp'))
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
  return {
    draw,
    end,
    refreshCursor,
    busy: () => pointer !== null,
    previewingStroke: () => pointer !== null && (options.wrap() || !!activeMirrors()),
  }
}
