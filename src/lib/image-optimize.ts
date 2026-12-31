export const MAX_RAW_IMAGE_BYTES = 25 * 1024 * 1024;
export const MAX_UPLOAD_IMAGE_BYTES = 5 * 1024 * 1024;
export const DEFAULT_MAX_DIMENSION = 1600;
export const DEFAULT_WEBP_QUALITY = 0.82;
export const DEFAULT_JPEG_QUALITY = 0.85;

const OPTIMIZABLE_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const OPTIMIZABLE_EXT_RE = /\.(?:jpe?g|png|webp)$/i;

export function shouldOptimizeImage(file: Pick<File, 'type' | 'name'>): boolean {
  const mime = (file.type || '').toLowerCase();
  if (mime === 'image/gif') return false;
  if (mime) return OPTIMIZABLE_TYPES.has(mime);
  return OPTIMIZABLE_EXT_RE.test(file.name || '');
}

export function fitDimensions(
  width: number,
  height: number,
  maxDimension: number = DEFAULT_MAX_DIMENSION,
): { width: number; height: number; resized: boolean } {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return { width: 0, height: 0, resized: false };
  }
  const longest = Math.max(width, height);
  if (longest <= maxDimension || maxDimension <= 0) {
    return { width: Math.round(width), height: Math.round(height), resized: false };
  }
  const scale = maxDimension / longest;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
    resized: true,
  };
}

export function replaceFileExtension(filename: string, ext: string): string {
  const cleanExt = ext.startsWith('.') ? ext : `.${ext}`;
  const trimmed = (filename || 'image').trim() || 'image';
  const dot = trimmed.lastIndexOf('.');
  const base = dot > 0 ? trimmed.slice(0, dot) : trimmed;
  return `${base}${cleanExt}`;
}

function canvasToBlob(canvas: HTMLCanvasElement, mime: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => {
    try {
      canvas.toBlob((blob) => resolve(blob), mime, quality);
    } catch {
      resolve(null);
    }
  });
}

async function decodeImageSource(file: File): Promise<{
  source: CanvasImageSource;
  width: number;
  height: number;
  cleanup: () => void;
}> {
  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(file);
    return {
      source: bitmap,
      width: bitmap.width,
      height: bitmap.height,
      cleanup: () => bitmap.close(),
    };
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Gagal memuat gambar untuk optimasi.'));
      el.src = objectUrl;
    });
    return {
      source: img,
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
      cleanup: () => URL.revokeObjectURL(objectUrl),
    };
  } catch (err) {
    URL.revokeObjectURL(objectUrl);
    throw err;
  }
}

export interface OptimizeImageOptions {
  maxDimension?: number;
  webpQuality?: number;
  jpegQuality?: number;
}

/**
 * Resize (maks 1600px) dan konversi foto ke WebP di sisi browser sebelum diunggah ke /api/upload.
 * Fallback otomatis ke JPEG jika browser tidak mendukung encoding WebP, dan mempertahankan file
 * asli jika bukan gambar yang bisa dioptimasi atau jika hasil konversi tidak lebih hemat.
 */
export async function optimizeImageForUpload(
  file: File,
  options: OptimizeImageOptions = {},
): Promise<File> {
  if (!shouldOptimizeImage(file) || typeof document === 'undefined') {
    return file;
  }

  const maxDimension = options.maxDimension ?? DEFAULT_MAX_DIMENSION;
  const webpQuality = options.webpQuality ?? DEFAULT_WEBP_QUALITY;
  const jpegQuality = options.jpegQuality ?? DEFAULT_JPEG_QUALITY;

  let decoded: Awaited<ReturnType<typeof decodeImageSource>> | null = null;
  try {
    decoded = await decodeImageSource(file);
    const target = fitDimensions(decoded.width, decoded.height, maxDimension);
    if (target.width <= 0 || target.height <= 0) {
      return file;
    }

    const canvas = document.createElement('canvas');
    canvas.width = target.width;
    canvas.height = target.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(decoded.source, 0, 0, target.width, target.height);

    let encoded = await canvasToBlob(canvas, 'image/webp', webpQuality);
    let ext = '.webp';

    // Beberapa browser lama diam-diam mengembalikan PNG saat WebP tidak didukung.
    if (!encoded || encoded.type !== 'image/webp') {
      ctx.save();
      ctx.globalCompositeOperation = 'destination-over';
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, target.width, target.height);
      ctx.restore();
      encoded = await canvasToBlob(canvas, 'image/jpeg', jpegQuality);
      ext = '.jpg';
    }

    if (!encoded || encoded.size === 0) {
      return file;
    }

    // Jika tidak diperkecil dan hasil kompresi ternyata lebih besar, pakai file asli bila masih <= 5MB.
    if (!target.resized && encoded.size >= file.size && file.size <= MAX_UPLOAD_IMAGE_BYTES) {
      return file;
    }

    return new File([encoded], replaceFileExtension(file.name, ext), {
      type: encoded.type,
      lastModified: file.lastModified,
    });
  } catch {
    return file;
  } finally {
    decoded?.cleanup();
  }
}
