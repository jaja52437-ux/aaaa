/**
 * Resizes uploaded images client-side so they render sharply while fitting cleanly
 * inside localStorage. Preserves alpha transparency for PNG/WebP bookmarks.
 */
export async function processUploadedImage(
  file: File,
  options: { maxDim?: number; preserveAlpha?: boolean } = {}
): Promise<string> {
  const { maxDim = 960, preserveAlpha = true } = options;

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to read image'));
      }
    };
    reader.onerror = () => reject(reader.error ?? new Error('Read error'));
    reader.readAsDataURL(file);
  });

  // Load into an Image element to measure & downscale safely
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Invalid image file'));
    el.src = dataUrl;
  });

  const { naturalWidth: w, naturalHeight: h } = img;
  const largest = Math.max(w, h);
  const scale = largest > maxDim ? maxDim / largest : 1;
  const targetW = Math.max(1, Math.round(w * scale));
  const targetH = Math.max(1, Math.round(h * scale));

  // If already small enough and PNG/WebP/JPEG, keep original bytes when possible
  if (scale === 1 && dataUrl.length < 350_000) {
    return dataUrl;
  }

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return dataUrl;

  ctx.clearRect(0, 0, targetW, targetH);
  ctx.drawImage(img, 0, 0, targetW, targetH);

  const isTransparentCandidate =
    preserveAlpha && (file.type === 'image/png' || file.type === 'image/webp' || file.type === 'image/gif');

  if (isTransparentCandidate) {
    return canvas.toDataURL('image/png');
  }

  return canvas.toDataURL('image/jpeg', 0.84);
}
