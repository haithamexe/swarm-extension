#!/usr/bin/env node
// Builds the zip you upload to the Chrome Web Store:  node scripts/package.mjs
//
// Only the contents of extension/ go in (manifest.json at the top of the zip,
// forward-slash paths, no dotfiles). No dependencies: a small zip writer lives
// here because some zip tools write backslash paths that the store rejects.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ROOT = path.resolve(import.meta.dirname, '..');
const SRC = path.join(ROOT, 'extension');
const OUT = path.join(ROOT, 'dist');

const manifest = JSON.parse(fs.readFileSync(path.join(SRC, 'manifest.json'), 'utf8'));
const problems = [];
if (manifest.manifest_version !== 3) problems.push('manifest_version must be 3');
if (!manifest.name || manifest.name.length > 75) problems.push('name is missing or longer than 75 characters');
if (!manifest.description || manifest.description.length > 132) problems.push('description is missing or longer than 132 characters');
if (!/^\d+(\.\d+){0,3}$/.test(manifest.version || '')) problems.push('version must look like 1.2.3');
for (const size of ['16', '32', '48', '128']) {
  if (!fs.existsSync(path.join(SRC, manifest.icons?.[size] || '__missing__'))) problems.push(`icon ${size} is missing`);
}
if (!fs.existsSync(path.join(SRC, manifest.background?.service_worker || '__missing__'))) problems.push('background service worker is missing');
if (problems.length) { console.error('Cannot package:\n - ' + problems.join('\n - ')); process.exit(1); }

function list(dir, base = '') {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    if (e.name.startsWith('.')) return [];
    const rel = base ? `${base}/${e.name}` : e.name;
    return e.isDirectory() ? list(path.join(dir, e.name), rel) : [rel];
  }).sort();
}

const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = (buf) => { let c = 0xffffffff; for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };

// Fixed timestamp so the same files always give the same zip.
const DOS_TIME = 0, DOS_DATE = ((2026 - 1980) << 9) | (1 << 5) | 1;
const parts = [], central = [];
let offset = 0;
for (const name of list(SRC)) {
  const data = fs.readFileSync(path.join(SRC, name));
  const deflated = zlib.deflateRawSync(data, { level: 9 });
  const useDeflate = deflated.length < data.length;
  const body = useDeflate ? deflated : data;
  const nameBuf = Buffer.from(name, 'utf8');
  const crc = crc32(data);
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0x0800, 6);
  local.writeUInt16LE(useDeflate ? 8 : 0, 8); local.writeUInt16LE(DOS_TIME, 10); local.writeUInt16LE(DOS_DATE, 12);
  local.writeUInt32LE(crc, 14); local.writeUInt32LE(body.length, 18); local.writeUInt32LE(data.length, 22);
  local.writeUInt16LE(nameBuf.length, 26); local.writeUInt16LE(0, 28);
  parts.push(local, nameBuf, body);
  const cen = Buffer.alloc(46);
  cen.writeUInt32LE(0x02014b50, 0); cen.writeUInt16LE(20, 4); cen.writeUInt16LE(20, 6); cen.writeUInt16LE(0x0800, 8);
  cen.writeUInt16LE(useDeflate ? 8 : 0, 10); cen.writeUInt16LE(DOS_TIME, 12); cen.writeUInt16LE(DOS_DATE, 14);
  cen.writeUInt32LE(crc, 16); cen.writeUInt32LE(body.length, 20); cen.writeUInt32LE(data.length, 24);
  cen.writeUInt16LE(nameBuf.length, 28); cen.writeUInt32LE(offset, 42);
  central.push(cen, nameBuf);
  offset += local.length + nameBuf.length + body.length;
}
const cenBuf = Buffer.concat(central);
const end = Buffer.alloc(22);
end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(central.length / 2, 8); end.writeUInt16LE(central.length / 2, 10);
end.writeUInt32LE(cenBuf.length, 12); end.writeUInt32LE(offset, 16);

fs.mkdirSync(OUT, { recursive: true });
const file = path.join(OUT, `swarm-extension-${manifest.version}.zip`);
fs.writeFileSync(file, Buffer.concat([...parts, cenBuf, end]));
console.log(`${path.relative(ROOT, file)}  (${fs.statSync(file).size} bytes, ${central.length / 2} files)`);
for (const n of list(SRC)) console.log('  ' + n);
