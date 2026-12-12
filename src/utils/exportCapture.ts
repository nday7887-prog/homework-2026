import { toCanvas } from 'html-to-image';
import { jsPDF } from 'jspdf';
import { WorksheetMeta } from '../types/worksheet';

export function buildWorksheetFilename(meta: WorksheetMeta, ext: string): string {
  const rawBase = `${meta.docType || 'worksheet'}_${meta.subject || 'khmer'}`
    .trim()
    .replace(/[\\/:*?"<>|]+/g, '_')
    .replace(/\s+/g, '_');
  const safeBase = rawBase || 'worksheet_khmer';
  return `${safeBase}.${ext}`;
}

async function captureElementCanvas(
  element: HTMLElement,
  pixelRatio: number
): Promise<HTMLCanvasElement> {
  if (document.fonts && document.fonts.ready) {
    await document.fonts.ready;
  }

  const width = element.offsetWidth || 794;
  const height = element.scrollHeight || 1123;

  const baseOptions = {
    width,
    height,
    pixelRatio,
    backgroundColor: '#ffffff',
    cacheBust: false,
    style: {
      transform: 'none',
      margin: '0',
      boxShadow: 'none',
    },
  };

  try {
    return await toCanvas(element, baseOptions);
  } catch {
    return await toCanvas(element, { ...baseOptions, skipFonts: true });
  }
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makePngChunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length, false);
  for (let i = 0; i < 4; i++) {
    out[4 + i] = type.charCodeAt(i);
  }
  out.set(data, 8);
  const crc = crc32(out.subarray(4, 8 + data.length));
  view.setUint32(8 + data.length, crc, false);
  return out;
}

async function zlibDeflate(raw: Uint8Array): Promise<Uint8Array> {
  const cs = new CompressionStream('deflate');
  const writer = cs.writable.getWriter();
  const safeCopy = new Uint8Array(raw.length);
  safeCopy.set(raw);
  void writer.write(safeCopy);
  void writer.close();
  const ab = await new Response(cs.readable).arrayBuffer();
  return new Uint8Array(ab);
}

/**
 * Quantizes an opaque RGBA canvas into a crisp 256-color indexed PNG-8
 * using a 5-bit/channel median-cut palette + native zlib deflate.
 * Produces sharper high-DPI text/math images at ~1/6th the size of 32-bit PNG.
 */
async function encodeCompactPng8(canvas: HTMLCanvasElement): Promise<Blob> {
  if (typeof CompressionStream === 'undefined') {
    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error('PNG_BLOB_FAILED'))),
        'image/png'
      );
    });
  }

  const width = canvas.width;
  const height = canvas.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    throw new Error('CANVAS_CONTEXT_MISSING');
  }

  const imgData = ctx.getImageData(0, 0, width, height);
  const d = imgData.data;
  const totalPixels = width * height;

  // 5-bit per channel histogram (32 * 32 * 32 = 32768 bins)
  const counts = new Uint32Array(32768);
  const sumR = new Float64Array(32768);
  const sumG = new Float64Array(32768);
  const sumB = new Float64Array(32768);
  const pixelBins = new Uint16Array(totalPixels);

  for (let i = 0, p = 0; p < totalPixels; i += 4, p++) {
    let r = d[i];
    let g = d[i + 1];
    let b = d[i + 2];
    if (r >= 250 && g >= 250 && b >= 250) {
      r = 255;
      g = 255;
      b = 255;
    }
    const bin = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
    pixelBins[p] = bin;
    counts[bin]++;
    sumR[bin] += r;
    sumG[bin] += g;
    sumB[bin] += b;
  }

  interface ColorBin {
    bin: number;
    r: number;
    g: number;
    b: number;
    count: number;
  }

  const nonEmpty: ColorBin[] = [];
  for (let bin = 0; bin < 32768; bin++) {
    const c = counts[bin];
    if (c > 0) {
      nonEmpty.push({
        bin,
        r: Math.round(sumR[bin] / c),
        g: Math.round(sumG[bin] / c),
        b: Math.round(sumB[bin] / c),
        count: c,
      });
    }
  }

  interface Box {
    items: ColorBin[];
    minR: number;
    maxR: number;
    minG: number;
    maxG: number;
    minB: number;
    maxB: number;
    totalCount: number;
  }

  const makeBox = (items: ColorBin[]): Box => {
    let minR = 255, maxR = 0, minG = 255, maxG = 0, minB = 255, maxB = 0, totalCount = 0;
    for (const it of items) {
      if (it.r < minR) minR = it.r;
      if (it.r > maxR) maxR = it.r;
      if (it.g < minG) minG = it.g;
      if (it.g > maxG) maxG = it.g;
      if (it.b < minB) minB = it.b;
      if (it.b > maxB) maxB = it.b;
      totalCount += it.count;
    }
    return { items, minR, maxR, minG, maxG, minB, maxB, totalCount };
  };

  let boxes: Box[] = [makeBox(nonEmpty)];
  while (boxes.length < 256) {
    let bestIdx = -1;
    let bestScore = -1;
    for (let i = 0; i < boxes.length; i++) {
      const bx = boxes[i];
      if (bx.items.length <= 1) continue;
      const span = Math.max(bx.maxR - bx.minR, bx.maxG - bx.minG, bx.maxB - bx.minB);
      const score = span * Math.log2(bx.totalCount + 1);
      if (score > bestScore && span > 0) {
        bestScore = score;
        bestIdx = i;
      }
    }
    if (bestIdx === -1) break;

    const target = boxes[bestIdx];
    const rSpan = target.maxR - target.minR;
    const gSpan = target.maxG - target.minG;
    const bSpan = target.maxB - target.minB;

    if (rSpan >= gSpan && rSpan >= bSpan) {
      target.items.sort((a, b) => a.r - b.r);
    } else if (gSpan >= rSpan && gSpan >= bSpan) {
      target.items.sort((a, b) => a.g - b.g);
    } else {
      target.items.sort((a, b) => a.b - b.b);
    }

    const halfCount = target.totalCount / 2;
    let running = 0;
    let splitAt = 1;
    for (let i = 0; i < target.items.length - 1; i++) {
      running += target.items[i].count;
      if (running >= halfCount) {
        splitAt = i + 1;
        break;
      }
    }

    const left = makeBox(target.items.slice(0, splitAt));
    const right = makeBox(target.items.slice(splitAt));
    boxes.splice(bestIdx, 1, left, right);
  }

  const palette = new Uint8Array(boxes.length * 3);
  const binToIndex = new Uint8Array(32768);

  for (let idx = 0; idx < boxes.length; idx++) {
    const bx = boxes[idx];
    let wr = 0, wg = 0, wb = 0, wc = 0;
    for (const it of bx.items) {
      wr += it.r * it.count;
      wg += it.g * it.count;
      wb += it.b * it.count;
      wc += it.count;
      binToIndex[it.bin] = idx;
    }
    palette[idx * 3] = Math.round(wr / wc);
    palette[idx * 3 + 1] = Math.round(wg / wc);
    palette[idx * 3 + 2] = Math.round(wb / wc);
  }

  // Build scanlines with PNG filter byte 0 (None)
  const stride = width + 1;
  const rawScanlines = new Uint8Array(stride * height);
  for (let y = 0; y < height; y++) {
    const rowOut = y * stride;
    const rowIn = y * width;
    rawScanlines[rowOut] = 0;
    for (let x = 0; x < width; x++) {
      rawScanlines[rowOut + 1 + x] = binToIndex[pixelBins[rowIn + x]];
    }
  }

  const ihdr = new Uint8Array(13);
  const ihdrView = new DataView(ihdr.buffer);
  ihdrView.setUint32(0, width, false);
  ihdrView.setUint32(4, height, false);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 3; // indexed-color (PNG-8)
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const compressed = await zlibDeflate(rawScanlines);
  const sig = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const c1 = makePngChunk('IHDR', ihdr);
  const c2 = makePngChunk('PLTE', palette);
  const c3 = makePngChunk('IDAT', compressed);
  const c4 = makePngChunk('IEND', new Uint8Array(0));

  const pngBytes = new Uint8Array(sig.length + c1.length + c2.length + c3.length + c4.length);
  let offset = 0;
  for (const part of [sig, c1, c2, c3, c4]) {
    pngBytes.set(part, offset);
    offset += part.length;
  }
  return new Blob([pngBytes], { type: 'image/png' });
}

export async function downloadWorksheetImage(
  element: HTMLElement,
  meta: WorksheetMeta
): Promise<void> {
  // 2.5x supersampling (~2000px wide) + compact indexed PNG-8 for razor-sharp Khmer text & small file size
  const canvas = await captureElementCanvas(element, 2.5);
  const blob = await encodeCompactPng8(canvas);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = buildWorksheetFilename(meta, 'png');
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function downloadWorksheetPdf(
  element: HTMLElement,
  meta: WorksheetMeta
): Promise<void> {
  // 3x supersampling (~2382px wide, ~288 DPI) + compressed JPEG 0.84 for sharp print text & compact PDF size
  const canvas = await captureElementCanvas(element, 3);
  const imgData = canvas.toDataURL('image/jpeg', 0.84);
  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const elWidth = element.offsetWidth || 794;
  const elHeight = element.scrollHeight || 1123;
  const imgHeightMm = (elHeight * pageWidth) / elWidth;

  let heightLeft = imgHeightMm;
  let position = 0;

  pdf.addImage(imgData, 'JPEG', 0, position, pageWidth, imgHeightMm, undefined, 'FAST');
  heightLeft -= pageHeight;

  while (heightLeft > 2) {
    position -= pageHeight;
    pdf.addPage();
    pdf.addImage(imgData, 'JPEG', 0, position, pageWidth, imgHeightMm, undefined, 'FAST');
    heightLeft -= pageHeight;
  }

  pdf.save(buildWorksheetFilename(meta, 'pdf'));
}
