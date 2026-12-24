import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { PNG } from 'pngjs'
import { SIZE } from '../src/art.ts'
import { MAX_FRAMES, metadata, filename, readProject, serialize } from '../src/project.ts'
import { inspectPng, maxPngBytes, splitSheet } from '../src/sheet.ts'

const settings = { kind: 'tree', seed: 3, fps: 11 }
const buffer = (bytes) => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length)
const transparent = (n) => ({
  width: SIZE * n,
  height: SIZE,
  data: new Uint8ClampedArray(SIZE * SIZE * n * 4),
})

for (const name of ['tree-4820', 'crystal-9086', 'chest-1208', 'tile-3360']) {
  test('PNG import preserves every visible pixel of ' + name, async () => {
    const bytes = await readFile('examples/pixelforge-' + name + '-sheet.png')
    const png = PNG.sync.read(bytes)
    assert.deepEqual(inspectPng(buffer(bytes)), { width: png.width, height: png.height })
    const p = splitSheet(png, settings)
    assert.equal(p.frames.length, png.width / SIZE)
    assert.equal(p.fps, settings.fps)
    assert.equal(p.current, 0)
    for (const [i, frame] of p.frames.entries()) {
      for (const [j, index] of frame.entries()) {
        const offset = 4 * (Math.floor(j / SIZE) * png.width + i * SIZE + (j % SIZE))
        const expected = index ? parseInt(p.colors[index - 1].slice(1) + 'ff', 16) : 0
        assert.equal(png.data.readUInt32BE(offset), expected)
      }
    }
    assert.deepEqual(readProject(serialize(p)), p)
    assert.equal(filename(p), 'pixelforge-import')
    assert.equal(metadata(p).source, 'png')
    assert.equal('seed' in metadata(p), false)
    assert.equal('kind' in metadata(p), false)
  })
}

test('index zero discards invisible RGB and black is an editable opaque color', () => {
  const sheet = transparent(MAX_FRAMES)
  sheet.data.set([240, 189, 233, 0, 0, 0, 0, 255])
  sheet.data.set([0, 0, 0, 255], sheet.data.length - 4)
  const p = splitSheet(sheet, { ...settings, filename: 'private.png' })
  assert.equal(p.frames.length, MAX_FRAMES)
  assert.deepEqual([...p.frames[0].slice(0, 2)], [0, 1])
  assert.equal(p.frames.at(-1).at(-1), 1)
  assert.equal(p.colors[0], '#000000')
  assert.doesNotMatch(serialize(p), /private|f0bde9/i)
})

test('rejects malformed, oversized and animated PNGs before decoding', async () => {
  const raw = await readFile('examples/pixelforge-tree-4820-sheet.png')
  const changed = (offset, value) => {
    const copy = Buffer.from(raw)
    copy.writeUInt32BE(value, offset)
    return buffer(copy)
  }
  assert.throws(() => inspectPng(new ArrayBuffer(maxPngBytes + 1)), /pngSize/)
  for (const bad of [
    new ArrayBuffer(0),
    changed(0, 0),
    changed(12, 0),
    changed(33, 0xffffffff),
    changed(37, 0x6163544c),
    changed(24, 0x10060000),
    buffer(raw.subarray(0, 50)),
  ])
    assert.throws(() => inspectPng(bad), /pngFormat/)
  for (const bad of [
    changed(16, 0),
    changed(16, 49),
    changed(20, 96),
    changed(16, SIZE * (MAX_FRAMES + 1)),
  ])
    assert.throws(() => inspectPng(bad), /pngPixels/)
})

test('applies the palette budget across frames without partial edits or quantization', () => {
  const p = transparent(2)
  for (let i = 0; i < 24; i++) p.data.set([i, 0, 0, 255], i * 4)
  assert.equal(splitSheet(p, settings).frames[0][23], 24)
  p.data.set([25, 0, 0, 255], SIZE * 4)
  assert.throws(() => splitSheet(p, settings), /pngColors/)
  p.data[SIZE * 4 + 3] = 127
  assert.throws(() => splitSheet(p, settings), /pngAlpha/)
  p.data[SIZE * 4 + 3] = 0
  assert.equal(splitSheet(p, settings).frames[1][0], 0)
  assert.throws(() => splitSheet({ ...p, width: SIZE }, settings), /pngFormat/)
})
