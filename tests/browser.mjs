// Exercise the production build in isolated, disposable SprigFrames browser contexts.
import { strict as assert } from 'node:assert'
import { mkdir, readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { PNG } from 'pngjs'
import { preview } from 'vite'
import { dictionaries } from '../src/i18n.ts'
import { generate } from '../src/art.ts'

const output = 'output/playwright/pixelforge'
await mkdir(output, { recursive: true })
const server = await preview({ preview: { host: '127.0.0.1', port: 0, open: false } })
const url = 'http://127.0.0.1:' + server.httpServer.address().port + '/'
const errors = []
let browser

async function open({ languages, language, ...options } = {}) {
  const context = await browser.newContext({
    locale: 'en-US',
    viewport: { width: 1366, height: 820 },
    ...options,
  })
  const page = await context.newPage()
  page.on('pageerror', (err) => errors.push(err.message))
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text())
  })
  page.setDefaultTimeout(5500)
  if (languages) {
    await page.addInitScript(
      ({ languages, language }) => {
        Object.defineProperty(navigator, 'languages', { get: () => languages })
        Object.defineProperty(navigator, 'language', { get: () => language })
      },
      { languages, language },
    )
  }
  await page.goto(url)
  await page.waitForSelector('#drawing[style]')
  return page
}
const state = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('pixelforge.project.v1')))
const capture = (page, name) =>
  page.screenshot({ path: output + '/' + name + '.png', fullPage: true, scale: 'css' })
const pixel = (page, x, y, selector = '#canvas') =>
  page
    .locator(selector)
    .evaluate((el, [x, y]) => Array.from(el.getContext('2d').getImageData(x, y, 1, 1).data), [x, y])

async function checkLayout(page, locale) {
  const failures = await page.evaluate(async () => {
    await document.fonts.ready
    // Let the canvas ResizeObserver fit the drawing after a viewport change.
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    const issues = []
    if (document.documentElement.scrollWidth > innerWidth) issues.push('document')
    const targets =
      'header, .panel, #toolbar, .timeline .row, #viewbar, button, #drawing, .mobile-nav, #swatches, #seedForm'
    for (const el of document.querySelectorAll(targets)) {
      const box = el.getBoundingClientRect()
      if (box.width === 0 || el.closest('#strip')) continue
      if (
        box.right > innerWidth + 1 ||
        box.left < -1 ||
        el.scrollWidth > el.clientWidth + (el.id === 'drawing' ? 3 : 2)
      ) {
        issues.push([
          el.id || el.textContent.trim().slice(0, 20),
          box.left,
          box.right,
          el.scrollWidth,
          el.clientWidth,
        ])
      }
    }
    return issues
  })
  assert.deepEqual(
    failures,
    [],
    locale + ' ' + page.viewportSize().width + 'px overflow ' + JSON.stringify(failures),
  )
}

async function locales() {
  for (const [languages, language, locale] of [
    [['fr-FR', 'zh-Hant-HK', 'en'], 'en-US', 'zh-TW'],
    [['zh-MO'], 'en', 'zh-TW'],
    [['zh-TW'], 'en', 'zh-TW'],
    [['zh-HK'], 'en', 'zh-TW'],
    [['zh-SG'], 'en', 'zh-CN'],
    [['zh-Hans'], 'en', 'zh-CN'],
    [['zh-CN'], 'en', 'zh-CN'],
    [['ko-KR', 'en'], 'en', 'ko'],
    [['de', 'ja-JP', 'zh'], 'en', 'ja'],
    [[], 'es-MX', 'es'],
    [['de', 'fr'], 'it-IT', 'en'],
    [['en-AU', 'es-419'], 'ko', 'en'],
  ]) {
    const page = await open({ languages, language })
    assert.equal(await page.getAttribute('html', 'lang'), locale)
    assert.equal(await page.textContent('#generate'), dictionaries[locale].generate)
    assert.equal(await page.inputValue('#language'), 'auto')
    await page.context().close()
  }
  const page = await open({ locale: 'es-ES' })
  assert.equal(await page.getAttribute('html', 'lang'), 'es')
  for (const [locale, dict] of Object.entries(dictionaries)) {
    await page.selectOption('#language', locale)
    assert.equal(await page.getAttribute('html', 'lang'), locale)
    const actual = await page.evaluate(() =>
      Array.from(document.querySelectorAll('[data-text]'), (e) => [e.dataset.text, e.textContent]),
    )
    for (const [key, value] of actual) assert.equal(value, dict[key])
    assert.equal(await page.getAttribute('#replaceColor', 'aria-label'), dict.replaceColor)
    assert.equal(await page.getAttribute('#replaceScope', 'aria-label'), dict.replaceScope)
    assert.equal(await page.getAttribute('#replaceNext', 'aria-label'), dict.replaceNext)
    await page.setViewportSize({ width: 1280, height: 760 })
    await page.click('#replaceColor')
    assert.equal(
      await page.getAttribute('#replaceTarget input[value="10"]', 'aria-label'),
      dict.swatch.replace('{n}', '10').replace('{hex}', '#35B65E'),
    )
    assert.equal(await page.textContent('#replaceHint'), dict.replacePick)
    await page.click('#replaceTarget input[value="21"]')
    await page.click('#replaceAll')
    for (const [width, height] of [
      [1280, 760],
      [390, 844],
      [320, 568],
    ]) {
      await page.setViewportSize({ width, height })
      await checkLayout(page, locale)
      assert.ok(
        await page
          .locator('#replaceDialog')
          .evaluate(
            (el) => el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1,
          ),
        locale + ' dialog overflow at ' + width,
      )
    }
    await page.click('#replaceClose')
    assert.equal(await page.getAttribute('#brush', 'aria-label'), dict.brush)
    for (const axis of ['X', 'Y']) {
      const id = 'mirror' + axis
      assert.equal(await page.getAttribute('#' + id, 'aria-label'), dict[id])
      assert.equal(await page.getAttribute('#' + id, 'aria-keyshortcuts'), axis)
      assert.equal(await page.getAttribute('#' + id, 'title'), dict[id] + ' (' + axis + ')')
    }
    assert.equal(await page.getAttribute('#wrapEdges', 'aria-label'), dict.wrapEdges)
    assert.equal(
      await page.getAttribute('#wrapEdges', 'title'),
      dict.wrapEdges + ' (W)\n' + dict.wrapHelp,
    )
    assert.equal(
      await page.getAttribute('#frameTools', 'aria-label'),
      dict.timeline + ' · ' + dict.frameTools,
    )
    assert.equal(await page.getAttribute('#canvas', 'aria-label'), dict.canvas.replaceAll('{n}', '48'))
    await page.reload()
    await page.waitForSelector('#drawing[style]')
    assert.equal(await page.inputValue('#language'), locale)
    for (const width of [1280, 965, 768, 681, 561, 560, 390, 375, 350, 320]) {
      await page.setViewportSize({ width, height: width > 960 ? 760 : 844 })
      if (width <= 960) {
        for (const name of ['palette', 'preview', 'generator']) {
          await page.click('button[data-panel="' + name + '"]')
          await checkLayout(page, locale)
        }
      } else await checkLayout(page, locale)
      if (width === 390) await capture(page, locale + '-phone')
      if (width === 320 || width === 965) {
        const gap = await page.evaluate(() => {
          const bounds = (sel) => document.querySelector(sel).getBoundingClientRect()
          return Math.min(
            bounds('.transport').left - bounds('#frameTools').right,
            bounds('.row-actions').left - bounds('.transport').right,
          )
        })
        assert.ok(gap >= -1, locale + ' timeline overlap at ' + width)
        await page.click('#frameTools')
        assert.equal(await page.textContent('#frameHeading'), dict.frameTools)
        await checkLayout(page, locale)
        await page.keyboard.press('Escape')
      }
    }
  }
  await page.selectOption('#language', 'auto')
  assert.equal(await page.evaluate(() => localStorage.getItem('pixelforge.language')), null)
  await page.reload()
  await page.waitForSelector('#drawing[style]')
  assert.equal(await page.getAttribute('html', 'lang'), 'es')
  assert.equal(await page.inputValue('#language'), 'auto')
  await page.context().close()
  console.log(
    '✓ Browser preference order, regional/script tags, fallback, six persisted manual choices, 10 widths × 6 locales',
  )
}

async function take(page, id) {
  await page.click('#export')
  const promise = page.waitForEvent('download')
  await page.click('#' + id)
  const download = await promise,
    name = download.suggestedFilename()
  const path = output + '/' + name
  await download.saveAs(path)
  return { name, bytes: await readFile(path) }
}
function assertPixels(png, frames, colors, expectTransparency = true) {
  assert.equal(png.width, frames.length * 48)
  assert.equal(png.height, 48)
  let transparent = 0,
    opaque = 0
  for (let i = 0; i < frames.length; i++) {
    for (let j = 0; j < 48 * 48; j++) {
      const offset = 4 * (Math.floor(j / 48) * png.width + 48 * i + (j % 48))
      const c = frames[i][j]
      const expected = c ? parseInt(colors[c - 1].slice(1) + 'ff', 16) : 0
      assert.equal(png.data.readUInt32BE(offset), expected, 'frame ' + i + ' pixel ' + j)
      if (c) opaque++
      else transparent++
    }
  }
  assert.equal(transparent > 0, expectTransparency)
  assert.ok(opaque > 0)
}

async function desktop() {
  const page = await open()
  await capture(page, 'editor')
  const click = (selector) => page.click(selector)
  const frameCount = () => page.locator('[data-frame]').count()
  await click('#shortcuts')
  assert.ok(await page.isVisible('#help'))
  await page.keyboard.press('Escape')
  for (const kind of ['chest', 'crystal', 'tile', 'tree']) {
    await click('[data-kind="' + kind + '"]')
    const p = await state(page)
    assert.equal(p.kind, kind)
    assert.deepEqual(
      p.frames,
      generate(kind, 4820).map((f) => Array.from(f)),
    )
    assert.equal(
      await page.locator('#previewCanvas').evaluate((c) => c.width),
      kind === 'tile' ? 144 : 48,
    )
    if (kind === 'tile') {
      await click('#previewToggle')
      const repeated = await page.locator('#previewCanvas').evaluate((c) => {
        const data = c.getContext('2d').getImageData(0, 0, 144, 144).data
        const rgba = new Uint32Array(data.buffer)
        return rgba.every((v, i) => v === rgba[(Math.floor(i / 144) % 48) * 144 + (i % 48)])
      })
      assert.ok(repeated)
      await click('#tilePreview')
      assert.equal(await page.locator('#previewCanvas').evaluate((c) => c.width), 48)
    }
  }
  await page.fill('#seed', 'bad')
  await click('#generate')
  assert.equal(await page.textContent('#toast'), dictionaries.en.seedError)
  await page.fill('#seed', '3210')
  await click('#generate')
  const source = await state(page)
  assert.equal(source.seed, 3210)
  await click('#refresh')
  await click('[data-sample="1"]')
  assert.notEqual((await state(page)).seed, 3210)
  await click('#undo')
  assert.deepEqual(await state(page), source)
  await click('#generate')
  assert.deepEqual(await state(page), source)
  await click('[data-frame="2"]')
  const original = await state(page)
  await page.keyboard.press('f')
  await click('#later')
  const moved = await state(page)
  assert.equal(moved.current, 3)
  assert.deepEqual(moved.frames[3], original.frames[2])
  await page.keyboard.press('Shift+h')
  const mirrored = await state(page)
  const pixels = mirrored.frames[3]
  for (let y = 0; y < 48; y++)
    for (let x = 0; x < 48; x++) assert.equal(pixels[y * 48 + x], moved.frames[3][y * 48 + 47 - x])
  await click('#frameTools')
  await click('#pingPong')
  const loop = await state(page)
  assert.equal(loop.frames.length, 10)
  assert.deepEqual(loop.frames.slice(6), mirrored.frames.slice(1, 5).reverse())
  await page.reload()
  await page.waitForSelector('#drawing[style]')
  assert.deepEqual(await state(page), loop)
  const strip = await take(page, 'sheet')
  assertPixels(PNG.sync.read(strip.bytes), loop.frames, loop.colors)
  await click('#generate')
  await click('[data-frame="2"]')
  await click('#duplicate')
  const dup = await state(page)
  assert.equal(dup.current, 3)
  assert.equal(await frameCount(), 7)
  assert.deepEqual(dup.frames[2], dup.frames[3])
  await click('#addFrame')
  assert.equal(await frameCount(), 8)
  assert.ok(!(await state(page)).frames[4].some(Boolean))
  await click('#deleteFrame')
  assert.equal(await frameCount(), 7)
  await click('#undo')
  await click('#redo')
  assert.equal(await frameCount(), 7)
  await click('#previous')
  assert.equal((await state(page)).current, 3)
  await click('#grid')
  await click('#onion')
  assert.ok(await page.isVisible('#lines'))
  assert.ok(await page.isVisible('#ghost'))
  await click('#zoomIn')
  await click('#hand')
  const zoomed = await page.locator('#canvas').boundingBox()
  await page.mouse.move(zoomed.x + 150, zoomed.y + 150)
  await page.mouse.down()
  await page.mouse.move(zoomed.x + 150, zoomed.y + 185)
  await page.mouse.up()
  assert.ok((await page.locator('#canvas').boundingBox()).y > zoomed.y)
  await click('#fit')
  await click('[data-color="16"]')
  await page.fill('#hex', '#AC3FEE')
  await page.press('#hex', 'Enter')
  const box = await page.locator('#canvas').boundingBox()
  const unit = box.width / 48
  assert.ok(Number.isInteger(unit))
  const at = (x, y) => [box.x + (x + 0.5) * unit, box.y + (y + 0.5) * unit]
  await page.mouse.move(...at(0, 0))
  await page.mouse.down()
  await page.mouse.move(...at(11, 0))
  await page.mouse.up()
  for (let i = 0; i <= 11; i++) assert.deepEqual(await pixel(page, i, 0), [172, 63, 238, 255])
  assert.equal((await state(page)).frames[2][0], 0)
  // Sampling must not stamp the newly selected color with a large brush.
  const beforePick = await state(page)
  await page.selectOption('#size', '8')
  await click('#picker')
  await page.mouse.click(...at(3, 0))
  assert.deepEqual(await state(page), beforePick)
  await page.selectOption('#size', '1')
  await click('#eraser')
  await page.mouse.click(...at(3, 0))
  assert.equal((await pixel(page, 3, 0))[3], 0)
  await page.keyboard.press('Control+z')
  assert.deepEqual(await pixel(page, 3, 0), [172, 63, 238, 255])
  await click('#redo')
  assert.equal((await pixel(page, 3, 0))[3], 0)
  const edited = await state(page)
  await page.selectOption('#language', 'zh-TW')
  assert.equal(await page.getAttribute('#eraser', 'aria-pressed'), 'true')
  assert.equal(await page.getAttribute('#grid', 'aria-pressed'), 'true')
  assert.deepEqual(await state(page), edited)
  await click('#undo')
  assert.equal((await pixel(page, 3, 0))[3], 255)
  await click('#redo')
  assert.deepEqual(await state(page), edited)
  await page.reload()
  await page.waitForSelector('#drawing[style]')
  assert.equal(await page.getAttribute('html', 'lang'), 'zh-TW')
  assert.deepEqual(await state(page), edited)
  assert.deepEqual(await pixel(page, 0, 0), [172, 63, 238, 255])
  await page.locator('#fps').press('Home')
  for (let i = 1; i < 8; i++) await page.locator('#fps').press('ArrowRight')
  assert.equal((await state(page)).fps, 8)
  await click('#play')
  await page.waitForFunction(() => !document.querySelector('#counter').textContent.startsWith('4 /'))
  await click('#play')
  await click('[data-frame="3"]')
  const p = await state(page)
  const single = await take(page, 'single')
  const sheet = await take(page, 'sheet')
  const json = await take(page, 'data')
  const info = JSON.parse(json.bytes.toString())
  assert.equal(single.name, 'pixelforge-tree-3210-4.png')
  assert.equal(info.image, sheet.name)
  assert.equal(info.frames.length, 7)
  assert.equal(info.width, 336)
  assert.equal(info.height, 48)
  assert.equal(info.fps, 8)
  info.frames.forEach((f, index) =>
    assert.deepEqual(f, { index, x: index * 48, y: 0, w: 48, h: 48, durationMs: 125 }),
  )
  assertPixels(PNG.sync.read(single.bytes), [p.frames[3]], p.colors)
  assertPixels(PNG.sync.read(sheet.bytes), p.frames, p.colors)
  const savedFile = await take(page, 'project')
  assert.match(savedFile.name, /\.pixelforge$/)
  await click('[data-kind="chest"]')
  const after = await state(page)
  const importProject = async (bytes) => {
    const chooser = page.waitForEvent('filechooser')
    await click('#openProject')
    await (
      await chooser
    ).setFiles({ name: 'example.pixelforge', mimeType: 'application/octet-stream', buffer: bytes })
  }
  await importProject(Buffer.from('{"version":1}'))
  await page.waitForFunction(
    (message) => document.getElementById('toast').textContent === message,
    dictionaries['zh-TW'].projectError,
  )
  assert.deepEqual(await state(page), after)
  await importProject(savedFile.bytes)
  await page.waitForFunction(
    () => document.querySelector('[data-kind="tree"]').getAttribute('aria-pressed') === 'true',
  )
  assert.deepEqual(await state(page), p)
  await click('#undo')
  assert.deepEqual(await state(page), after)
  console.log('✓ Project file round trip, invalid file recovery and import undo')
  await page.context().close()
  console.log(
    '✓ Generation, tiling, frame edits, undo/redo, localization during editing, persistence and playback',
  )
  console.log(
    '✓ Decoded 48×48 RGBA PNG and 336×48 strip, verified every pixel, JSON frame order and 125 ms timing',
  )
}

async function sheets() {
  const page = await open()
  await page.click('[data-kind="crystal"]')
  const before = await state(page)
  const importFile = async (bytes, name = 'personal-example.png') => {
    const picker = page.waitForEvent('filechooser')
    await page.click('#openProject')
    await (
      await picker
    ).setFiles({
      name,
      mimeType: name.endsWith('.png') ? 'image/png' : 'application/octet-stream',
      buffer: bytes,
    })
    await page.waitForFunction(() => !document.getElementById('openProject').disabled)
  }
  const traffic = []
  page.on('request', (req) => {
    if (/^https?:/.test(req.url())) traffic.push(req.url())
  })
  for (const name of ['tree-4820', 'chest-1208', 'crystal-9086', 'tile-3360']) {
    const original = await readFile('examples/pixelforge-' + name + '-sheet.png')
    await importFile(original)
    const loaded = await state(page)
    assert.equal(loaded.source, 'png')
    assert.equal(loaded.fps, before.fps)
    assert.equal(loaded.frames.length, 6)
    assert.equal(await page.textContent('#name'), dictionaries.en.pngName)
    assertPixels(PNG.sync.read(original), loaded.frames, loaded.colors, name !== 'tile-3360')
    const output = await take(page, 'sheet')
    assert.equal(output.name, 'pixelforge-import-sheet.png')
    assert.deepEqual(PNG.sync.read(output.bytes).data, PNG.sync.read(original).data)
    await page.click('#undo')
    assert.deepEqual(await state(page), before)
  }
  const fake = new PNG({ width: 48, height: 48 })
  fake.data.fill(0)
  fake.data[3] = 40
  const semiTransparent = PNG.sync.write(fake)
  for (let i = 0; i < 25; i++) fake.data.writeUInt32BE(0xff + i * 256, i * 4)
  for (const [key, data] of [
    ['pngSize', Buffer.alloc(2 * 1024 * 1024 + 1)],
    ['pngFormat', Buffer.from('invalid PNG')],
    ['pngPixels', PNG.sync.write(new PNG({ width: 47, height: 48, fill: true }))],
    ['pngColors', PNG.sync.write(fake)],
    ['pngAlpha', semiTransparent],
  ]) {
    await importFile(data)
    await page.waitForFunction(
      (text) => document.getElementById('toast').textContent === text,
      dictionaries.en[key],
    )
    assert.deepEqual(await state(page), before)
  }
  const single = await take(page, 'single')
  await importFile(single.bytes)
  const one = await state(page)
  assert.equal(one.frames.length, 1)
  assertPixels(PNG.sync.read(single.bytes), one.frames, one.colors)
  await page.click('#duplicate')
  assert.equal((await state(page)).frames.length, 2)
  const edited = await take(page, 'project')
  const info = JSON.parse((await take(page, 'data')).bytes.toString())
  assert.equal(info.source, 'png')
  assert.equal(info.image, 'pixelforge-import-sheet.png')
  assert.doesNotMatch(edited.bytes.toString(), /personal-example/)
  const saved = await state(page)
  await page.click('[data-kind="tree"]')
  await importFile(edited.bytes, edited.name)
  assert.deepEqual(await state(page), saved)
  assert.deepEqual(traffic, [])
  await page.reload()
  await page.waitForSelector('#drawing[style]')
  assert.equal(await page.textContent('#name'), dictionaries.en.pngName)
  assert.deepEqual(await state(page), saved)
  await page.context().close()
  console.log('✓ PNG sheet import, exact round trips, errors, undo, duplication, project and reload')
}

async function wrappedDrawing() {
  const page = await open()
  const enabled = (id) => page.getAttribute('#' + id, 'aria-pressed')
  const click = (id) => page.click('#' + id)
  await page.click('[data-kind="tile"]')
  assert.equal(await enabled('wrapEdges'), 'false')
  assert.equal(await enabled('tilePreview'), 'true')
  await click('tilePreview')
  assert.equal(await enabled('wrapEdges'), 'false')

  // One opaque reference frame and one transparent frame, imported through the real PNG picker.
  const strip = new PNG({ width: 96, height: 48 })
  strip.data.fill(0)
  for (let y = 0; y < 48; y++)
    for (let x = 0; x < 48; x++) {
      strip.data.writeUInt32BE(0x224466ff, 4 * (y * 96 + x))
    }
  await page.setInputFiles('#projectFile', {
    name: 'tiles.png',
    mimeType: 'image/png',
    buffer: PNG.sync.write(strip),
  })
  await page.waitForFunction(() => document.querySelectorAll('[data-frame]').length === 2)
  await click('next')
  await page.click('[data-color="16"]')
  const base = await state(page)
  assert.equal(base.current, 1)
  assert.ok(base.frames[1].every((c) => c === 0))
  const box = await page.locator('#canvas').boundingBox()
  const at = (x, y) => [box.x + (box.width * (x + 0.5)) / 48, box.y + (box.height * (y + 0.5)) / 48]
  const mouse = page.mouse
  const move = (x, y) => mouse.move(...at(x, y))
  const expectEdit = async (p) => {
    const actual = await state(page)
    assert.deepEqual(actual.frames[0], base.frames[0])
    assert.deepEqual(actual, p)
  }
  await page.selectOption('#size', '3')
  await mouse.click(...at(0, 0))
  const clipped = structuredClone(base)
  for (const i of [0, 1, 48, 49]) clipped.frames[1][i] = 16
  await expectEdit(clipped)
  await click('undo')
  await expectEdit(base)

  await click('wrapEdges')
  assert.equal(await enabled('wrapEdges'), 'true')
  assert.equal(await enabled('tilePreview'), 'true')
  await click('tilePreview')
  assert.equal(await enabled('wrapEdges'), 'true')
  await click('tilePreview')
  // A browser locale change and a manual override must both preserve the active mode.
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'languages', { get: () => ['zh-Hant-HK'] })
    window.dispatchEvent(new Event('languagechange'))
  })
  assert.equal(await page.textContent('#wrapEdges span[data-text]'), dictionaries['zh-TW'].wrapEdges)
  assert.equal(await enabled('wrapEdges'), 'true')
  await page.selectOption('#language', 'zh-CN')
  await page.evaluate(() => window.dispatchEvent(new Event('languagechange')))
  assert.equal(await page.getAttribute('html', 'lang'), 'zh-CN')
  assert.equal(await enabled('wrapEdges'), 'true')
  await move(0, 0)
  assert.equal(await page.locator('#cursor span:visible').count(), 4)
  await mouse.down()
  const corner = structuredClone(base)
  for (const x of [47, 0, 1]) for (const y of [47, 0, 1]) corner.frames[1][y * 48 + x] = 16
  const checkPreview = async (frame) => {
    const bytes = await page.locator('#previewCanvas').evaluate((canvas) => {
      if (canvas.width !== 144 || canvas.height !== 144) return []
      return Array.from(canvas.getContext('2d').getImageData(0, 0, 144, 144).data)
    })
    assert.equal(bytes.length, 144 * 144 * 4)
    const rgba = Buffer.from(bytes)
    const ink = parseInt(base.colors[15].slice(1) + 'ff', 16)
    for (let y = 0; y < 144; y++)
      for (let x = 0; x < 144; x++) {
        const expected = frame[(y % 48) * 48 + (x % 48)] === 16 ? ink : 0
        assert.equal(rgba.readUInt32BE(4 * (y * 144 + x)), expected, 'preview pixel ' + x + ',' + y)
      }
  }
  // Observe the 3 × 3 preview during a stroke, before the undo step is recorded.
  await checkPreview(corner.frames[1])
  await expectEdit(base)
  await mouse.up()
  await expectEdit(corner)
  await click('undo')
  await expectEdit(base)
  await click('redo')
  await expectEdit(corner)

  await click('picker')
  await mouse.click(...at(47, 47))
  assert.equal(await enabled('brush'), 'true')
  assert.equal(await page.getAttribute('[data-color="16"]', 'aria-pressed'), 'true')
  await expectEdit(corner)
  await click('eraser')
  await mouse.click(...at(0, 0))
  await expectEdit(base)
  await click('undo')
  await expectEdit(corner)
  await click('redo')
  await expectEdit(base)

  await click('brush')
  await page.selectOption('#size', '1')
  await move(46, 46)
  await mouse.down()
  await move(50, 50)
  await move(53, 50)
  await move(53, 47)
  assert.equal(await page.textContent('#position'), 'X 5  Y 47')
  const drawn = structuredClone(base)
  for (const [x, y] of [
    [46, 46],
    [47, 47],
    [0, 0],
    [1, 1],
    [2, 2],
    [3, 2],
    [4, 2],
    [5, 2],
    [5, 1],
    [5, 0],
    [5, 47],
  ]) {
    drawn.frames[1][y * 48 + x] = 16
  }
  await checkPreview(drawn.frames[1])
  await mouse.up()
  await expectEdit(drawn)
  await click('undo')
  await expectEdit(base)
  await click('redo')
  await expectEdit(drawn)

  // Drag back through the opposite corner, erasing with the secondary mouse button.
  await move(2, 2)
  await mouse.down({ button: 'right' })
  await move(-2, -2)
  await mouse.up({ button: 'right' })
  const erased = structuredClone(drawn)
  for (const n of [46, 47, 0, 1, 2]) erased.frames[1][n * 48 + n] = 0
  await expectEdit(erased)
  await click('undo')
  await expectEdit(drawn)
  await click('redo')
  await expectEdit(erased)
  assertPixels(PNG.sync.read((await take(page, 'sheet')).bytes), erased.frames, erased.colors)
  assertPixels(PNG.sync.read((await take(page, 'single')).bytes), [erased.frames[1]], erased.colors)

  await mouse.click(...at(0, 0))
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('Enter')
  assert.equal((await state(page)).frames[1][48 * 48 - 1], 16)
  await page.keyboard.press('w')
  assert.equal(await enabled('wrapEdges'), 'false')
  assert.equal(await enabled('tilePreview'), 'true')
  await click('undo')
  await click('undo')
  await expectEdit(erased)
  await page.keyboard.press('w')
  await click('previous')
  await click('next')
  assert.equal(await enabled('wrapEdges'), 'true')
  await page.reload()
  await page.waitForSelector('#drawing[style]')
  assert.equal(await enabled('wrapEdges'), 'false')
  await expectEdit(erased)
  await page.context().close()
  console.log(
    '✓ Wrapped brush, live 3 × 3 preview, corner erasure, keyboard, stroke undo/redo and exact two-frame PNG export',
  )
}

async function mirroredDrawing() {
  const page = await open({ reducedMotion: 'reduce' })
  const mouse = page.mouse
  const press = (key) => page.keyboard.press(key)
  const canvas = page.locator('#canvas')
  let box = await canvas.boundingBox()
  const at = (x, y) => [box.x + ((x + 0.5) * box.width) / 48, box.y + ((y + 0.5) * box.height) / 48]
  const checkAxes = async (x, y) => {
    for (const [axis, active] of [
      ['X', x],
      ['Y', y],
    ]) {
      assert.equal(await page.getAttribute('#mirror' + axis, 'aria-pressed'), String(active))
      assert.equal(await page.isVisible('#mirrorAxis' + axis), active)
    }
  }
  await page.click('#addFrame')
  const blank = await state(page)
  const dots = structuredClone(blank)
  for (const x of [2, 45]) for (const y of [3, 44]) dots.frames[1][48 * y + x] = 10
  await checkAxes(false, false)
  await page.click('#mirrorX')
  await checkAxes(true, false)
  // One fast move must leave matching steps on both sides of the vertical guide.
  await mouse.move(...at(2, 3))
  await mouse.down()
  await mouse.move(...at(10, 7))
  await mouse.up()
  const slopes = structuredClone(blank)
  for (const [i, y] of [3, 4, 4, 5, 5, 6, 6, 7, 7].entries()) {
    for (const x of [2 + i, 45 - i]) slopes.frames[1][48 * y + x] = 10
  }
  assert.deepEqual(await state(page), slopes)
  await press('Control+z')
  await press('y')
  await press('x')
  await checkAxes(false, true)
  await press('Enter')
  const pair = structuredClone(blank)
  for (const y of [3, 44]) pair.frames[1][48 * y + 2] = 10
  assert.deepEqual(await state(page), pair)
  await mouse.click(...at(2, 44), { button: 'right' })
  assert.deepEqual(await state(page), blank)
  await page.keyboard.down('x')
  await page.keyboard.down('x')
  await page.keyboard.up('x')
  await page.selectOption('#language', 'zh-TW')
  await checkAxes(true, true)
  assert.deepEqual(await state(page), blank)

  // The guides and all four live cursors use the zoomed canvas coordinates.
  await page.click('#zoomIn')
  box = await canvas.boundingBox()
  assert.equal((await page.locator('#mirrorAxisX').boundingBox()).x, box.x + box.width / 2)
  assert.equal((await page.locator('#mirrorAxisY').boundingBox()).y, box.y + box.height / 2)
  await mouse.move(...at(2, 3))
  assert.equal(await page.locator('#cursor span:visible').count(), 4)
  await mouse.down()
  assert.equal((await pixel(page, 45, 44, '#previewCanvas'))[3], 255)
  await mouse.up()
  assert.deepEqual(await state(page), dots)
  await press('Control+z')
  assert.deepEqual(await state(page), blank)
  await press('Control+y')
  await checkAxes(true, true)
  assert.deepEqual(await state(page), dots)
  await page.click('#grid')
  assertPixels(PNG.sync.read((await take(page, 'single')).bytes), [dots.frames[1]], dots.colors)
  assertPixels(PNG.sync.read((await take(page, 'sheet')).bytes), dots.frames, dots.colors)
  assert.deepEqual(JSON.parse((await take(page, 'project')).bytes.toString()), dots)

  // Mirroring must not spread fill between islands or change the sampled color.
  await page.click('#fill')
  await page.click('[data-color="16"]')
  assert.equal(await page.locator('.mirror-axis:visible').count(), 0)
  await mouse.click(...at(2, 3))
  const filled = structuredClone(dots)
  filled.frames[1][3 * 48 + 2] = 16
  assert.deepEqual(await state(page), filled)
  await page.click('#picker')
  assert.equal(await page.locator('.mirror-axis:visible').count(), 0)
  await mouse.click(...at(45, 44))
  assert.equal(await page.getAttribute('[data-color="10"]', 'aria-pressed'), 'true')
  await checkAxes(true, true)
  assert.deepEqual(await state(page), filled)
  await press('e')
  await press('Enter')
  assert.deepEqual(await state(page), blank)
  await press('Control+z')
  assert.deepEqual(await state(page), filled)
  await press('Control+z')
  await press('Control+z')
  assert.deepEqual(await state(page), blank)

  await page.click('#fit')
  box = await canvas.boundingBox()
  await press('b')
  await press('w')
  const crossEdge = async () => {
    await mouse.move(...at(46, 12))
    await mouse.down()
    await mouse.move(...at(50, 12))
  }
  await crossEdge()
  for (const key of ['x', 'y', 'w']) await press(key)
  await checkAxes(true, true)
  assert.equal((await pixel(page, 45, 35))[3], 255)
  await press('Escape')
  await mouse.up()
  assert.equal((await pixel(page, 45, 35))[3], 0)
  assert.deepEqual(await state(page), blank)
  await press('Control+y')
  assert.deepEqual(await state(page), dots)
  await press('Control+z')
  await crossEdge()
  await press('Tab')
  await mouse.move(...at(12, 8))
  await mouse.up()
  const wrapped = structuredClone(blank)
  for (const x of [0, 1, 2, 45, 46, 47]) for (const y of [12, 35]) wrapped.frames[1][48 * y + x] = 10
  assert.deepEqual(await state(page), wrapped)
  await press('Control+z')
  assert.deepEqual(await state(page), blank)
  await press('Control+y')
  assert.deepEqual(await state(page), wrapped)
  await page.reload()
  await page.waitForSelector('#drawing[style]')
  await checkAxes(false, false)
  assert.deepEqual(await state(page), wrapped)
  await page.context().close()
  console.log('✓ Mirrored pencil and eraser, zoom, exports, fill, picker, interrupted wrap and history')
}

async function interruptedStrokes() {
  const page = await open({ reducedMotion: 'reduce' })
  const canvas = page.locator('#canvas')
  const box = await canvas.boundingBox()
  const at = (x, y) => [box.x + ((x + 0.5) * box.width) / 48, box.y + ((y + 0.5) * box.height) / 48]
  const move = (x, y) => page.mouse.move(...at(x, y))
  const press = (key) => page.keyboard.press(key)
  const wrapping = () => page.getAttribute('#wrapEdges', 'aria-pressed')
  await canvas.evaluate((el) => {
    el.addEventListener('pointerdown', (e) => (el.dataset.testPointer = String(e.pointerId)))
  })
  const captured = () => canvas.evaluate((el) => el.hasPointerCapture(Number(el.dataset.testPointer)))
  const release = () => canvas.evaluate((el) => el.releasePointerCapture(Number(el.dataset.testPointer)))
  const start = async () => {
    await move(46, 12)
    await page.mouse.down()
    await move(50, 12)
    assert.ok(await captured())
  }
  const returnAndLift = async () => {
    await move(9, 34)
    await page.mouse.up()
  }
  await page.click('#addFrame')
  await page.click('#wrapEdges')
  await page.click('#tilePreview')
  const blank = await state(page)
  const five = structuredClone(blank)
  for (const x of [46, 47, 0, 1, 2]) five.frames[1][12 * 48 + x] = 10

  // Cancelling a live stroke must preserve a pre-existing redo branch.
  await page.mouse.click(...at(6, 7))
  const marker = await state(page)
  await press('Control+z')
  await start()
  for (const key of ['w', 'Control+z', ']']) await press(key)
  assert.equal(await wrapping(), 'true')
  assert.deepEqual(await state(page), blank)
  assert.equal((await pixel(page, 2, 12))[3], 255)
  await press('Escape')
  assert.equal(await captured(), false)
  assert.equal((await pixel(page, 2, 12))[3], 0)
  assert.equal((await pixel(page, 50, 60, '#previewCanvas'))[3], 0)
  await returnAndLift()
  assert.deepEqual(await state(page), blank)
  await press('Control+Shift+z')
  assert.deepEqual(await state(page), marker)
  await press('Control+z')

  // Losing focus commits only the sampled segment. A late release must not draw on another frame.
  await start()
  await press('Tab')
  assert.equal(await captured(), false)
  assert.deepEqual(await state(page), five)
  await press(']')
  assert.equal((await state(page)).current, 2)
  await returnAndLift()
  await press('[')
  assert.deepEqual(await state(page), five)
  await press('Control+z')
  assert.deepEqual(await state(page), blank)
  await press('Control+Shift+z')
  assert.deepEqual(await state(page), five)
  await press('Control+z')

  for (const mode of ['lost', 'cancel', 'noButtons']) {
    await start()
    if (mode === 'lost') await release()
    else {
      const pointerId = Number(await canvas.getAttribute('data-test-pointer'))
      const [clientX, clientY] = at(9, 34)
      await canvas.dispatchEvent(mode === 'cancel' ? 'pointercancel' : 'pointermove', {
        pointerId,
        isPrimary: true,
        pointerType: 'mouse',
        buttons: 0,
        clientX,
        clientY,
      })
    }
    await returnAndLift()
    assert.deepEqual(await state(page), five, mode)
    await press('Control+z')
    assert.deepEqual(await state(page), blank, mode)
  }

  // Chrome sends no lostpointercapture if capture was released before the first move.
  await move(46, 12)
  await page.mouse.down()
  await release()
  await move(50, 12)
  await page.mouse.up()
  await press('w')
  assert.equal(await wrapping(), 'false')
  await move(9, 34)
  const dot = structuredClone(blank)
  dot.frames[1][12 * 48 + 46] = 10
  assert.deepEqual(await state(page), dot)
  assert.equal((await pixel(page, 9, 34))[3], 0)
  await press('Control+z')
  assert.deepEqual(await state(page), blank)

  // Ordinary erasing must also stop on window blur, with one undo step.
  await page.click('#fill')
  await page.mouse.click(...at(24, 24))
  const solid = await state(page)
  await page.click('#eraser')
  await start()
  await press('Escape')
  await returnAndLift()
  assert.deepEqual(await state(page), solid)
  await start()
  await page.evaluate(() => window.dispatchEvent(new Event('blur')))
  await returnAndLift()
  const clipped = structuredClone(solid)
  for (const x of [46, 47]) clipped.frames[1][12 * 48 + x] = 0
  assert.deepEqual(await state(page), clipped)
  await press('Control+z')
  assert.deepEqual(await state(page), solid)
  await page.context().close()
  console.log('✓ Esc rollback, focus and capture loss, stray hover, shortcuts, frame safety and history')
}

async function replaceColors() {
  const page = await open({ reducedMotion: 'reduce' })
  const key = (value) => page.keyboard.press(value)
  const focused = () => page.evaluate(() => document.activeElement.id)
  const file = async (buffer) => {
    await page.setInputFiles('#projectFile', {
      name: 'test.pixelforge',
      mimeType: 'application/octet-stream',
      buffer,
    })
    await page.waitForFunction(() => !document.getElementById('openProject').disabled)
  }
  const original = await state(page)
  original.current = 1
  original.fps = 13
  original.frames = Array.from({ length: 4 }, () => Array(48 * 48).fill(0))
  original.frames[0][0] = 11
  original.frames[1].splice(0, 4, 10, 11, 0, 10)
  original.frames[3][5] = 10
  original.colors[9] = '#ff0000'
  original.colors[10] = '#FF0000'
  original.colors[0] = '#00ff00'
  await file(Buffer.from(JSON.stringify(original)))
  assert.deepEqual(await state(page), original)
  const red = [255, 0, 0, 255]
  const green = [0, 255, 0, 255]
  await page.focus('#canvas')
  await key('c')
  assert.equal(await focused(), 'replaceCurrent')
  assert.equal(
    await page.textContent('#replaceMatches'),
    dictionaries.en.replaceMatches.replace('{n}', '2'),
  )
  assert.equal(await page.textContent('#replaceHint'), dictionaries.en.replacePick)
  assert.ok(await page.isDisabled('#replaceApply'))
  await key('ArrowRight')
  await key('Tab')
  await key('ArrowRight')
  assert.ok(await page.isChecked('#replaceSource input[value="11"]'))
  await key('ArrowLeft')
  await key('Tab')
  await key('Space')
  assert.equal(
    await page.textContent('#replaceMatches'),
    dictionaries.en.replaceMatches.replace('{n}', '3'),
  )
  assert.equal(
    await page.textContent('#replaceAffected'),
    dictionaries.en.replaceAffected.replace('{n}', '2'),
  )
  assert.deepEqual(await pixel(page, 0, 0, '#replaceBefore'), red)
  assert.deepEqual(await pixel(page, 0, 0, '#replaceAfter'), green)
  assert.deepEqual(await pixel(page, 1, 0, '#replaceAfter'), red)
  assert.deepEqual(await pixel(page, 2, 0, '#replaceAfter'), [0, 0, 0, 0])
  assert.deepEqual(await pixel(page, 0, 0), red)
  await key('Tab')
  await key('Tab')
  assert.equal(await focused(), 'replaceNext')
  await key('Enter')
  assert.equal(await page.textContent('#replacePreviewFrame'), 'Frame 4')
  assert.deepEqual(await pixel(page, 5, 0, '#replaceAfter'), green)
  for (const shortcut of [']', 'Control+z', 'r', 'x']) await key(shortcut)
  assert.deepEqual(await state(page), original)
  await key('Escape')
  assert.equal(await focused(), 'canvas')
  assert.deepEqual(await state(page), original)
  assert.equal(await page.getAttribute('#mirrorX', 'aria-pressed'), 'false')

  // A fresh dialog always starts with current frame and no destination.
  await key('c')
  assert.ok(await page.isChecked('#replaceCurrent'))
  assert.ok(await page.isDisabled('#replaceApply'))
  for (const stroke of ['Tab', 'Tab', 'Space', 'Tab', 'Tab']) await key(stroke)
  assert.equal(await focused(), 'replaceApply')
  await key('Enter')
  assert.equal(await focused(), 'canvas')
  const one = structuredClone(original)
  one.frames[1][0] = one.frames[1][3] = 1
  assert.deepEqual(await state(page), one)
  assert.deepEqual(await pixel(page, 0, 0), green)
  await key('Control+z')
  assert.deepEqual(await state(page), original)

  // Invalid choices and cancellation preserve the redo branch.
  await page.click('#replaceColor')
  await page.click('#replaceTarget input[value="10"]')
  assert.equal(await page.textContent('#replaceHint'), dictionaries.en.replaceSame)
  assert.ok(await page.isDisabled('#replaceApply'))
  await page.click('#replaceSource input[value="24"]')
  assert.equal(await page.textContent('#replaceHint'), dictionaries.en.replaceNone)
  assert.ok(await page.isDisabled('#replaceApply'))
  await page.click('#replaceSource input[value="11"]')
  assert.ok(await page.isEnabled('#replaceApply'))
  await page.click('#replaceCancel')
  assert.equal(await focused(), 'replaceColor')
  assert.deepEqual(await state(page), original)
  await page.click('#redo')
  assert.deepEqual(await state(page), one)
  await page.click('#undo')

  // Equal RGB values must still produce a real, serializable index change.
  await page.click('#replaceColor')
  await page.click('#replaceAll')
  await page.click('#replaceTarget input[value="11"]')
  assert.equal(await page.textContent('#replaceHint'), dictionaries.en.replaceIdentical)
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'languages', { get: () => ['zh-Hant-HK'] })
    window.dispatchEvent(new Event('languagechange'))
  })
  assert.equal(await page.textContent('#replaceHint'), dictionaries['zh-TW'].replaceIdentical)
  assert.ok(await page.isChecked('#replaceAll'))
  assert.ok(await page.isChecked('#replaceTarget input[value="11"]'))
  await page.click('#replaceApply')
  const all = structuredClone(original)
  all.frames[1][0] = all.frames[1][3] = all.frames[3][5] = 11
  assert.deepEqual(await state(page), all)
  await page.click('#undo')
  assert.deepEqual(await state(page), original)
  await page.click('#redo')
  assert.deepEqual(await state(page), all)
  assertPixels(PNG.sync.read((await take(page, 'sheet')).bytes), all.frames, all.colors)
  const data = JSON.parse((await take(page, 'data')).bytes.toString())
  assert.equal(data.fps, 13)
  assert.ok(data.frames.every((f) => f.durationMs === 76.923))
  const project = await take(page, 'project')
  assert.deepEqual(JSON.parse(project.bytes.toString()), all)
  await page.click('#undo')
  await file(project.bytes)
  assert.deepEqual(await state(page), all)
  await page.reload()
  await page.waitForSelector('#drawing[style]')
  assert.deepEqual(await state(page), all)
  await page.context().close()
  console.log(
    '✓ Index previews, scope, keyboard focus, cancellation, equal RGB, history, exports and v1 reload',
  )
}

async function replaceOnPhones() {
  for (const [width, height, locale] of [
    [320, 568, 'es'],
    [390, 844, 'zh-CN'],
  ]) {
    const page = await open({ viewport: { width, height }, isMobile: true, hasTouch: true, locale })
    await page.tap('#addFrame')
    const original = await state(page)
    await page.tap('#mobileColor')
    await page.tap('#replaceColor')
    await page.tap('#replaceTarget input[value="21"]')
    assert.ok(await page.isDisabled('#replaceApply'))
    assert.equal(await page.textContent('#replaceHint'), dictionaries[locale].replaceNone)
    await page.tap('#replaceAll')
    assert.ok(await page.isEnabled('#replaceApply'))
    assert.equal(
      await page.textContent('#replaceMatches'),
      dictionaries[locale].replaceMatches.replace('{n}', '1372'),
    )
    assert.equal(
      await page.textContent('#replacePreviewFrame'),
      dictionaries[locale].frame.replace('{n}', '1'),
    )
    await page.tap('#replacePrevious')
    assert.equal(
      await page.textContent('#replacePreviewFrame'),
      dictionaries[locale].frame.replace('{n}', '7'),
    )
    await checkLayout(page, locale)
    const visible = await page
      .locator('#replaceDialog')
      .evaluate((el) => el.scrollHeight <= el.clientHeight + 1 && el.scrollWidth <= el.clientWidth + 1)
    assert.ok(visible, 'dialog must fit at ' + width + 'px')
    await page.tap('#replaceApply')
    const edited = structuredClone(original)
    edited.frames = original.frames.map((f) => f.map((c) => (c === 10 ? 21 : c)))
    assert.deepEqual(await state(page), edited)
    await page.tap('#undo')
    assert.deepEqual(await state(page), original)
    await page.context().close()
  }
  console.log(
    '✓ Touch replacement on 320 and 390px screens, blank frame recovery and exact all-frame results',
  )
}

async function touch() {
  const page = await open({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 375, height: 812 },
    deviceScaleFactor: 2,
    locale: 'ja-JP',
  })
  await page.tap('#frameTools')
  assert.ok(await page.isDisabled('#earlier'))
  await page.tap('#rotateRight')
  await page.tap('#undo')
  await page.tap('#addFrame')
  const box = await page.locator('#canvas').boundingBox()
  const pixelTap = (x, y) =>
    page.touchscreen.tap(box.x + (box.width * (x + 0.5)) / 48, box.y + (box.height * (y + 0.5)) / 48)
  const blank = await state(page)
  await page.tap('#mirrorX')
  await page.tap('#mirrorY')
  await page.selectOption('#size', '2')
  await pixelTap(23, 23)
  const center = structuredClone(blank)
  for (const x of [22, 23, 24, 25]) for (const y of [22, 23, 24, 25]) center.frames[1][48 * y + x] = 10
  assert.deepEqual(await state(page), center)
  await page.tap('#undo')
  assert.deepEqual(await state(page), blank)
  await page.selectOption('#size', '1')
  await page.tap('#mirrorX')
  await page.tap('#mirrorY')
  await pixelTap(47, 47)
  assert.equal((await state(page)).frames[1][48 * 48 - 1], 10)
  await page.tap('#eraser')
  await pixelTap(47, 47)
  assert.equal((await pixel(page, 47, 47))[3], 0)
  await page.tap('#undo')
  await page.tap('#fill')
  await pixelTap(0, 0)
  assert.ok((await state(page)).frames[1].every((c) => c === 10))
  await page.tap('#undo')
  await page.tap('#picker')
  await pixelTap(47, 47)
  assert.equal(await page.getAttribute('#brush', 'aria-pressed'), 'true')
  await page.tap('#wrapEdges')
  await page.selectOption('#size', '3')
  await pixelTap(47, 47)
  const corner = (await state(page)).frames[1]
  assert.equal(corner.filter(Boolean).length, 9)
  for (const x of [46, 47, 0]) for (const y of [46, 47, 0]) assert.equal(corner[y * 48 + x], 10)
  await page.tap('#undo')
  assert.equal((await state(page)).frames[1].filter(Boolean).length, 1)
  await page.tap('#mobileColor')
  await page.tap('[data-color="22"]')
  await page.selectOption('#language', 'ko')
  assert.equal(await page.getAttribute('[data-color="22"]', 'aria-pressed'), 'true')
  await checkLayout(page, 'ko')
  await page.context().close()
  console.log(
    '✓ Touch at 2× density, mirror controls, center and corner, bucket, eyedropper, palette, language switch',
  )
}

try {
  browser = await chromium.launch({
    channel: process.env.PIXELFORGE_BROWSER || 'chrome',
    headless: true,
  })
  await desktop()
  await sheets()
  await wrappedDrawing()
  await mirroredDrawing()
  await interruptedStrokes()
  await touch()
  await replaceColors()
  await replaceOnPhones()
  await locales()
  assert.deepEqual(errors, [])
  console.log('✓ No browser errors')
} finally {
  await browser?.close()
  await server.close()
}
