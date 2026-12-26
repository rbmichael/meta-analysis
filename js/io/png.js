// =============================================================================
// png.js — the resolution of a PNG file
// =============================================================================
// Exports one public function:
//
//   pngWithDpi(bytes, dpi) → Uint8Array
//     canvas.toBlob() writes no resolution. This adds it as a pHYs chunk (pixels
//     per metre), directly after the header, where it must be: before the pixels.
//     A pHYs chunk that is there already is replaced.
//
// No dependencies.
// =============================================================================

const HEADER_END = 33;                     // signature (8) + IHDR chunk (4 length + 4 name + 13 + 4 CRC)

function crc32(bytes) {
  let c = 0xffffffff;
  for (const b of bytes) {
    c ^= b;
    for (let i = 0; i < 8; i++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1;
  }
  return (c ^ 0xffffffff) >>> 0;
}

export function pngWithDpi(bytes, dpi) {
  const chunk = new Uint8Array(21), view = new DataView(chunk.buffer), perMetre = Math.round(dpi / 0.0254);
  view.setUint32(0, 9);                    // length of the data
  chunk.set([0x70, 0x48, 0x59, 0x73], 4);  // "pHYs"
  view.setUint32(8, perMetre);
  view.setUint32(12, perMetre);
  chunk[16] = 1;                           // the unit is the metre
  view.setUint32(17, crc32(chunk.subarray(4, 17)));

  const parts = [bytes.subarray(0, HEADER_END), chunk], old = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  for (let at = HEADER_END; at + 12 <= bytes.length;) {
    const end = at + 12 + old.getUint32(at);
    if (String.fromCharCode(...bytes.subarray(at + 4, at + 8)) !== "pHYs") parts.push(bytes.subarray(at, end));
    at = end;
  }
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}
