import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_MAX_DIMENSION,
  fitDimensions,
  optimizeImageForUpload,
  replaceFileExtension,
  shouldOptimizeImage,
} from '../src/lib/image-optimize.js';

describe('image-optimize', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('identifies optimizable image types and skips GIF or non-image files', () => {
    expect(shouldOptimizeImage({ type: 'image/jpeg', name: 'part.jpg' })).toBe(true);
    expect(shouldOptimizeImage({ type: 'image/png', name: 'part.png' })).toBe(true);
    expect(shouldOptimizeImage({ type: 'image/webp', name: 'part.webp' })).toBe(true);
    expect(shouldOptimizeImage({ type: '', name: 'IMG_001.JPG' })).toBe(true);
    expect(shouldOptimizeImage({ type: 'image/gif', name: 'anim.gif' })).toBe(false);
    expect(shouldOptimizeImage({ type: 'application/pdf', name: 'manual.pdf' })).toBe(false);
  });

  it('scales oversized dimensions proportionally without upscaling smaller images', () => {
    expect(fitDimensions(4000, 3000, 1600)).toEqual({ width: 1600, height: 1200, resized: true });
    expect(fitDimensions(2000, 4000, 1600)).toEqual({ width: 800, height: 1600, resized: true });
    expect(fitDimensions(1200, 900, DEFAULT_MAX_DIMENSION)).toEqual({ width: 1200, height: 900, resized: false });
    expect(fitDimensions(0, 100, 1600)).toEqual({ width: 0, height: 0, resized: false });
  });

  it('replaces image extensions safely', () => {
    expect(replaceFileExtension('IMG_2026.JPG', '.webp')).toBe('IMG_2026.webp');
    expect(replaceFileExtension('corolla.ke70.png', 'webp')).toBe('corolla.ke70.webp');
    expect(replaceFileExtension('photo', '.webp')).toBe('photo.webp');
  });

  it('returns the original file untouched when canvas/document is unavailable (non-browser env)', async () => {
    const file = new File([new Uint8Array([0xff, 0xd8, 0xff])], 'sample.jpg', { type: 'image/jpeg' });
    const out = await optimizeImageForUpload(file);
    expect(out).toBe(file);
  });

  it('converts JPEG to smaller WebP with resized canvas dimensions', async () => {
    const close = vi.fn();
    vi.stubGlobal('createImageBitmap', vi.fn(async () => ({ width: 3200, height: 2400, close })));

    const drawImage = vi.fn();
    const fakeCanvas = {
      width: 0,
      height: 0,
      getContext: () => ({ imageSmoothingEnabled: false, imageSmoothingQuality: 'low', drawImage }),
      toBlob: (cb: (b: Blob | null) => void, mime: string) => {
        cb(new Blob([new Uint8Array(120)], { type: mime }));
      },
    };
    vi.stubGlobal('document', { createElement: () => fakeCanvas });

    const raw = new File([new Uint8Array(5000)], 'IMG_001.JPG', { type: 'image/jpeg', lastModified: 12345 });
    const optimized = await optimizeImageForUpload(raw);

    expect(fakeCanvas.width).toBe(1600);
    expect(fakeCanvas.height).toBe(1200);
    expect(drawImage).toHaveBeenCalledOnce();
    expect(close).toHaveBeenCalledOnce();
    expect(optimized.type).toBe('image/webp');
    expect(optimized.name).toBe('IMG_001.webp');
    expect(optimized.size).toBe(120);
  });

  it('falls back to JPEG when browser silently returns PNG instead of WebP', async () => {
    const close = vi.fn();
    vi.stubGlobal('createImageBitmap', vi.fn(async () => ({ width: 1200, height: 800, close })));

    const fillRect = vi.fn();
    const fakeCanvas = {
      width: 0,
      height: 0,
      getContext: () => ({
        imageSmoothingEnabled: false,
        imageSmoothingQuality: 'low',
        drawImage: vi.fn(),
        save: vi.fn(),
        restore: vi.fn(),
        fillRect,
        globalCompositeOperation: 'source-over',
        fillStyle: '',
      }),
      toBlob: (cb: (b: Blob | null) => void, mime: string) => {
        // Simulate older browser returning image/png when asked for image/webp
        const actual = mime === 'image/webp' ? 'image/png' : mime;
        cb(new Blob([new Uint8Array(200)], { type: actual }));
      },
    };
    vi.stubGlobal('document', { createElement: () => fakeCanvas });

    const raw = new File([new Uint8Array(4000)], 'photo.png', { type: 'image/png' });
    const optimized = await optimizeImageForUpload(raw);

    expect(fillRect).toHaveBeenCalledWith(0, 0, 1200, 800);
    expect(optimized.type).toBe('image/jpeg');
    expect(optimized.name).toBe('photo.jpg');
  });

  it('keeps original file when not resized and encoded output is not smaller', async () => {
    vi.stubGlobal('createImageBitmap', vi.fn(async () => ({ width: 800, height: 600, close: vi.fn() })));
    const fakeCanvas = {
      width: 0,
      height: 0,
      getContext: () => ({ imageSmoothingEnabled: false, imageSmoothingQuality: 'low', drawImage: vi.fn() }),
      toBlob: (cb: (b: Blob | null) => void, mime: string) => {
        cb(new Blob([new Uint8Array(5000)], { type: mime }));
      },
    };
    vi.stubGlobal('document', { createElement: () => fakeCanvas });

    const tiny = new File([new Uint8Array(500)], 'small.webp', { type: 'image/webp' });
    const optimized = await optimizeImageForUpload(tiny);
    expect(optimized).toBe(tiny);
  });
});
