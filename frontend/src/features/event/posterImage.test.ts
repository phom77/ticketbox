import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  cropAround,
  decodePoster,
  looksLikeImage,
  posterFileName,
  posterFileProblem,
  posterSourceMaxBytes,
} from './posterImage';

describe('poster image preparation', () => {
  it('accepts any image type, including HEIC without a reported type', () => {
    expect(looksLikeImage(new File(['x'], 'a.jpg', { type: 'image/jpeg' }))).toBe(true);
    expect(looksLikeImage(new File(['x'], 'IMG_1.HEIC', { type: '' }))).toBe(true);
    expect(looksLikeImage(new File(['x'], 'a.pdf', { type: 'application/pdf' }))).toBe(false);
  });

  it('reports a non-image and an oversized source before decoding', () => {
    expect(posterFileProblem(new File(['x'], 'a.txt', { type: 'text/plain' }))).toBe('notImage');
    const big = new File(['x'], 'a.png', { type: 'image/png' });
    Object.defineProperty(big, 'size', { value: posterSourceMaxBytes + 1 });
    expect(posterFileProblem(big)).toBe('sourceTooLarge');
    expect(posterFileProblem(new File(['x'], 'a.png', { type: 'image/png' }))).toBeNull();
  });

  it('keeps the whole image when the focal point is the middle', () => {
    expect(cropAround(1000, 800, { x: 0.5, y: 0.5 })).toEqual({
      x: 0,
      y: 0,
      width: 1000,
      height: 800,
    });
  });

  it('moves the crop toward the focal point but keeps at least 60% of each side', () => {
    const crop = cropAround(1000, 800, { x: 0.1, y: 0.9 });
    expect(crop.width).toBeCloseTo(600);
    expect(crop.height).toBeCloseTo(480);
    expect(crop.x).toBeGreaterThanOrEqual(0);
    expect(crop.x + crop.width).toBeLessThanOrEqual(1000);
    expect(crop.y + crop.height).toBeLessThanOrEqual(800);
    expect(crop.x).toBeLessThan(200);
    expect(crop.y).toBeGreaterThan(300);
  });

  it('does not crop for a focal point within the centre 20%', () => {
    expect(cropAround(1000, 800, { x: 0.55, y: 0.42 })).toEqual({
      x: 0,
      y: 0,
      width: 1000,
      height: 800,
    });
  });

  it('names the prepared file as a jpg', () => {
    expect(posterFileName('My poster (final).PNG')).toBe('My-poster-final-.jpg');
    expect(posterFileName('.png')).toBe('poster.jpg');
  });
});

describe('decodePoster', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('applies the photo orientation and shrinks very large images', async () => {
    const close = vi.fn();
    const small = { width: 4000, height: 3000, close: vi.fn() };
    const huge = { width: 8000, height: 6000, close };
    const create = vi.fn(async (_source: unknown, options?: ImageBitmapOptions) =>
      options?.resizeWidth ? small : huge,
    );
    vi.stubGlobal('createImageBitmap', create);
    const file = new File(['x'], 'rotated.jpg', { type: 'image/jpeg' });
    const decoded = await decodePoster(file);
    expect(create).toHaveBeenNthCalledWith(1, file, { imageOrientation: 'from-image' });
    expect(create).toHaveBeenNthCalledWith(
      2,
      huge,
      expect.objectContaining({ resizeWidth: 4000, resizeHeight: 3000 }),
    );
    expect(close).toHaveBeenCalled();
    expect([decoded.width, decoded.height]).toEqual([4000, 3000]);
  });

  it('keeps an image that is already small', async () => {
    const bitmap = { width: 800, height: 600, close: vi.fn() };
    const create = vi.fn(async () => bitmap);
    vi.stubGlobal('createImageBitmap', create);
    const decoded = await decodePoster(new File(['x'], 'a.jpg', { type: 'image/jpeg' }));
    expect(create).toHaveBeenCalledTimes(1);
    expect(decoded.source).toBe(bitmap);
  });
});
