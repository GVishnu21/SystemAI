import { writeFileSync } from 'node:fs'
import { appIcon } from '../src/main/png.ts'
const png = appIcon(256)
const h = Buffer.alloc(22)
h.writeUInt16LE(1, 2); h.writeUInt16LE(1, 4)
h[6] = 0; h[7] = 0; h.writeUInt16LE(1, 10); h.writeUInt16LE(32, 12)
h.writeUInt32LE(png.length, 14); h.writeUInt32LE(22, 18)
writeFileSync('build/icon.ico', Buffer.concat([h, png]))
writeFileSync('build/icon.png', png)
console.log('icon written', png.length)
