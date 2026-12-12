export async function readAndOptimizeImage(
  file: File,
  maxWidth = 1000,
  quality = 0.85
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = () => {
      const dataUrl = reader.result as string;
      if (!dataUrl) {
        reject(new Error('Empty image data'));
        return;
      }

      // Preserve SVG or small PNGs directly
      if (file.type === 'image/svg+xml' || (file.type === 'image/png' && file.size < 250 * 1024)) {
        resolve(dataUrl);
        return;
      }

      const img = new Image();
      img.onerror = () => resolve(dataUrl);
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const targetW = Math.max(1, Math.round(img.width * scale));
        const targetH = Math.max(1, Math.round(img.height * scale));

        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }

        // Fill white background for JPEG if source had transparency unless PNG
        if (file.type !== 'image/png') {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, targetW, targetH);
        }
        ctx.drawImage(img, 0, 0, targetW, targetH);

        const outType = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
        resolve(canvas.toDataURL(outType, quality));
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

export async function optimizeSignatureImage(
  file: File,
  removeWhiteBackground = true
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read signature image'));
    reader.onload = () => {
      const dataUrl = reader.result as string;
      if (!dataUrl) {
        reject(new Error('Empty image data'));
        return;
      }

      const img = new Image();
      img.onerror = () => resolve(dataUrl);
      img.onload = () => {
        const maxWidth = 720;
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const targetW = Math.max(1, Math.round(img.width * scale));
        const targetH = Math.max(1, Math.round(img.height * scale));

        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }

        ctx.drawImage(img, 0, 0, targetW, targetH);

        if (removeWhiteBackground) {
          const imageData = ctx.getImageData(0, 0, targetW, targetH);
          const d = imageData.data;
          for (let i = 0; i < d.length; i += 4) {
            const r = d[i];
            const g = d[i + 1];
            const b = d[i + 2];
            const a = d[i + 3];
            if (a === 0) continue;
            const minChannel = Math.min(r, g, b);
            const luminance = 0.299 * r + 0.587 * g + 0.114 * b;
            // Smoothly fade bright paper background to transparent while preserving crisp ink
            if (luminance > 225 && minChannel > 205) {
              d[i + 3] = 0;
            } else if (luminance > 190 && minChannel > 175) {
              const fade = Math.max(0, Math.min(1, (225 - luminance) / 35));
              d[i + 3] = Math.round(a * fade);
            }
          }
          ctx.putImageData(imageData, 0, 0);
        }

        resolve(canvas.toDataURL('image/png'));
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}
