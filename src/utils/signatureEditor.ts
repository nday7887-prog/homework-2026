export const SIG_LOGICAL_WIDTH = 560;
export const SIG_LOGICAL_HEIGHT = 240;
export const SIG_EXPORT_SCALE = 3;
export const SIG_CANVAS_WIDTH = SIG_LOGICAL_WIDTH * SIG_EXPORT_SCALE; // 1680
export const SIG_CANVAS_HEIGHT = SIG_LOGICAL_HEIGHT * SIG_EXPORT_SCALE; // 720

export interface SignatureAdjustments {
  angleDeg: number; // -20 to +20
  quarterTurns: number; // 0, 1, 2, 3
  flipX: boolean;
  scalePct: number; // 50 to 150
  bgClean: number; // 0 to 100
  inkContrast: number; // 0 to 100
  recolorHex: string; // 'original' or '#rrggbb'
}

export const DEFAULT_SIGNATURE_ADJUSTMENTS: SignatureAdjustments = {
  angleDeg: 0,
  quarterTurns: 0,
  flipX: false,
  scalePct: 100,
  bgClean: 0,
  inkContrast: 0,
  recolorHex: 'original',
};

export interface CropRect {
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  w: number; // normalized 0..1
  h: number; // normalized 0..1
}

function hexToRgb(hex: string): [number, number, number] | null {
  const cleaned = hex.replace('#', '').trim();
  if (cleaned.length !== 6) return null;
  const num = parseInt(cleaned, 16);
  if (Number.isNaN(num)) return null;
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

export function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load signature image'));
    img.src = src;
  });
}

export function readFileAsResizedDataUrl(file: File, maxDim = 1400): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = async () => {
      const dataUrl = reader.result as string;
      if (!dataUrl) {
        reject(new Error('Empty image data'));
        return;
      }
      try {
        const img = await loadImageElement(dataUrl);
        const maxSide = Math.max(img.width, img.height);
        const scale = maxSide > maxDim ? maxDim / maxSide : 1;
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/png'));
      } catch {
        resolve(dataUrl);
      }
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Draws any image source centered and fitted cleanly onto a full working canvas (1680x720).
 */
export async function renderImageCenteredToWorkingCanvas(
  src: string,
  paddingRatio = 0.1
): Promise<HTMLCanvasElement> {
  const img = await loadImageElement(src);
  const canvas = document.createElement('canvas');
  canvas.width = SIG_CANVAS_WIDTH;
  canvas.height = SIG_CANVAS_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const availW = SIG_CANVAS_WIDTH * (1 - paddingRatio * 2);
  const availH = SIG_CANVAS_HEIGHT * (1 - paddingRatio * 2);
  const scale = Math.min(availW / Math.max(1, img.width), availH / Math.max(1, img.height));
  const drawW = img.width * scale;
  const drawH = img.height * scale;
  const dx = (SIG_CANVAS_WIDTH - drawW) / 2;
  const dy = (SIG_CANVAS_HEIGHT - drawH) / 2;

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, dx, dy, drawW, drawH);
  return canvas;
}

/**
 * Applies geometric transforms + background cleanup + ink boldness + recolor
 * from `sourceCanvas` onto `targetCanvas`.
 */
export function applyAdjustmentsToCanvas(
  sourceCanvas: HTMLCanvasElement,
  targetCanvas: HTMLCanvasElement,
  adj: SignatureAdjustments
): void {
  if (targetCanvas.width !== SIG_CANVAS_WIDTH || targetCanvas.height !== SIG_CANVAS_HEIGHT) {
    targetCanvas.width = SIG_CANVAS_WIDTH;
    targetCanvas.height = SIG_CANVAS_HEIGHT;
  }
  const ctx = targetCanvas.getContext('2d');
  if (!ctx) return;

  ctx.clearRect(0, 0, SIG_CANVAS_WIDTH, SIG_CANVAS_HEIGHT);

  const totalAngleRad = ((adj.quarterTurns * 90 + adj.angleDeg) * Math.PI) / 180;
  const scale = Math.max(0.4, Math.min(1.8, adj.scalePct / 100));

  ctx.save();
  ctx.translate(SIG_CANVAS_WIDTH / 2, SIG_CANVAS_HEIGHT / 2);
  ctx.rotate(totalAngleRad);
  ctx.scale(adj.flipX ? -scale : scale, scale);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(
    sourceCanvas,
    -sourceCanvas.width / 2,
    -sourceCanvas.height / 2,
    sourceCanvas.width,
    sourceCanvas.height
  );
  ctx.restore();

  const needsPixelPass =
    adj.bgClean > 0 || adj.inkContrast > 0 || adj.recolorHex !== 'original';

  if (!needsPixelPass) return;

  const imgData = ctx.getImageData(0, 0, SIG_CANVAS_WIDTH, SIG_CANVAS_HEIGHT);
  const d = imgData.data;

  // Threshold maps bgClean (0..100) to luminance cutoff (245 down to 135)
  const bgCutoff = 248 - adj.bgClean * 1.1;
  const bgFeather = 28;
  const contrastFactor = 1 + (adj.inkContrast / 100) * 1.9;
  const tintRgb = adj.recolorHex !== 'original' ? hexToRgb(adj.recolorHex) : null;

  for (let i = 0; i < d.length; i += 4) {
    let a = d[i + 3];
    if (a === 0) continue;

    let r = d[i];
    let g = d[i + 1];
    let b = d[i + 2];

    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    const minChannel = Math.min(r, g, b);

    if (adj.bgClean > 0) {
      // Remove light paper background smoothly while keeping ink edges crisp
      const whiteness = lum * 0.7 + minChannel * 0.3;
      if (whiteness >= bgCutoff) {
        d[i + 3] = 0;
        continue;
      } else if (whiteness >= bgCutoff - bgFeather) {
        const fade = (bgCutoff - whiteness) / bgFeather;
        a = Math.round(a * Math.max(0, Math.min(1, fade)));
        if (a <= 2) {
          d[i + 3] = 0;
          continue;
        }
      }
    }

    if (adj.inkContrast > 0) {
      // Darken strokes & boost alpha for faint pen lines
      const boostAlpha = Math.min(255, Math.round(a * (1 + (adj.inkContrast / 100) * 1.15)));
      a = boostAlpha;
      r = Math.max(0, Math.min(255, Math.round(255 - (255 - r) * contrastFactor)));
      g = Math.max(0, Math.min(255, Math.round(255 - (255 - g) * contrastFactor)));
      b = Math.max(0, Math.min(255, Math.round(255 - (255 - b) * contrastFactor)));
    }

    if (tintRgb) {
      // Preserve slight tonal shading from original darkness while shifting to target ink hue
      const darkness = Math.max(0.25, Math.min(1, (255 - lum) / 180));
      const shadeMix = 0.85 + 0.15 * (1 - darkness);
      r = Math.min(255, Math.round(tintRgb[0] * shadeMix));
      g = Math.min(255, Math.round(tintRgb[1] * shadeMix));
      b = Math.min(255, Math.round(tintRgb[2] * shadeMix));
    }

    d[i] = r;
    d[i + 1] = g;
    d[i + 2] = b;
    d[i + 3] = a;
  }

  ctx.putImageData(imgData, 0, 0);
}

/**
 * Finds the tight bounding box of non-transparent pixels on a canvas (in normalized 0..1 coordinates).
 */
export function detectContentBounds(canvas: HTMLCanvasElement, alphaThreshold = 8): CropRect | null {
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const { width, height } = canvas;
  const d = ctx.getImageData(0, 0, width, height).data;

  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (d[(y * width + x) * 4 + 3] > alphaThreshold) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) return null;

  const padX = 20;
  const padY = 20;
  const sx = Math.max(0, minX - padX);
  const sy = Math.max(0, minY - padY);
  const sw = Math.min(width - sx, maxX - minX + 1 + padX * 2);
  const sh = Math.min(height - sy, maxY - minY + 1 + padY * 2);

  return {
    x: sx / width,
    y: sy / height,
    w: Math.max(0.05, sw / width),
    h: Math.max(0.05, sh / height),
  };
}

/**
 * Extracts `cropRect` (normalized 0..1) from `canvas`, centers & fits it back into a fresh working canvas.
 */
export function cropAndReframeCanvas(
  canvas: HTMLCanvasElement,
  cropRect: CropRect,
  paddingRatio = 0.08
): HTMLCanvasElement | null {
  const sx = Math.max(0, Math.round(cropRect.x * canvas.width));
  const sy = Math.max(0, Math.round(cropRect.y * canvas.height));
  const sw = Math.max(4, Math.min(canvas.width - sx, Math.round(cropRect.w * canvas.width)));
  const sh = Math.max(4, Math.min(canvas.height - sy, Math.round(cropRect.h * canvas.height)));

  const out = document.createElement('canvas');
  out.width = SIG_CANVAS_WIDTH;
  out.height = SIG_CANVAS_HEIGHT;
  const outCtx = out.getContext('2d');
  if (!outCtx) return null;

  const availW = SIG_CANVAS_WIDTH * (1 - paddingRatio * 2);
  const availH = SIG_CANVAS_HEIGHT * (1 - paddingRatio * 2);
  const scale = Math.min(availW / sw, availH / sh);
  const dw = sw * scale;
  const dh = sh * scale;
  const dx = (SIG_CANVAS_WIDTH - dw) / 2;
  const dy = (SIG_CANVAS_HEIGHT - dh) / 2;

  outCtx.imageSmoothingEnabled = true;
  outCtx.imageSmoothingQuality = 'high';
  outCtx.drawImage(canvas, sx, sy, sw, sh, dx, dy, dw, dh);
  return out;
}

/**
 * Crops tight around non-transparent ink and exports a crisp transparent PNG data URL.
 */
export function exportTrimmedSignaturePng(canvas: HTMLCanvasElement): string {
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  const { width, height } = canvas;
  const d = ctx.getImageData(0, 0, width, height).data;

  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (d[(y * width + x) * 4 + 3] > 8) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    return '';
  }

  const pad = 16;
  const sx = Math.max(0, minX - pad);
  const sy = Math.max(0, minY - pad);
  const sw = Math.min(width - sx, maxX - minX + 1 + pad * 2);
  const sh = Math.min(height - sy, maxY - minY + 1 + pad * 2);

  // Cap max exported width at 720px so Firestore payload stays compact while staying sharp
  const maxExportW = 720;
  const scale = sw > maxExportW ? maxExportW / sw : 1;
  const outW = Math.max(1, Math.round(sw * scale));
  const outH = Math.max(1, Math.round(sh * scale));

  const outCanvas = document.createElement('canvas');
  outCanvas.width = outW;
  outCanvas.height = outH;
  const outCtx = outCanvas.getContext('2d');
  if (!outCtx) return canvas.toDataURL('image/png');
  outCtx.imageSmoothingEnabled = true;
  outCtx.imageSmoothingQuality = 'high';
  outCtx.drawImage(canvas, sx, sy, sw, sh, 0, 0, outW, outH);
  return outCanvas.toDataURL('image/png');
}

export function hasVisibleInk(canvas: HTMLCanvasElement): boolean {
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;
  const { width, height } = canvas;
  const d = ctx.getImageData(0, 0, width, height).data;
  for (let i = 3; i < d.length; i += 16) {
    if (d[i] > 8) return true;
  }
  return false;
}
