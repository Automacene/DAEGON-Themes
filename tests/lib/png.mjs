// A small PNG reader for comparing screenshots (node:zlib only): 8-bit RGB or RGBA, not interlaced, which is what
// Chromium's screenshots are. decode(buffer) -> { width, height, data: RGBA bytes }; compare(a, b) counts the pixels
// that differ by more than a small amount (font smoothing) and gives the box around them.
import { inflateSync } from "node:zlib";

export function decode(buf) {
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error("PN_E1 not a PNG");
  let pos = 8, width = 0, height = 0, depth = 0, color = 0, interlace = 0; const idat = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos), type = buf.toString("ascii", pos + 4, pos + 8), body = buf.subarray(pos + 8, pos + 8 + len);
    if (type === "IHDR") { width = body.readUInt32BE(0); height = body.readUInt32BE(4); depth = body[8]; color = body[9]; interlace = body[12]; }
    else if (type === "IDAT") idat.push(body);
    else if (type === "IEND") break;
    pos += 12 + len;
  }
  if (depth !== 8 || (color !== 2 && color !== 6) || interlace) throw new Error(`PN_E2 unsupported PNG (depth ${depth}, colour type ${color}, interlace ${interlace})`);
  const bpp = color === 6 ? 4 : 3, stride = width * bpp, raw = inflateSync(Buffer.concat(idat));
  const px = Buffer.alloc(stride * height), data = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y++) {
    const f = raw[y * (stride + 1)], src = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)), row = y * stride;
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? px[row + x - bpp] : 0, b = y ? px[row - stride + x] : 0, c = x >= bpp && y ? px[row - stride + x - bpp] : 0;
      const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
      const pred = f === 0 ? 0 : f === 1 ? a : f === 2 ? b : f === 3 ? (a + b) >> 1 : (pa <= pb && pa <= pc ? a : pb <= pc ? b : c);
      px[row + x] = (src[x] + pred) & 255;
    }
  }
  for (let i = 0, j = 0; i < width * height; i++, j += bpp) { data[i * 4] = px[j]; data[i * 4 + 1] = px[j + 1]; data[i * 4 + 2] = px[j + 2]; data[i * 4 + 3] = bpp === 4 ? px[j + 3] : 255; }
  return { width, height, data };
}

export function compare(a, b, tolerance = 24) {
  if (a.width !== b.width || a.height !== b.height) return { sizeDiffers: true, differing: a.width * a.height, box: null };
  let differing = 0, x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1;
  for (let i = 0; i < a.width * a.height; i++) {
    const k = i * 4;
    if (Math.max(Math.abs(a.data[k] - b.data[k]), Math.abs(a.data[k + 1] - b.data[k + 1]), Math.abs(a.data[k + 2] - b.data[k + 2])) > tolerance) {
      differing++; const x = i % a.width, y = (i / a.width) | 0;
      if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y;
    }
  }
  return { sizeDiffers: false, differing, share: differing / (a.width * a.height), box: differing ? { x: x0, y: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 } : null };
}
