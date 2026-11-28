/** Browser-side poster preparation: decode any common image, centre it on a focal point and re-encode it for upload. */

export const posterSourceMaxBytes = 40 * 1024 * 1024;
export const posterMaxEdge = 2400;
export const posterUploadMaxBytes = 5 * 1024 * 1024;
/** The smallest share of each side that a repositioned crop keeps. */
const minCropShare = 0.6;
/** A focal point this close to the middle (share of each side) leaves the image uncropped. */
const centreDeadZone = 0.1;
/** Decoded images are shrunk to this edge so large photos do not hold gigabytes of pixels. */
export const posterDecodeMaxEdge = 4000;
/** The longest edge of the image shown in the positioning stage. */
export const posterStageMaxEdge = 1200;

export type PosterFailure = 'notImage' | 'sourceTooLarge' | 'unreadable' | 'processFailed';

export class PosterError extends Error {
  constructor(readonly reason: PosterFailure) {
    super(reason);
  }
}

export type Focal = { x: number; y: number };
export const centeredFocal: Focal = { x: 0.5, y: 0.5 };

export type DecodedPoster = {
  width: number;
  height: number;
  source: CanvasImageSource;
  close: () => void;
};

const imageExtension = /\.(jpe?g|png|webp|gif|bmp|avif|heic|heif|tiff?)$/i;

export function looksLikeImage(file: File) {
  return file.type.startsWith('image/') || (!file.type && imageExtension.test(file.name));
}

/** The first problem with a chosen file that can be reported before decoding it. */
export function posterFileProblem(file: File): PosterFailure | null {
  if (!looksLikeImage(file)) return 'notImage';
  if (file.size > posterSourceMaxBytes) return 'sourceTooLarge';
  return null;
}

/** Decodes with the camera's orientation applied and at no more than `maxEdge` pixels on the long side. */
export async function decodePoster(
  file: File,
  maxEdge = posterDecodeMaxEdge,
): Promise<DecodedPoster> {
  try {
    if (typeof createImageBitmap === 'function') {
      let bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
      const longest = Math.max(bitmap.width, bitmap.height);
      if (longest > maxEdge) {
        const scale = maxEdge / longest;
        const full = bitmap;
        try {
          bitmap = await createImageBitmap(full, {
            resizeWidth: Math.max(1, Math.round(full.width * scale)),
            resizeHeight: Math.max(1, Math.round(full.height * scale)),
            resizeQuality: 'high',
          });
        } finally {
          full.close();
        }
      }
      const reduced = bitmap;
      return {
        width: reduced.width,
        height: reduced.height,
        source: reduced,
        close: () => reduced.close(),
      };
    }
  } catch {
    // Fall back to an image element, which some browsers decode when the bitmap API refuses the file.
  }
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    if (!image.naturalWidth || !image.naturalHeight) throw new PosterError('unreadable');
    const scale = Math.min(1, maxEdge / Math.max(image.naturalWidth, image.naturalHeight));
    if (scale < 1) {
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height);
      return { width: canvas.width, height: canvas.height, source: canvas, close: () => undefined };
    }
    return {
      width: image.naturalWidth,
      height: image.naturalHeight,
      source: image,
      close: () => undefined,
    };
  } catch {
    throw new PosterError('unreadable');
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** The crop that keeps the focal point as close to the middle as the image allows. */
export function cropAround(width: number, height: number, focal: Focal) {
  const side = (size: number, at: number) => {
    if (Math.abs(at - 0.5) <= centreDeadZone) return [0, size] as const;
    const centre = Math.min(Math.max(at, 0), 1) * size;
    const length = Math.min(
      size,
      Math.max(2 * Math.min(centre, size - centre), size * minCropShare),
    );
    const origin = Math.min(Math.max(centre - length / 2, 0), size - length);
    return [origin, length] as const;
  };
  const [x, w] = side(width, focal.x);
  const [y, h] = side(height, focal.y);
  return { x, y, width: w, height: h };
}

function toBlob(canvas: HTMLCanvasElement, quality: number) {
  return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
}

/** Renders the focused crop as a JPEG no larger than `maxEdge` pixels, shrinking until it fits `maxBytes`. */
export async function renderPoster(
  decoded: DecodedPoster,
  focal: Focal,
  options: { maxEdge?: number; maxBytes?: number } = {},
): Promise<Blob> {
  return renderCrop(decoded, cropAround(decoded.width, decoded.height, focal), options);
}

/** The whole decoded image at a reduced size, for the positioning stage. */
export function stageImage(decoded: DecodedPoster, maxEdge = posterStageMaxEdge): Promise<Blob> {
  return renderCrop(
    decoded,
    { x: 0, y: 0, width: decoded.width, height: decoded.height },
    { maxEdge, maxBytes: Infinity },
  );
}

async function renderCrop(
  decoded: DecodedPoster,
  crop: { x: number; y: number; width: number; height: number },
  { maxEdge = posterMaxEdge, maxBytes = posterUploadMaxBytes } = {},
): Promise<Blob> {
  let scale = Math.min(1, maxEdge / Math.max(crop.width, crop.height));
  for (const quality of [0.9, 0.8, 0.7, 0.6, 0.5]) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(crop.width * scale));
    canvas.height = Math.max(1, Math.round(crop.height * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new PosterError('processFailed');
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(
      decoded.source,
      crop.x,
      crop.y,
      crop.width,
      crop.height,
      0,
      0,
      canvas.width,
      canvas.height,
    );
    const blob = await toBlob(canvas, quality);
    if (!blob) throw new PosterError('processFailed');
    if (blob.size <= maxBytes) return blob;
    scale *= 0.85;
  }
  throw new PosterError('processFailed');
}

export function posterFileName(original: string) {
  const base = original.replace(/\.[^.]*$/, '').replace(/[^\w.-]+/g, '-') || 'poster';
  return base + '.jpg';
}
