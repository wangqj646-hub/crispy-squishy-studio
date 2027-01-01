/**
 * Lightweight browser-safe image & silhouette cache for photorealistic macro squishy studio sprites.
 * Builds cached pixel-exact `waxBevel` (pale fractured cross-section) and `shadow` silhouettes
 * once per loaded sprite using pure Canvas 2D compositing — zero Safari filter issues, zero per-frame allocs.
 */

export interface SpriteBundle {
  image: HTMLImageElement;
  /** Pixel-exact solid creamy-ivory silhouette for 3D fractured wax cross-sections & undersides */
  waxBevel: HTMLCanvasElement | null;
  /** Pixel-exact solid soft charcoal silhouette for grounded overhang & shard shadows */
  shadow: HTMLCanvasElement | null;
}

const bundleMap = new Map<string, SpriteBundle>();
const failedUrls = new Set<string>();
const pendingCallbacks = new Map<string, Set<() => void>>();

export function isSpriteReady(img: HTMLImageElement | null | undefined): img is HTMLImageElement {
  return Boolean(img && img.complete && img.naturalWidth > 0 && img.naturalHeight > 0);
}

function buildSilhouetteCanvas(
  img: HTMLImageElement,
  fillStyle: string
): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  if (w <= 0 || h <= 0) return null;

  const off = document.createElement('canvas');
  off.width = w;
  off.height = h;
  const ctx = off.getContext('2d');
  if (!ctx) return null;

  ctx.drawImage(img, 0, 0, w, h);
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = fillStyle;
  ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = 'source-over';
  return off;
}

function populateSilhouettes(bundle: SpriteBundle): void {
  if (!isSpriteReady(bundle.image)) return;
  if (!bundle.waxBevel) {
    bundle.waxBevel = buildSilhouetteCanvas(bundle.image, '#F6F2E8');
  }
  if (!bundle.shadow) {
    bundle.shadow = buildSilhouetteCanvas(bundle.image, '#0B0B0F');
  }
}

/**
 * Returns the cached SpriteBundle (photorealistic image + pixel-exact waxBevel & shadow masks)
 * once decoded, or starts async loading and returns null while decoding.
 */
export function getSquishySpriteBundle(
  url: string | undefined,
  onReady?: () => void
): SpriteBundle | null {
  if (!url || failedUrls.has(url)) return null;
  if (typeof Image === 'undefined') return null;

  const cached = bundleMap.get(url);
  if (cached) {
    if (isSpriteReady(cached.image)) {
      populateSilhouettes(cached);
      return cached;
    }
    if (onReady) {
      let cbs = pendingCallbacks.get(url);
      if (!cbs) {
        cbs = new Set();
        pendingCallbacks.set(url, cbs);
      }
      cbs.add(onReady);
    }
    return null;
  }

  const img = new Image();
  img.decoding = 'async';
  const bundle: SpriteBundle = {
    image: img,
    waxBevel: null,
    shadow: null,
  };

  if (onReady) {
    pendingCallbacks.set(url, new Set([onReady]));
  }

  img.onload = () => {
    populateSilhouettes(bundle);
    const cbs = pendingCallbacks.get(url);
    pendingCallbacks.delete(url);
    if (cbs) {
      for (const cb of cbs) {
        try {
          cb();
        } catch {
          // Ignore callback errors from detached canvases.
        }
      }
    }
  };

  img.onerror = () => {
    failedUrls.add(url);
    bundleMap.delete(url);
    pendingCallbacks.delete(url);
  };

  bundleMap.set(url, bundle);
  img.src = url;
  if (isSpriteReady(img)) {
    populateSilhouettes(bundle);
    return bundle;
  }
  return null;
}

/**
 * Convenience accessor returning just the decoded HTMLImageElement (used by mini thumbnails).
 */
export function getSquishySprite(
  url: string | undefined,
  onReady?: () => void
): HTMLImageElement | null {
  const bundle = getSquishySpriteBundle(url, onReady);
  return bundle ? bundle.image : null;
}

/**
 * Warms the browser image cache for a batch of sprite URLs.
 */
export function preloadSquishySprites(urls: readonly (string | undefined)[]): void {
  if (typeof Image === 'undefined') return;
  for (let i = 0; i < urls.length; i++) {
    const u = urls[i];
    if (u) {
      getSquishySpriteBundle(u);
    }
  }
}
