import { SIZE, type Frame } from './art.ts'
import type { Key } from './i18n.ts'
import type { Project } from './project.ts'
import { paint } from './render.ts'
import {
  directionKey,
  parseStep,
  planShift,
  shiftOffset,
  type Direction,
  type ShiftEdges,
  type ShiftScope,
} from './shift.ts'
import { $ } from './view.ts'

interface ShiftOptions {
  project(): Project
  t(key: Key, args?: Record<string, string | number>): string
  beforeOpen(): void
  apply(frames: Frame[]): void
}

const directions = ['Up', 'Left', 'Right', 'Down'] as const

export function attachShift({ project, t, beforeOpen, apply }: ShiftOptions) {
  const dialog = $<HTMLDialogElement>('shiftDialog')
  const step = $<HTMLInputElement>('shiftStep')
  const button = (id: string) => $<HTMLButtonElement>(id)
  const pressed = (id: string, on: boolean) => button(id).setAttribute('aria-pressed', String(on))
  let scope: ShiftScope = 'current'
  let edges: ShiftEdges = 'wrap'
  let offset = { x: 0, y: 0 }
  let tiled = false
  let frame = 0
  let plan: ReturnType<typeof planShift>

  function preview() {
    const p = project()
    $('shiftPreviewFrame').textContent = t('frame', { n: frame + 1 })
    $('shiftBrowse').hidden = scope === 'current' || p.frames.length === 1
    pressed('shiftTile', tiled)
    paint($<HTMLCanvasElement>('shiftBefore'), [p.frames[frame]], p.colors, tiled ? 3 : 1)
    paint(
      $<HTMLCanvasElement>('shiftAfter'),
      [(plan.frames ?? p.frames)[frame]],
      p.colors,
      tiled ? 3 : 1,
    )
  }

  function refresh() {
    const n = parseStep(step.value)
    step.setAttribute('aria-invalid', String(n === null))
    button('shiftLess').disabled = n === 1
    button('shiftMore').disabled = n === SIZE
    for (const direction of directions) button('shift' + direction).disabled = n === null
    const atOrigin = offset.x === 0 && offset.y === 0
    button('shiftReset').disabled = atOrigin && n !== null
    button('shiftApply').disabled = !plan.frames || n === null
    $('shiftAffected').textContent = t('shiftAffected', { n: plan.affected })
    const hint = $('shiftHint')
    hint.classList.toggle('warning', n === null || plan.clipped > 0)
    if (n === null) hint.textContent = t('shiftInvalid', { n: SIZE })
    else if (atOrigin) hint.textContent = t('shiftReady')
    else if (!plan.frames) hint.textContent = t('shiftUnchanged')
    else if (plan.clipped) hint.textContent = t('shiftClipped', { n: plan.clipped })
    else hint.textContent = t(edges === 'wrap' ? 'shiftWrapped' : 'shiftPadded')
    preview()
  }

  function update() {
    const p = project()
    if (scope === 'current') frame = p.current
    pressed('shiftCurrent', scope === 'current')
    pressed('shiftAll', scope === 'all')
    pressed('shiftWrap', edges === 'wrap')
    pressed('shiftTransparent', edges === 'transparent')
    const signed = (n: number) => (n > 0 ? '+' : '') + n
    $('shiftX').textContent = 'X ' + signed(offset.x)
    $('shiftY').textContent = 'Y ' + signed(offset.y)
    plan = planShift(p, offset, scope, edges)
    refresh()
  }

  function move(direction: Direction) {
    const n = parseStep(step.value)
    if (n === null) return
    offset = shiftOffset(offset, direction, n)
    update()
  }
  for (const direction of directions) {
    const arrow = button('shift' + direction)
    arrow.setAttribute('aria-keyshortcuts', 'Arrow' + direction)
    arrow.onclick = () => move(direction)
  }
  function onKeyDown(event: KeyboardEvent) {
    const direction = directionKey(event)
    if (!direction) return
    event.preventDefault()
    move(direction)
  }
  step.oninput = refresh
  function adjust(by: number) {
    const value = parseStep(step.value)
    step.value = String(value === null ? 1 : Math.min(SIZE, Math.max(1, value + by)))
    refresh()
  }
  $('shiftLess').onclick = () => adjust(-1)
  $('shiftMore').onclick = () => adjust(1)
  $('shiftReset').onclick = () => {
    offset = { x: 0, y: 0 }
    if (parseStep(step.value) === null) step.value = '1'
    update()
    button('shiftRight').focus()
  }
  $('shiftCurrent').onclick = () => {
    scope = 'current'
    update()
  }
  $('shiftAll').onclick = () => {
    scope = 'all'
    update()
  }
  $('shiftWrap').onclick = () => {
    edges = 'wrap'
    update()
  }
  $('shiftTransparent').onclick = () => {
    edges = 'transparent'
    update()
  }
  $('shiftTile').onclick = () => {
    tiled = !tiled
    preview()
  }
  function browse(by: number) {
    if (scope !== 'all') return
    const count = project().frames.length
    frame = (frame + by + count) % count
    preview()
  }
  $('shiftPrevious').onclick = () => browse(-1)
  $('shiftNext').onclick = () => browse(1)

  $('shiftPixels').onclick = () => {
    beforeOpen()
    const p = project()
    frame = p.current
    scope = 'current'
    edges = 'wrap'
    offset = { x: 0, y: 0 }
    step.value = '1'
    tiled = false
    $('shiftFrame').textContent = String(frame + 1)
    $('shiftTotal').textContent = String(p.frames.length)
    update()
    dialog.showModal()
    button('shiftRight').focus({ preventScroll: true })
  }
  $('shiftCancel').onclick = $('shiftClose').onclick = () => dialog.close()
  $('shiftApply').onclick = () => {
    if (!dialog.open || !plan.frames || parseStep(step.value) === null) return
    dialog.close()
    apply(plan.frames)
  }
  return { dialog, refresh, onKeyDown }
}
