const fs = require("fs")
const path = require("path")
const zlib = require("zlib")

function crc32(buf) {
  let c
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    c = n >>> 0
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1)
    }
    table[n] = c >>> 0
  }
  let crc = 0xffffffff
  for (let i = 0; i < buf.length; i++) {
    crc = (table[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8)) >>> 0
  }
  return (crc ^ 0xffffffff) >>> 0
}

function chunk(type, data) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length, 0)
  const typeBuf = Buffer.from(type, "ascii")
  const crcBuf = Buffer.alloc(4)
  const crcData = Buffer.concat([typeBuf, data])
  crcBuf.writeUInt32BE(crc32(crcData), 0)
  return Buffer.concat([len, typeBuf, data, crcBuf])
}

function makePng(width, height, pixelFn) {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8
  ihdr[9] = 2
  ihdr[10] = 0
  ihdr[11] = 0
  ihdr[12] = 0
  const raw = Buffer.alloc(height * (1 + width * 3))
  for (let y = 0; y < height; y++) {
    raw[y * (1 + width * 3)] = 0
    for (let x = 0; x < width; x++) {
      const [r, g, b] = pixelFn(x, y, width, height)
      const off = y * (1 + width * 3) + 1 + x * 3
      raw[off] = r
      raw[off + 1] = g
      raw[off + 2] = b
    }
  }
  const idatData = zlib.deflateSync(raw, { level: 9 })
  return Buffer.concat([
    sig,
    chunk("IHDR", ihdr),
    chunk("IDAT", idatData),
    chunk("IEND", Buffer.alloc(0)),
  ])
}

const THEME_R = 0x1e
const THEME_G = 0x78
const THEME_B = 0x47
const WHITE_R = 0xff
const WHITE_G = 0xff
const WHITE_B = 0xff

function drawLeaf(p, cx, cy, size, angleDeg) {
  const ang = (angleDeg * Math.PI) / 180
  const cos = Math.cos(ang)
  const sin = Math.sin(ang)
  return (x, y) => {
    const dx = x - cx
    const dy = y - cy
    const rx = cos * dx + sin * dy
    const ry = -sin * dx + cos * dy
    const sx = rx / size
    const sy = ry / size
    const leaf = Math.pow(sx, 2) + Math.pow(sy - 0.5, 2) / 1.2 <= 1
    return leaf
  }
}

function makeIcon(size, { maskable = false, cornerRadius = 0 } = {}) {
  const pad = maskable ? Math.round(size * 0.125) : 0
  const contentSize = size - pad * 2
  const cx = size / 2
  const cy = size / 2
  const r = Math.max(2, cornerRadius)

  const leafs = [
    drawLeaf(size, cx - contentSize * 0.18, cy - contentSize * 0.05, contentSize * 0.3, -35),
    drawLeaf(size, cx + contentSize * 0.18, cy - contentSize * 0.05, contentSize * 0.3, 35),
    drawLeaf(size, cx, cy - contentSize * 0.22, contentSize * 0.28, 0),
  ]

  return (x, y) => {
    let inside = true
    if (r > 0) {
      inside = (x >= r && x < size - r) || (y >= r && y < size - r)
      if (!inside) {
        const inCorner =
          (x < r && y < r && Math.hypot(r - x - 0.5, r - y - 0.5) <= r) ||
          (x >= size - r && y < r && Math.hypot(x - (size - r) + 0.5, r - y - 0.5) <= r) ||
          (x < r && y >= size - r && Math.hypot(r - x - 0.5, y - (size - r) + 0.5) <= r) ||
          (x >= size - r && y >= size - r && Math.hypot(x - (size - r) + 0.5, y - (size - r) + 0.5) <= r)
        inside = inCorner
      }
    }
    if (!inside) return [255, 255, 255]

    const inPad = x >= pad && x < size - pad && y >= pad && y < size - pad
    if (maskable && !inPad) return [THEME_R, THEME_G, THEME_B]

    let insideLeaf = false
    for (const hit of leafs) if (hit(x, y)) { insideLeaf = true; break }

    const stemDx = Math.abs(x - cx)
    const stemBottom = cy + contentSize * 0.18
    const stemTop = cy - contentSize * 0.08
    const stemWidth = contentSize * 0.04
    const onStem = stemDx <= stemWidth && y >= stemTop && y <= stemBottom

    if (insideLeaf || onStem) {
      return [WHITE_R, WHITE_G, WHITE_B]
    }
    return [THEME_R, THEME_G, THEME_B]
  }
}

const outDir = path.join(__dirname, "public", "pwa")
if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true })

const sizes = [
  { name: "icon-192.png", size: 192, maskable: false, corner: 28 },
  { name: "icon-512.png", size: 512, maskable: false, corner: 76 },
  { name: "maskable-512.png", size: 512, maskable: true, corner: 96 },
]

for (const spec of sizes) {
  const png = makePng(spec.size, spec.size, makeIcon(spec.size, { maskable: spec.maskable, cornerRadius: spec.corner }))
  const fp = path.join(outDir, spec.name)
  fs.writeFileSync(fp, png)
  console.log(`Wrote ${fp} (${png.length} bytes)`)
}

console.log("Done.")
