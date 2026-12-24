import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { PNG } from 'pngjs'
import { createProject, filename, metadata } from '../src/project.ts'
import { SIZE } from '../src/art.ts'

for (const [kind, seed] of [
  ['tree', 4820],
  ['chest', 1208],
  ['crystal', 9086],
  ['tile', 3360],
]) {
  test('bundled ' + kind + ' matches its seed, timing, and palette', async () => {
    const p = createProject(kind, seed)
    const info = JSON.parse(await readFile('examples/' + filename(p) + '.json', 'utf8'))
    assert.deepEqual(info, metadata(p))
    const png = PNG.sync.read(await readFile('examples/' + info.image))
    assert.equal(png.width, SIZE * p.frames.length)
    assert.equal(png.height, SIZE)
    for (const [i, frame] of p.frames.entries()) {
      for (const [j, color] of frame.entries()) {
        const offset = 4 * (Math.floor(j / SIZE) * png.width + i * SIZE + (j % SIZE))
        const rgba = color ? parseInt(p.colors[color - 1].slice(1) + 'ff', 16) : 0
        assert.equal(png.data.readUInt32BE(offset), rgba, 'frame ' + i + ', pixel ' + j)
      }
    }
  })
}
