// Index 0 is always transparent. All art, including animation, is drawn on the same grid.
export const SIZE = 48
export const KINDS = ['tree', 'chest', 'crystal', 'tile'] as const
export type Kind = (typeof KINDS)[number]
export type Frame = Uint8Array
export const THEMES = ['woodland', 'blossom', 'autumn', 'moonlight'] as const
export const MAX_SEED = 999999
export const DEFAULT_SEED = 4820
export const FRAME_COUNT = 6

// Four six-color ramps for outlines & wood, foliage, embers & gold, and minerals.
const ramps = [
  [
    '17152b 452339 783740 b65b3e e69252 ffce78',
    '103346 115449 14805a 35b65e 83da54 d5f675',
    'af2e44 ef4939 ff8536 ffc441 fff098 fff9e0',
    '392769 603aba 9453f1 c88aff 5cccf5 b1fffe',
  ],
  [
    '201535 4d2244 863b54 bd5862 ee886f ffc18c',
    '471d50 782958 ac3e68 e95c86 ff97ac ffd1bc',
    'bf2e54 ff573f ff9c40 ffce4d fff7a1 fffbf0',
    '2b3670 2356ad 448ff2 82dfff 6df6da d2ffff',
  ],
  [
    '1b1932 3b223e 603046 964345 d97045 ffb95b',
    '60233a 982b36 cc4531 f2782c ffad37 fff076',
    '962445 e53644 fb6562 ffc24a fff490 fffff2',
    '123958 12596c 119686 48e0a5 9cffde e1fffc',
  ],
  [
    '16152c 302247 563458 86517c c57791 ffb488',
    '272252 373476 5e45be 8c6af7 c68dff ffc5fc',
    'ae326a ef4781 ff8177 ffbb54 fff588 fffbec',
    '143d68 1456a5 168ceb 39d4ff 77ffdc deffff',
  ],
]
export function palette(theme: number) {
  return ramps[theme]
    .join(' ')
    .split(' ')
    .map((hex) => '#' + hex)
}

function random(seed: number) {
  let n = seed
  return (max: number) => {
    n = (Math.imul(n, 1664525) + 1013904223) >>> 0
    return Math.floor((n / 4294967296) * max)
  }
}

export function line(x: number, y: number, x2: number, y2: number, put: (x: number, y: number) => void) {
  const steps = Math.max(Math.abs(x2 - x), Math.abs(y2 - y), 1)
  for (let i = 0; i <= steps; i++) {
    put(x + Math.round(((x2 - x) * i) / steps), y + Math.round(((y2 - y) * i) / steps))
  }
}

class Sprite {
  data: Frame = new Uint8Array(SIZE * SIZE)
  put(x: number, y: number, c: number) {
    if (x >= 0 && y >= 0 && x < SIZE && y < SIZE) this.data[y * SIZE + x] = c
  }
  rect(x: number, y: number, w: number, h: number, c: number) {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.put(i, j, c)
  }
  stroke(x: number, y: number, u: number, v: number, c: number) {
    line(x, y, u, v, (i, j) => this.put(i, j, c))
  }
  oval(x: number, y: number, w: number, h: number, c: number) {
    for (let j = -h; j <= h; j++) {
      const dx = Math.round(w * Math.sqrt(1 - (j / (h + 0.3)) ** 2))
      this.rect(x - dx, y + j, 2 * dx + 1, 1, c)
    }
  }
  poly(points: [number, number][], c: number) {
    const rows = new Map<number, number[]>()
    points.forEach(([x, y], i) => {
      const [u, v] = points[(i + 1) % points.length]
      line(x, y, u, v, (a, b) => {
        if (!rows.has(b)) rows.set(b, [])
        rows.get(b)!.push(a)
      })
    })
    for (const [y, xs] of rows)
      this.rect(Math.min(...xs), y, Math.max(...xs) - Math.min(...xs) + 1, 1, c)
  }
  outline() {
    const source = this.data.slice()
    source.forEach((c, i) => {
      if (!c && (source[i - 1] || source[i + 1] || source[i - SIZE] || source[i + SIZE]))
        this.data[i] = 1
    })
  }
  sparkle(x: number, y: number, phase: number, c = 17) {
    const size = [0, 1, 2, 1, 0, -1][phase % FRAME_COUNT]
    if (size < 0) return
    this.rect(x - size, y, 2 * size + 1, 1, c)
    this.rect(x, y - size, 1, 2 * size + 1, c)
    if (size) this.put(x, y, 18)
  }
}

function tree(s: Sprite, seed: number, t: number) {
  const rand = random(seed)
  const drift = [0, 0, 1, 1, 0, -1][t]
  const bend = rand(5) - 2
  // Ground, moss and spreading roots.
  s.oval(24, 41, 15, 2, 2)
  s.oval(23, 40, 14, 2, 8)
  s.oval(25, 40, 12, 1, 10)
  for (let i = 0; i < 27; i++) {
    const x = 10 + rand(28),
      y = 39 + rand(4)
    s.rect(x, y, 1 + rand(3), 1, 8 + rand(4))
  }
  s.poly(
    [
      [18, 18],
      [28, 18],
      [27, 31],
      [29, 37],
      [36, 41],
      [14, 41],
      [20, 36],
      [22, 30],
    ],
    2,
  )
  s.poly(
    [
      [20, 22],
      [26, 26],
      [25, 33],
      [28, 38],
      [32, 41],
      [24, 40],
      [19, 41],
      [22, 35],
      [23, 30],
    ],
    3,
  )
  s.poly(
    [
      [11, 17],
      [15, 17],
      [16, 24],
      [23, 28],
      [23, 32],
      [14, 26],
    ],
    2,
  )
  s.stroke(13, 20, 16, 25, 4)
  s.stroke(16, 25, 22, 29, 4)
  s.poly(
    [
      [25, 28],
      [32 + bend, 24],
      [36, 18],
      [36, 24],
      [33, 27],
      [25, 32],
    ],
    2,
  )
  s.stroke(26, 29, 33, 25, 4)
  s.stroke(33, 25, 35, 21, 3)
  s.stroke(26, 33, 27, 28, 3)
  s.poly(
    [
      [22, 25],
      [24, 28],
      [23, 36],
      [20, 39],
      [15, 41],
      [20, 37],
      [22, 33],
    ],
    4,
  )
  s.stroke(21, 35, 18, 38, 5)
  s.stroke(24, 35, 22, 41, 5)
  s.stroke(25, 37, 27, 40, 4)
  s.stroke(27, 36, 31, 40, 4)
  s.stroke(24, 32, 25, 30, 2)
  s.put(22, 31, 5)
  s.stroke(21, 28, 22, 30, 5)
  s.stroke(21, 41, 19, 42, 3)
  s.stroke(27, 40, 28, 42, 2)

  // Overlapping crowns. Draw the shaded, scalloped edge first and light from top left.
  const detail = random(seed + 42)
  function crown(x: number, y: number, w: number, h: number, light: number) {
    const tufts: [number, number, number][] = []
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6,
        r = 2 + rand(2)
      tufts.push([
        x + Math.round(Math.cos(a) * (w - r + rand(2))),
        y + Math.round(Math.sin(a) * (h - r + rand(2))),
        r,
      ])
    }
    s.oval(x, y, w - 1, h - 1, 7)
    for (const [a, b, r] of tufts) s.oval(a, b, r, r, 7)
    s.oval(x, y - 1, w - 1, h - 2, 8 + light)
    for (const [a, b, r] of tufts) {
      s.oval(a, b - 1, r - 1, r - 1, 8 + light)
      if (b <= y + 1) s.oval(a - 1, b - 1, r - 1, r - 1, 9 + light)
    }
    s.oval(x - 1, y - 2, w - 2, h - 3, 9 + light)
    for (let i = 0; i < 17; i++) {
      const a = x + rand(2 * w - 4) - w + 2,
        b = y + rand(h + 2) - h + 1
      const c = b < y - 2 ? 10 + light : 8 + light + rand(2)
      s.rect(a, b, 2 + rand(2), 1, c)
      s.rect(a + 1, b - 1, 2, 1, c)
      if (b < y - 2 && rand(3) === 0) s.rect(a, b - 1, 2, 1, 11 + light)
    }
    // Small angled leaf pairs break up the contour between light and shadow.
    for (let j = 0; j < 7; j++) {
      const a = x - w + 2 + detail(w * 2 - 4),
        b = y - h + 1 + detail(h - 1)
      const c = (j % 3 === 0 ? 11 : 10) + light
      s.rect(a, b, 2, 1, c)
      s.put(a + 1, b - 1, c)
    }
    for (let j = 0; j < 5; j++) {
      const a = x - w + 2 + detail(w * 2 - 4),
        b = y + detail(h - 1)
      s.put(a, b, 9 + light)
      s.rect(a - 1, b + 1, 2, 1, 8 + light)
    }
  }
  s.oval(24, 16, 14, 8, 7)
  crown(11 + rand(2), 20 + rand(2), 8, 6, 0)
  crown(36, 19 + rand(3), 8, 6, 0)
  crown(23 + bend, 19, 9, 6, 0)
  crown(14 + drift, 14 + rand(2), 8, 6, 1)
  crown(33 + drift, 14 + rand(3), 8, 6, 1)
  crown(24 + bend + drift, 10 + rand(2), 9, 7, 1)
  crown(21 + bend, 18, 7, 5, 1)
  // Leave both side branches visible below the dense center of the canopy.
  s.stroke(15, 25, 21, 30, 2)
  s.stroke(14, 25, 21, 31, 2)
  s.stroke(15, 24, 21, 29, 4)
  s.stroke(16, 24, 19, 27, 5)
  s.stroke(28, 29, 34, 25, 2)
  s.stroke(28, 30, 34, 26, 2)
  s.stroke(28, 28, 34, 24, 4)
  s.rect(19, 31, 2, 1, 9)
  s.rect(17, 32, 2, 1, 11)
  s.rect(28, 35, 2, 1, 9)
  s.stroke(30, 34, 31, 33, 11)
  s.put(24, 33, 2)
  s.rect(25, 32, 1, 3, 2)
  s.put(24, 34, 4)
  s.rect(23, 39, 1, 2, 2)
  s.put(19, 38, 6)
  s.put(21, 35, 6)
  // Fruit, grass and small toadstools.
  for (const [x, y] of [
    [11, 17],
    [16, 12],
    [9, 23],
    [24, 21],
    [31, 16],
    [37, 21],
    [27, 10],
  ]) {
    const a = x + rand(3) - 1 + (y < 18 ? drift : 0),
      b = y + rand(2)
    s.rect(a, b - 1, 1, 2, 7)
    s.rect(a - 1, b, 3, 2, 13)
    s.rect(a - 1, b, 2, 1, 15)
    s.put(a, b, 17)
    s.put(a, b + 1, 14)
  }
  for (const x of [10, 14, 32, 35, 37]) {
    const h = rand(3)
    s.stroke(x, 40, x - 1, 37 - h, 9)
    s.stroke(x, 40, x + 2, 37, 10)
    s.put(x + 2, 37, 12)
  }
  for (const [x, y] of [
    [13, 38],
    [34, 40],
    [38, 39],
  ]) {
    s.rect(x, y, 1, 2, 17)
    s.rect(x - 1, y - 1, 3, 1, 14)
    s.put(x, y - 2, 15)
    s.put(x - 1, y - 1, 18)
  }
  s.outline()
  s.sparkle(5, 32, t)
  s.sparkle(40, 8, t + 3)
  s.sparkle(31, 33, t + 1, 12)
  const leafX = [41, 42, 41, 40, 39, 40][t]
  s.stroke(leafX, 27 + t, leafX + 1, 26 + t, 11)
  s.put(leafX, 28 + t, 9)
}

function chest(s: Sprite, seed: number, t: number) {
  const rand = random(seed)
  const gold = 16,
    shade = 4,
    panel = [13, 20, 3, 9][seed % 4]
  const lift = [0, 1, 3, 4, 3, 1][t]
  const y = 12 - lift
  s.rect(7, 25, 34, 13, 2)
  s.rect(8, 36, 5, 4, 2)
  s.rect(35, 36, 5, 4, 2)
  for (let i = 0; i < 3; i++) {
    s.rect(8, 25 + i * 4, 32, 3, panel)
    s.rect(8, 25 + i * 4, 31, 1, panel + 1)
    for (let j = 0; j < 3; j++) s.rect(10 + rand(24), 26 + i * 4, 2 + rand(3), 1, 3)
  }
  s.rect(7, 22 - lift, 34, 5 + lift, 2)
  for (let x = 9; x < 39; x++) {
    const h = rand(3)
    s.rect(x, 24 - h, 1, h + 2, gold)
    s.put(x, 24 - h, 17)
  }
  s.rect(7, y + 4, 34, 8, 2)
  s.rect(8, y + 2, 32, 7, 3)
  s.rect(10, y, 28, 7, panel)
  for (let j = 0; j < 3; j++) {
    const pad = [3, 1, 1][j]
    s.rect(7 + pad, y + 1 + 3 * j, 34 - 2 * pad, 2, panel + 1)
    s.rect(8 + pad, y + 1 + 3 * j, 30 - 2 * pad, 1, j === 0 ? 15 : panel)
  }
  function band(x: number, b: number, w: number, h: number) {
    s.rect(x, b, w, h, shade)
    s.rect(x, b, w - 1, h - 1, gold)
    s.rect(x, b, w - 1, 1, 17)
    s.rect(x, b, 1, h - 1, 17)
    s.put(x + 1, b, 18)
  }
  for (const x of [7, 35]) {
    band(x, 26, 6, 12)
    band(x, y + 3, 6, 9)
    band(x + 1, y + 1, 6, 4)
    band(x + 2, y, 5, 2)
    for (const j of [y + 6, 30, 35]) s.put(x + 2, j, 3)
  }
  band(7, y + 10, 34, 3)
  band(7, 26, 34, 3)
  band(7, 36, 34, 2)
  // A beveled crest moves with the lid.
  const gem = [21, 14, 10, 23][seed % 4]
  s.poly(
    [
      [20, y + 6],
      [23, y + 3],
      [24, y + 3],
      [27, y + 6],
      [24, y + 9],
      [23, y + 9],
    ],
    3,
  )
  s.poly(
    [
      [20, y + 5],
      [23, y + 2],
      [24, y + 2],
      [27, y + 5],
      [24, y + 8],
      [23, y + 8],
    ],
    16,
  )
  s.rect(22, y + 5, 4, 1, gem)
  s.rect(23, y + 4, 2, 3, gem)
  s.put(23, y + 4, 18)
  s.put(21, y + 4, 17)
  s.rect(27, y + 5, 5, 1, 4)
  s.rect(16, y + 5, 5, 1, 4)
  s.rect(19, y + 9, 10, 10, 2)
  band(20, y + 9, 8, 9)
  s.rect(22, y + 11, 4, 3, 2)
  s.rect(23, y + 14, 2, 2, 2)
  s.outline()
  s.sparkle(39, 8, t)
  s.sparkle(6, 14, t + 2)
  s.sparkle(17, 24, t + 4)
  s.sparkle(30, 22, t + 3)
  if (lift > 1) {
    s.sparkle(13, 21, 2)
    s.sparkle(35, 16, t + 5)
  }
}

function crystal(s: Sprite, seed: number, t: number) {
  const rand = random(seed)
  s.oval(24, 39, 16, 3, 2)
  for (let i = 0; i < 16; i++)
    s.oval(11 + rand(26), 37 + rand(4), 1 + rand(3), 1 + rand(2), 19 + rand(2))
  function shard(x: number, y: number, tip: number, h: number, w: number) {
    const a = y - h,
      b = a + Math.round(h * 0.27),
      l = tip - w,
      r = tip + w,
      k = Math.round((tip + x) / 2)
    s.poly(
      [
        [tip, a],
        [r, b],
        [x + 3, y],
        [x - 3, y],
        [l, b],
      ],
      19,
    )
    s.poly(
      [
        [tip, a],
        [l, b],
        [k - 1, b + 2],
      ],
      22,
    )
    s.poly(
      [
        [tip, a],
        [k - 1, b + 2],
        [r, b],
      ],
      21,
    )
    s.poly(
      [
        [l, b],
        [k - 1, b + 2],
        [x, y - 1],
        [x - 3, y - 1],
      ],
      21,
    )
    s.poly(
      [
        [k, b + 2],
        [r - 1, b + 1],
        [x + 2, y - 2],
        [x, y - 1],
      ],
      20,
    )
    s.poly(
      [
        [k - 1, b + 3],
        [x, y - 5],
        [x - 2, y - 10],
      ],
      22,
    )
    s.stroke(l, b, tip, a, 24)
    s.stroke(l, b, k - 1, b + 2, 24)
    s.stroke(l, b + 1, x - 3, y - 4, 22)
    s.stroke(k - 1, b + 2, x, y - 8, 23)
    s.stroke(tip, a + 1, k - 2, b, 18)
    s.put(tip, a, 18)
  }
  shard(29, 37, 38, 20 + rand(5), 5)
  shard(16, 37, 9, 19 + rand(4), 5)
  shard(24, 38, 22 + rand(6), 31 + rand(3), 7)
  shard(18, 39, 13 + rand(4), 14 + rand(6), 5)
  shard(28, 40, 32 + rand(2), 15 + rand(3), 5)
  s.outline()
  for (const [i, x] of [6, 15, 30, 39, 23].entries()) s.sparkle(x, [12, 23, 5, 29, 34][i], i + t, 24)
}

// Draw across opposite edges so the ground repeats without borders or gutters.
function tile(s: Sprite, seed: number, t: number) {
  const rand = random(seed)
  const wrap = (x: number, y: number, c: number) => s.put((x + SIZE) % SIZE, (y + SIZE) % SIZE, c)
  s.data.fill(9)
  for (let i = 0; i < 95; i++) {
    const x = rand(SIZE),
      y = rand(SIZE),
      r = rand(5) + 2,
      c = rand(3) ? 10 : 8
    for (let j = -r; j <= r; j++)
      for (let k = -r; k <= r; k++) {
        if (k * k + 2 * j * j <= r * r) wrap(x + k, y + j, c)
      }
  }
  for (let i = 0; i < 85; i++) {
    const x = rand(SIZE),
      y = rand(SIZE),
      c = rand(2) ? 11 : 8
    wrap(x, y, c)
    wrap(x + 1, y - 1, c)
    if (rand(2)) wrap(x - 1, y - 1, c)
  }
  for (let i = 0; i < 9; i++) {
    const x = rand(SIZE),
      y = rand(SIZE)
    wrap(x, y + 1, 8)
    wrap(x + 1, y + 1, 7)
    const c = rand(2) ? 18 : 16
    wrap(x - 1, y, c)
    wrap(x + 1, y, c)
    wrap(x + ((t + i) % 6 === 2 ? 1 : 0), y - 1, c)
    wrap(x, y, 15)
  }
}

export function generate(kind: Kind, seed: number): Frame[] {
  return Array.from({ length: FRAME_COUNT }, (_, t) => {
    const sprite = new Sprite()
    const draw = { tree, chest, crystal, tile }[kind]
    draw(sprite, seed, t)
    return sprite.data
  })
}
