import { SIZE, palette } from './art.ts'
import { MAX_FRAMES, type Project } from './project.ts'

export const maxPngBytes = 2 * 1024 * 1024
export class SheetError extends Error {
  key: 'pngSize' | 'pngPixels' | 'pngColors' | 'pngAlpha' | 'pngFormat'
  constructor(key: SheetError['key']) {
    super(key)
    this.key = key
  }
}

function frameCount(width: number, height: number) {
  const count = width / SIZE
  if (height !== SIZE || !Number.isInteger(count) || count < 1 || count > MAX_FRAMES)
    throw new SheetError('pngPixels')
  return count
}

// Check dimensions before asking the browser to allocate a decoded bitmap.
// An APNG may expose only its first frame, so never silently flatten one.
export function inspectPng(raw: ArrayBuffer) {
  if (raw.byteLength > maxPngBytes) throw new SheetError('pngSize')
  const data = new DataView(raw)
  if (
    data.byteLength < 45 ||
    data.getUint32(0) !== 0x89504e47 ||
    data.getUint32(4) !== 0x0d0a1a0a ||
    data.getUint32(8) !== 13 ||
    data.getUint32(12) !== 0x49484452 ||
    ![1, 2, 4, 8].includes(data.getUint8(24))
  )
    throw new SheetError('pngFormat')
  const width = data.getUint32(16)
  const height = data.getUint32(20)
  frameCount(width, height)
  let pixels = false
  for (let offset = 33; offset + 12 <= data.byteLength;) {
    const length = data.getUint32(offset)
    const tag = data.getUint32(offset + 4)
    offset += length + 12
    if (offset > data.byteLength || tag === 0x6163544c) throw new SheetError('pngFormat') // acTL
    if (tag === 0x49444154) pixels = true // IDAT
    if (tag === 0x49454e44 && length === 0 && pixels) return { width, height } // IEND
  }
  throw new SheetError('pngFormat')
}

// Build the full replacement first. Alpha zero always becomes index zero,
// even when the source file stores hidden RGB values in transparent pixels.
export function splitSheet(
  pixels: Pick<ImageData, 'data' | 'width' | 'height'>,
  settings: Pick<Project, 'kind' | 'seed' | 'fps'>,
): Project {
  const { data, width, height } = pixels
  const count = frameCount(width, height)
  if (data.length !== width * height * 4) throw new SheetError('pngFormat')
  const frames = Array.from({ length: count }, () => new Uint8Array(SIZE * SIZE))
  const indices = new Map<number, number>()
  const colors = palette(0)
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4
      if (data[i + 3] === 0) continue
      if (data[i + 3] !== 255) throw new SheetError('pngAlpha')
      const rgb = (data[i] << 16) | (data[i + 1] << 8) | data[i + 2]
      let index = indices.get(rgb)
      if (!index) {
        if (indices.size === colors.length) throw new SheetError('pngColors')
        index = indices.size + 1
        indices.set(rgb, index)
        colors[index - 1] = '#' + rgb.toString(16).padStart(6, '0')
      }
      frames[Math.floor(x / SIZE)][y * SIZE + (x % SIZE)] = index
    }
  }
  const { kind, seed, fps } = settings
  return { source: 'png', kind, seed, fps, colors, frames, current: 0 }
}

export async function openSheet(file: File, current: Project) {
  if (file.size > maxPngBytes) throw new SheetError('pngSize')
  const { width, height } = inspectPng(await file.arrayBuffer())
  const bitmap = await createImageBitmap(file, { colorSpaceConversion: 'none' })
  try {
    if (bitmap.width !== width || bitmap.height !== height) throw new SheetError('pngPixels')
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')!
    ctx.drawImage(bitmap, 0, 0)
    return splitSheet(ctx.getImageData(0, 0, width, height), current)
  } finally {
    bitmap.close()
  }
}
