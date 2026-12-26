import '@fontsource-variable/inter/wght.css'
import './style.css'
import { DEFAULT_SEED, generate, KINDS, MAX_SEED, palette, SIZE, THEMES, type Kind } from './art.ts'
import { detect, languages, translate, type Key } from './i18n.ts'
import {
  canEditFrame,
  editFrame,
  frameActions,
  createProject,
  duplicate,
  filename,
  History,
  MAX_FRAMES,
  metadata,
  readProject,
  removeFrame,
  serialize,
  type Project,
} from './project.ts'
import { download, paint, png } from './render.ts'
import { openSheet, SheetError } from './sheet.ts'
import { $, all, exportsList, icon, mount, shortcuts, tools, type Tool } from './view.ts'
import { attachCanvas } from './canvas.ts'
import { attachReplace } from './replace.ts'
import { attachShift } from './shiftDialog.ts'

mount()
const WORK = 'pixelforge.project.v1',
  LANG = 'pixelforge.language'
let savedLocale: string | null = null,
  project = createProject(),
  warning: Key | undefined
try {
  savedLocale = localStorage.getItem(LANG)
  const draft = localStorage.getItem(WORK)
  if (draft) {
    try {
      project = readProject(draft)
    } catch {
      warning = 'loadError'
    }
  }
} catch {
  warning = 'saveError'
}
if (savedLocale && !Object.hasOwn(languages, savedLocale)) savedLocale = null
const currentLanguage = () => detect(savedLocale, navigator.languages, navigator.language)
let locale = currentLanguage()
const t = (key: Key, args?: Record<string, string | number>) => translate(locale, key, args)
const history = new History()
const input = (id: string) => $<HTMLInputElement>(id)
const select = (id: string) => $<HTMLSelectElement>(id)
const btn = (id: string) => $<HTMLButtonElement>(id)
const pressed = (el: HTMLElement, active: boolean) => el.setAttribute('aria-pressed', String(active))
function hint(element: HTMLElement, key: Key, args?: Record<string, string | number>) {
  const name = t(key, args)
  element.setAttribute('aria-label', key === 'frameTools' ? t('timeline') + ' · ' + name : name)
  element.title =
    name + (shortcuts[key] ? ' (' + (key === 'play' ? t('space') : shortcuts[key]) + ')' : '')
}
let messageTimer = 0
function notify(key: Key, args?: Record<string, string | number>) {
  clearTimeout(messageTimer)
  const toast = $('toast')
  toast.textContent = t(key, args)
  toast.hidden = false
  messageTimer = window.setTimeout(() => (toast.hidden = true), 3200)
}
let saved = !warning
function status() {
  $('status').classList.toggle('error', !saved)
  $('status').querySelector('span')!.textContent = t(saved ? 'saved' : 'unsaved')
  $('status').title = t(saved ? 'saved' : 'saveError')
}
function save() {
  try {
    localStorage.setItem(WORK, serialize(project))
    saved = true
  } catch {
    if (saved) notify('saveError')
    saved = false
  }
  status()
}

let tool: Tool = 'brush',
  ink = 10,
  tiled = false,
  wrapEdges = false,
  playing = false
let previewPlaying = !matchMedia('(prefers-reduced-motion: reduce)').matches
let previewIndex = project.current,
  lastTick = 0,
  batch = 0
const editor = attachCanvas({
  project: () => project,
  tool: () => tool,
  ink: () => ink,
  wrap: () => wrapEdges,
  previewStroke() {
    previewIndex = project.current
    preview()
    lastTick = performance.now()
  },
  pause,
  commit,
  pick(n) {
    if (!n) return notify('emptyPixel')
    chooseColor(n)
  },
})

function commit(before: Project) {
  history.record(before)
  render()
  save()
}
function change(operation: () => void) {
  editor.end()
  pause()
  const before = structuredClone(project)
  operation()
  commit(before)
}
function travel(redo: boolean) {
  editor.end()
  pause()
  const kind = project.kind
  project = history.move(project, redo)
  if (kind !== project.kind) tiled = project.kind === 'tile'
  input('seed').value = String(project.seed)
  batch = 0
  render()
  save()
}
$('undo').onclick = () => travel(false)
$('redo').onclick = () => travel(true)

function loadExample(kind: Kind, seed: number) {
  change(() => {
    project = createProject(kind, seed)
    input('seed').value = String(seed)
    batch = 0
    tiled = kind === 'tile'
  })
  notify('generated', { n: seed })
}
for (const kind of KINDS) {
  const el = document.querySelector<HTMLButtonElement>('[data-kind="' + kind + '"]')!
  paint(el.querySelector('canvas')!, [generate(kind, DEFAULT_SEED)[0]], palette(0))
  el.onclick = () => {
    if (project.source === 'png' || kind !== project.kind) loadExample(kind, project.seed)
  }
}
$('seedForm').onsubmit = (e) => {
  e.preventDefault()
  const value = input('seed').value.trim()
  if (!/^\d{1,6}$/.test(value)) {
    notify('seedError')
    input('seed').focus()
    return
  }
  loadExample(project.kind, Number(value))
}
$('randomSeed').onclick = () => {
  input('seed').value = String(Math.floor(Math.random() * (MAX_SEED + 1)))
}
$('refresh').onclick = () => {
  batch++
  samples()
}
let lastSamples = ''
function samples() {
  const { kind, seed } = project,
    id = [kind, seed, batch].join('-')
  all('[data-sample]').forEach((el, i) => {
    const n = (seed + 1 + i * 401 + (batch + 1) * 1256) % (MAX_SEED + 1)
    hint(el, 'useVariation', { n })
    if (lastSamples === id) return
    paint(el.querySelector('canvas')!, [generate(kind, n)[0]], palette(n % 4))
    el.onclick = () => loadExample(kind, n)
  })
  lastSamples = id
}

function chooseTool(k: Tool) {
  tool = k
  for (const item of tools) pressed($(item), item === k)
  $('canvas').dataset.tool = k
  editor.refreshCursor()
}
for (const k of tools) $(k).onclick = () => chooseTool(k)
select('size').onchange = () => {
  const n = select('size').value
  $('sizeLabel').textContent = n + ' px'
  editor.refreshCursor()
  $('brushDot').style.width = $('brushDot').style.height = Number(n) + 4 + 'px'
}
function chooseColor(index: number) {
  ink = index
  if (tool !== 'fill') chooseTool('brush')
  colors()
}

function colors() {
  const index = THEMES.findIndex((_, i) => palette(i).join() === project.colors.join())
  select('theme').value = String(index === -1 ? 4 : index)
  $('themeLabel').textContent = t(THEMES[index] ?? 'custom')
  all('[data-color]').forEach((el, i) => {
    const color = project.colors[i]
    el.style.backgroundColor = color
    hint(el, 'swatch', { n: i + 1, hex: color.toUpperCase() })
    pressed(el, i + 1 === ink)
    el.innerHTML = i + 1 === ink ? icon('check') : ''
  })
  const color = project.colors[ink - 1]
  input('color').value = color
  input('hex').value = color.toUpperCase()
  $('nativePicker').style.backgroundColor = $('mobileColor').style.backgroundColor = color
}
all('[data-color]').forEach((el, i) => (el.onclick = () => chooseColor(i + 1)))
select('theme').onchange = () => change(() => (project.colors = palette(Number(select('theme').value))))
$('editColor').onclick = () => input('color').click()
function recolor(value: string) {
  if (!/^#?[a-f0-9]{6}$/i.test(value)) {
    notify('hexError')
    colors()
    return
  }
  const color = '#' + value.replace('#', '').toLowerCase()
  if (color === project.colors[ink - 1]) return colors()
  change(() => (project.colors[ink - 1] = color))
}
input('hex').onchange = () => recolor(input('hex').value.trim())
input('hex').onkeydown = (e) => {
  if (e.key === 'Escape') colors()
  if (e.key === 'Enter' || e.key === 'Escape') input('hex').blur()
}
input('color').onchange = () => recolor(input('color').value)

const frameDialog = $<HTMLDialogElement>('frameDialog')
function preparePreview() {
  if (frameDialog.open) {
    frameDialog.close()
    $('frameTools').focus({ preventScroll: true })
  }
  editor.end()
  pause()
  menu(false)
  $('toast').hidden = true
}
const shift = attachShift({
  project: () => project,
  t,
  beforeOpen: preparePreview,
  apply(frames) {
    change(() => (project.frames = frames))
    if (saved) notify('shiftDone')
  },
})
const replacement = attachReplace({
  project: () => project,
  ink: () => ink,
  t,
  beforeOpen: preparePreview,
  apply(frames) {
    change(() => (project.frames = frames))
    if (saved) notify('replaceDone')
  },
})

function preview() {
  paint(
    $<HTMLCanvasElement>('previewCanvas'),
    [project.frames[previewIndex]],
    project.colors,
    tiled ? 3 : 1,
  )
}
function speed() {
  input('fps').value = String(project.fps)
  $('fpsValue').textContent = project.fps + ' FPS'
  input('fps').style.setProperty('--progress', ((project.fps - 1) / 23) * 100 + '%')
}
let speedBefore: Project | undefined
input('fps').oninput = () => {
  speedBefore ??= structuredClone(project)
  project.fps = Number(input('fps').value)
  speed()
  exportInfo()
}
input('fps').onchange = () => {
  if (speedBefore && speedBefore.fps !== project.fps) commit(speedBefore)
  speedBefore = undefined
}
$('wrapEdges').onclick = () => {
  if (editor.busy()) return
  wrapEdges = !wrapEdges
  pressed($('wrapEdges'), wrapEdges)
  $('drawing').classList.toggle('wrapping', wrapEdges)
  editor.refreshCursor()
}
$('tilePreview').onclick = () => {
  tiled = !tiled
  pressed($('tilePreview'), tiled)
  preview()
}
function transport() {
  $('play').innerHTML = icon(playing ? 'pause' : 'play')
  hint($('play'), playing ? 'pause' : 'play')
  const running = playing || previewPlaying
  $('previewToggle').innerHTML = icon(running ? 'pause' : 'play')
  hint($('previewToggle'), running ? 'pausePreview' : 'playPreview')
}
function pause() {
  if (playing) {
    playing = false
    transport()
    save()
  }
}
$('previewToggle').onclick = () => {
  previewPlaying = !(playing || previewPlaying)
  pause()
  if (previewPlaying) previewIndex = project.current
  preview()
  transport()
}
$('play').onclick = () => {
  if (playing) return pause()
  editor.end()
  playing = true
  lastTick = performance.now()
  previewIndex = project.current
  preview()
  transport()
}
function tick(now: number) {
  const dt = 1000 / project.fps
  if (
    (playing || previewPlaying) &&
    !editor.previewingStroke() &&
    !document.hidden &&
    project.frames.length > 1 &&
    now - lastTick >= dt
  ) {
    lastTick = now - ((now - lastTick) % dt)
    previewIndex = (previewIndex + 1) % project.frames.length
    if (playing) {
      project.current = previewIndex
      editor.draw()
      markFrame()
    }
    preview()
  }
  requestAnimationFrame(tick)
}
function markFrame() {
  const n = project.current
  for (const action of frameActions) btn(action).disabled = !canEditFrame(project, action)
  $('counter').textContent = n + 1 + ' / ' + project.frames.length
  const strip = $('strip')
  all('[data-frame]').forEach((el, i) => {
    pressed(el, i === n)
    if (i === n) {
      const left = el.offsetLeft,
        right = left + el.offsetWidth
      if (left < strip.scrollLeft) strip.scrollLeft = left
      if (right > strip.scrollLeft + strip.clientWidth) strip.scrollLeft = right - strip.clientWidth
    }
  })
}
function go(n: number) {
  editor.end()
  pause()
  project.current = (n + project.frames.length) % project.frames.length
  previewIndex = project.current
  editor.draw()
  markFrame()
  preview()
  save()
}
$('previous').onclick = () => go(project.current - 1)
$('next').onclick = () => go(project.current + 1)
$('duplicate').onclick = () => change(() => duplicate(project))
$('addFrame').onclick = () => change(() => duplicate(project, true))
$('deleteFrame').onclick = () => change(() => removeFrame(project))
function timeline() {
  const length = project.frames.length
  if ($('frames').children.length !== length) {
    $('frames').innerHTML = project.frames
      .map(
        (_, i) =>
          `<button data-frame="${i}" class="checker"><canvas aria-hidden="true"></canvas><span>${i + 1}</span></button>`,
      )
      .join('')
  }
  all('[data-frame]').forEach((el, i) => {
    const frame = project.frames[i]
    hint(el, 'frame', { n: i + 1 })
    if (!frame.some(Boolean)) {
      el.title += ' · ' + t('emptyFrame')
      el.setAttribute('aria-label', el.title)
    }
    paint(el.querySelector('canvas')!, [frame], project.colors)
    el.onclick = () => go(i)
  })
  for (const id of ['duplicate', 'addFrame'] as const) {
    btn(id).disabled = length >= MAX_FRAMES
    hint($(id), length >= MAX_FRAMES ? 'maxFrames' : id, { n: MAX_FRAMES })
  }
  btn('deleteFrame').disabled = length === 1
  hint($('deleteFrame'), length === 1 ? 'lastFrame' : 'deleteFrame')
  markFrame()
}
function exportInfo() {
  $('singleInfo').textContent = 'PNG · ' + SIZE + ' × ' + SIZE + ' px'
  $('sheetInfo').textContent = 'PNG · ' + SIZE * project.frames.length + ' × ' + SIZE + ' px'
  $('projectInfo').textContent = '.pixelforge'
  $('dataInfo').textContent = 'JSON · ' + project.fps + ' FPS'
}
function render(keepPreview = false) {
  $('name').textContent = t(project.source === 'png' ? 'pngName' : ((project.kind + 'Name') as Key))
  all('[data-kind]').forEach((el) => pressed(el, !project.source && el.dataset.kind === project.kind))
  btn('undo').disabled = !history.past.length
  btn('redo').disabled = !history.future.length
  pressed($('tilePreview'), tiled)
  samples()
  colors()
  speed()
  timeline()
  editor.draw()
  if (!keepPreview) previewIndex = project.current
  preview()
  transport()
  exportInfo()
  status()
}

function localize() {
  document.documentElement.lang = locale
  document.title = 'SprigFrames · ' + t('app')
  select('language').value = savedLocale || 'auto'
  $('languageName').textContent = languages[locale]
  all('[data-text]').forEach((el) => (el.textContent = t(el.dataset.text as Key)))
  all('[data-label]').forEach((el) => hint(el, el.dataset.label as Key))
  all('[data-aria]').forEach((el) => el.setAttribute('aria-label', t(el.dataset.aria as Key)))
  $('canvas').setAttribute('aria-label', t('canvas', { n: SIZE }))
  $('previewCanvas').setAttribute('aria-label', t('preview'))
  $('wrapEdges').title += '\n' + t('wrapHelp')
  $('toast').hidden = true
  render(true)
  if (replacement.dialog.open) replacement.refresh()
  if (shift.dialog.open) shift.refresh()
}
function refreshLanguage() {
  const next = currentLanguage()
  if (locale === next) return
  locale = next
  localize()
}
window.addEventListener('languagechange', refreshLanguage)
select('language').onchange = () => {
  const choice = select('language').value
  savedLocale = choice === 'auto' ? null : choice
  refreshLanguage()
  try {
    if (savedLocale === null) localStorage.removeItem(LANG)
    else localStorage.setItem(LANG, savedLocale)
  } catch {
    notify('langError')
  }
}

function menu(open: boolean) {
  $('exportMenu').hidden = !open
  $('export').setAttribute('aria-expanded', String(open))
}
$('export').onclick = () => {
  pause()
  menu(Boolean($('exportMenu').hidden))
}
document.addEventListener('pointerdown', (e) => {
  if (!(e.target as HTMLElement).closest('.export-wrap')) menu(false)
})
document.addEventListener('focusin', (e) => {
  if (!(e.target as HTMLElement).closest('.export-wrap')) menu(false)
})
for (const key of exportsList)
  $(key).onclick = async () => {
    menu(false)
    $('export').focus()
    const p = project,
      base = filename(p)
    try {
      if (key === 'project')
        download(new Blob([serialize(p)], { type: 'application/octet-stream' }), base + '.pixelforge')
      else if (key === 'data')
        download(
          new Blob([JSON.stringify(metadata(p), null, 2)], { type: 'application/json' }),
          base + '.json',
        )
      else {
        const single = key === 'single'
        const name = base + (single ? '-' + (p.current + 1) : '-sheet') + '.png'
        download(await png(single ? [p.frames[p.current]] : p.frames, p.colors), name)
      }
      notify('exported')
    } catch {
      notify('exportError')
    }
  }
$('openProject').onclick = () => input('projectFile').click()
input('projectFile').onchange = async () => {
  const file = input('projectFile').files?.[0]
  input('projectFile').value = ''
  if (!file || btn('openProject').disabled) return
  const isPng = file.type === 'image/png' || /\.png$/i.test(file.name)
  btn('openProject').disabled = true
  btn('replaceColor').disabled = true
  btn('shiftPixels').disabled = true
  try {
    if (!isPng && file.size > 300000) throw new Error('projectError')
    const imported = isPng ? await openSheet(file, project) : readProject(await file.text())
    change(() => {
      project = imported
      batch = 0
      input('seed').value = String(project.seed)
      tiled = project.kind === 'tile'
    })
    if (saved) notify(isPng ? 'pngOpened' : 'opened', { n: imported.frames.length })
    else notify('saveError')
  } catch (error) {
    notify(error instanceof SheetError ? error.key : isPng ? 'pngFormat' : 'projectError')
  } finally {
    btn('openProject').disabled = false
    btn('replaceColor').disabled = false
    btn('shiftPixels').disabled = false
  }
}
$('frameTools').onclick = () => {
  editor.end()
  pause()
  frameDialog.showModal()
}
$('frameClose').onclick = () => frameDialog.close()
frameDialog.onclick = (e) => {
  if (e.target === frameDialog) frameDialog.close()
}
$('pingPong').setAttribute('aria-describedby', 'pingHint')
for (const action of frameActions) {
  $(action).onclick = () => {
    if (!canEditFrame(project, action)) return
    if (frameDialog.open) frameDialog.close()
    change(() => editFrame(project, action))
  }
}
const help = $<HTMLDialogElement>('help')
$('shortcuts').onclick = () => help.showModal()
$('close').onclick = () => help.close()
help.onclick = (e) => {
  if (e.target === help) help.close()
}
document.addEventListener('keydown', (e) => {
  if (shift.dialog.open) return shift.onKeyDown(e)
  if (e.key === 'Escape' && !$('exportMenu').hidden) {
    menu(false)
    $('export').focus()
    return
  }
  if (
    replacement.dialog.open ||
    help.open ||
    e.isComposing ||
    editor.busy() ||
    e.altKey ||
    (e.target as HTMLElement).isContentEditable ||
    (e.target as HTMLElement).matches('input,select,textarea')
  )
    return
  const key = e.key.toLowerCase()
  const action =
    e.ctrlKey || e.metaKey
      ? key === 'z'
        ? e.shiftKey
          ? 'redo'
          : 'undo'
        : key === 'y'
          ? 'redo'
          : null
      : (Object.entries(shortcuts).find(
          ([, v]) => v === (e.shiftKey ? 'Shift + ' : '') + key.toUpperCase(),
        )?.[0] ?? (key === ' ' && !(e.target as HTMLElement).closest('button') ? 'play' : null))
  if (frameDialog.open && action !== 'shiftPixels') return
  if (action) {
    e.preventDefault()
    if (!e.repeat || !['wrapEdges', 'mirrorX', 'mirrorY'].includes(action)) btn(action).click()
  }
})
function openPanel(name: string) {
  $('app').dataset.panel = name
  all('[data-panel]')
    .filter((el) => el.tagName === 'BUTTON')
    .forEach((el) => pressed(el, el.dataset.panel === name))
}
all('button[data-panel]').forEach((el) => (el.onclick = () => openPanel(el.dataset.panel!)))
$('mobileColor').onclick = () => {
  openPanel('palette')
  $('palette').scrollIntoView({ block: 'nearest' })
}
window.addEventListener('pagehide', () => {
  editor.end()
  if (saved && playing) save()
})

tiled = project.kind === 'tile'
openPanel('generator')
chooseTool('brush')
select('size').dispatchEvent(new Event('change'))
input('seed').value = String(project.seed)
localize()
if (warning) notify(warning)
else save()
requestAnimationFrame(tick)
