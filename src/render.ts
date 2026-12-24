import { SIZE, type Frame } from './art.ts'

export function paint(canvas: HTMLCanvasElement, frames: Frame[], colors: string[], repeat = 1) {
  const width = SIZE * repeat * frames.length
  const height = SIZE * repeat
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width
    canvas.height = height
  }
  const ctx = canvas.getContext('2d')!
  const image = ctx.createImageData(width, height)
  const rgb = [0, ...colors.map((c) => parseInt(c.slice(1), 16))]
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const index = frames[Math.floor(x / SIZE) % frames.length][(y % SIZE) * SIZE + (x % SIZE)]
      if (!index) continue
      const pixel = rgb[index],
        i = 4 * (y * width + x)
      image.data[i] = pixel >> 16
      image.data[i + 1] = (pixel >> 8) & 255
      image.data[i + 2] = pixel & 255
      image.data[i + 3] = 255
    }
  }
  ctx.putImageData(image, 0, 0)
}
export function png(frames: Frame[], colors: string[]): Promise<Blob> {
  const out = document.createElement('canvas')
  paint(out, frames, colors)
  return new Promise((resolve, reject) =>
    out.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('png'))), 'image/png'),
  )
}
export function download(blob: Blob, name: string) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = name
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(link.href), 30000)
}
