import { deflateSync } from 'node:zlib'

function crc32(buf: Buffer): number {
  let c: number
  let crc = 0xffffffff
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    crc = (crc >>> 8) ^ c
  }
  return (crc ^ 0xffffffff) >>> 0
}

function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(td))
  return Buffer.concat([len, td, crc])
}

/** Minimal RGBA PNG encoder. pixel(x,y) returns [r,g,b,a]. */
export function makePng(size: number, pixel: (x: number, y: number) => [number, number, number, number]): Buffer {
  const raw = Buffer.alloc((size * 4 + 1) * size)
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0
    for (let x = 0; x < size; x++) {
      const [r, g, b, a] = pixel(x, y)
      const o = y * (size * 4 + 1) + 1 + x * 4
      raw[o] = r
      raw[o + 1] = g
      raw[o + 2] = b
      raw[o + 3] = a
    }
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8
  ihdr[9] = 6
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0))
  ])
}

export function redDot(size = 16): Buffer {
  const c = (size - 1) / 2
  return makePng(size, (x, y) => {
    const d = Math.hypot(x - c, y - c)
    return d <= size / 2 - 1 ? [229, 57, 53, 255] : [0, 0, 0, 0]
  })
}

/** App icon: rounded dark tile with a waveform. */
export function appIcon(size = 256): Buffer {
  const bars = [0.25, 0.5, 0.8, 0.55, 0.95, 0.6, 0.35]
  return makePng(size, (x, y) => {
    const u = x / size
    const v = y / size
    const r = 0.2
    const dx = Math.max(Math.abs(u - 0.5) - (0.5 - r), 0)
    const dy = Math.max(Math.abs(v - 0.5) - (0.5 - r), 0)
    if (Math.hypot(dx, dy) > r) return [0, 0, 0, 0]
    const bi = Math.floor(((u - 0.16) / 0.68) * bars.length)
    const inBar = u >= 0.16 && u <= 0.84 && bi >= 0 && bi < bars.length && ((u - 0.16) / 0.68) * bars.length - bi < 0.62
    if (inBar && Math.abs(v - 0.5) < bars[bi] * 0.36) return [94, 234, 212, 255]
    return [17, 24, 39, 255]
  })
}
