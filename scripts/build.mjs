import { cp, mkdir, rm, writeFile } from "node:fs/promises";
import { deflateSync } from "node:zlib";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const source = join(root, "src");
const output = join(root, "dist");

await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });
await cp(source, output, { recursive: true });
await mkdir(join(output, "icons"), { recursive: true });
await mkdir(join(output, "vendor"), { recursive: true });
await cp(
  join(root, "node_modules", "fflate", "esm", "browser.js"),
  join(output, "vendor", "fflate.mjs")
);
await cp(
  join(root, "node_modules", "fflate", "LICENSE"),
  join(output, "vendor", "fflate-LICENSE.txt")
);

await Promise.all([
  createIcon(join(output, "icons", "icon-16.png"), 16),
  createIcon(join(output, "icons", "icon-32.png"), 32),
  createIcon(join(output, "icons", "icon-48.png"), 48),
  createIcon(join(output, "icons", "icon-128.png"), 128)
]);

console.log(`Built Chrome extension: ${output}`);

async function createIcon(path, size) {
  const rows = [];
  const center = (size - 1) / 2;
  const radius = size * 0.43;

  for (let y = 0; y < size; y += 1) {
    const row = Buffer.alloc(1 + size * 4);
    for (let x = 0; x < size; x += 1) {
      const offset = 1 + x * 4;
      const distance = Math.hypot(x - center, y - center);
      const inside = distance <= radius;
      const ring = inside && distance >= radius * 0.72;
      const leftDot = Math.hypot(x - size * 0.36, y - size * 0.45) <= size * 0.075;
      const rightDot = Math.hypot(x - size * 0.64, y - size * 0.45) <= size * 0.075;
      const bridge = y >= size * 0.54 && y <= size * 0.62 && x >= size * 0.34 && x <= size * 0.66;
      let color = [0, 0, 0, 0];
      if (inside) color = [24, 24, 27, 255];
      if (ring || leftDot || rightDot || bridge) color = [255, 255, 255, 255];
      row.set(color, offset);
    }
    rows.push(row);
  }

  const raw = Buffer.concat(rows);
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr.set([8, 6, 0, 0, 0], 8);
  await writeFile(path, Buffer.concat([
    signature,
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", deflateSync(raw)),
    pngChunk("IEND", Buffer.alloc(0))
  ]));
}

function pngChunk(type, data) {
  const typeBuffer = Buffer.from(type);
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuffer, data])) >>> 0);
  return Buffer.concat([length, typeBuffer, data, crc]);
}

function crc32(buffer) {
  let crc = -1;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
    }
  }
  return (crc ^ -1) >>> 0;
}
