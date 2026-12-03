// Genera los iconos PNG de la app sin dependencias: dibujo por campos de distancia + codificador PNG propio.
import { writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';

const OUT = fileURLToPath(new URL('../icons/', import.meta.url));

const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const TOP = hex('#3a2a85');
const BOTTOM = hex('#14122b');
const YELLOW = hex('#ffcf3f');
const DARK = hex('#14122b');
const TEAL = hex('#4be3c1');
const PINK = hex('#ff5c7a');

const sdRoundRect = (x, y, cx, cy, hw, hh, r) => {
  const qx = Math.abs(x - cx) - (hw - r);
  const qy = Math.abs(y - cy) - (hh - r);
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
};
const sdCircle = (x, y, cx, cy, r) => Math.hypot(x - cx, y - cy) - r;

/** Shapes in normalized [0,1] coordinates; `scale` shrinks the drawing toward the centre. */
function shapes(scale) {
  const s = (v) => 0.5 + (v - 0.5) * scale;
  const k = scale;
  return [
    { color: YELLOW, d: (x, y) => sdRoundRect(x, y, s(0.5), s(0.53), 0.36 * k, 0.2 * k, 0.17 * k) },
    { color: DARK, d: (x, y) => sdRoundRect(x, y, s(0.33), s(0.53), 0.09 * k, 0.03 * k, 0.012 * k) },
    { color: DARK, d: (x, y) => sdRoundRect(x, y, s(0.33), s(0.53), 0.03 * k, 0.09 * k, 0.012 * k) },
    { color: TEAL, d: (x, y) => sdCircle(x, y, s(0.64), s(0.5), 0.045 * k) },
    { color: PINK, d: (x, y) => sdCircle(x, y, s(0.73), s(0.58), 0.045 * k) },
  ];
}

function render(size, scale) {
  const px = Buffer.alloc(size * size * 4);
  const layers = shapes(scale);
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const x = (i + 0.5) / size, y = (j + 0.5) / size;
      let c = TOP.map((t, n) => t + (BOTTOM[n] - t) * y);
      for (const L of layers) {
        const a = Math.min(1, Math.max(0, 0.5 - L.d(x, y) * size));
        if (a > 0) c = c.map((v, n) => v + (L.color[n] - v) * a);
      }
      const o = (j * size + i) * 4;
      px[o] = Math.round(c[0]);
      px[o + 1] = Math.round(c[1]);
      px[o + 2] = Math.round(c[2]);
      px[o + 3] = 255;
    }
  }
  return px;
}

const CRC = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = CRC[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(size, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bits
  ihdr[9] = 6; // RGBA
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

mkdirSync(OUT, { recursive: true });
const jobs = [
  ['icon-192.png', 192, 1],
  ['icon-512.png', 512, 1],
  ['icon-maskable-512.png', 512, 0.78], // dentro de la zona segura (80 %)
  ['apple-touch-icon.png', 180, 0.9],
];
for (const [name, size, scale] of jobs) {
  writeFileSync(OUT + name, png(size, render(size, scale)));
  console.log('icons/' + name);
}
