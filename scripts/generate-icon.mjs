// Génère resources/icon.png (512×512) sans dépendance : losange lumineux sur fond dégradé.
import { deflateSync } from 'node:zlib'
import { writeFileSync, mkdirSync } from 'node:fs'

const S = 512
const px = Buffer.alloc(S * S * 4)
const lerp = (a, b, t) => a + (b - a) * t
for (let y = 0; y < S; y++) {
  for (let x = 0; x < S; x++) {
    const i = (y * S + x) * 4
    // Carré arrondi
    const r = 112, m = 16
    const cx = Math.max(m + r - x, 0, x - (S - m - r)), cy = Math.max(m + r - y, 0, y - (S - m - r))
    const outside = Math.hypot(cx, cy) - r
    const alpha = Math.max(0, Math.min(1, 0.5 - outside))
    const t = (x + y) / (2 * S)
    let R = lerp(124, 56, t), G = lerp(92, 189, t), B = lerp(255, 248, t)
    // Losange central
    const d = Math.abs(x - S / 2) + Math.abs(y - S / 2)
    if (d < 120) { R = 11; G = 13; B = 20 }
    else if (d < 150) { const k = (d - 120) / 30; R = lerp(255, R, k); G = lerp(255, G, k); B = lerp(255, B, k) }
    if (d < 52) { R = lerp(124, 56, t); G = lerp(92, 189, t); B = lerp(255, 248, t) }
    px[i] = R; px[i + 1] = G; px[i + 2] = B; px[i + 3] = Math.round(alpha * 255)
  }
}
const raw = Buffer.alloc(S * (S * 4 + 1))
for (let y = 0; y < S; y++) { raw[y * (S * 4 + 1)] = 0; px.copy(raw, y * (S * 4 + 1) + 1, y * S * 4, (y + 1) * S * 4) }
const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0 })
const crc = (buf) => { let c = 0xffffffff; for (const b of buf) c = crcTable[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0 }
const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]) }
const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(S, 0); ihdr.writeUInt32BE(S, 4); ihdr[8] = 8; ihdr[9] = 6
const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))])
mkdirSync('resources', { recursive: true })
writeFileSync('resources/icon.png', png)
console.log('resources/icon.png', png.length, 'octets')
