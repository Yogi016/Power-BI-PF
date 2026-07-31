/**
 * Renderer-agnostic evidence preview loader.
 *
 * Turns an evidence URL into a JPEG data URL plus intrinsic pixel dimensions:
 * images are downscaled through a canvas, PDFs get their first page rendered by
 * pdfjs, anything else returns no preview and the caller draws a placeholder.
 *
 * Extracted from the two near-identical copies that used to live in
 * lib/weeklyReportUtils.ts and utils/generateProjectPDF.ts so the jsPDF and
 * pptxgenjs report paths share one implementation.
 */

export type EvidenceKind = 'image' | 'pdf' | 'file';

export interface EvidencePreview {
  url: string;
  /** Filename decoded from the URL, for captions. */
  label: string;
  kind: EvidenceKind;
  /** JPEG data URL, absent when the file could not be previewed. */
  dataUrl?: string;
  width?: number;
  height?: number;
}

/** Longest side of a generated preview, in pixels. Keeps deck size sane. */
const MAX_SIDE = 620;
const JPEG_QUALITY = 0.86;
const IMAGE_TIMEOUT_MS = 10_000;
const PDF_TIMEOUT_MS = 12_000;

const IMAGE_EXTS = ['.jpg', '.jpeg', '.png', '.webp', '.gif', '.bmp'];

const pathOf = (url: string): string => url.toLowerCase().split(/[?#]/)[0];

export const isImageUrl = (url: string): boolean => IMAGE_EXTS.some((ext) => pathOf(url).endsWith(ext));

export const isPdfUrl = (url: string): boolean => pathOf(url).endsWith('.pdf');

export const evidenceKind = (url: string): EvidenceKind =>
  isImageUrl(url) ? 'image' : isPdfUrl(url) ? 'pdf' : 'file';

/** Best-effort human label: the decoded final path segment. */
export function evidenceLabel(url: string): string {
  try {
    const path = new URL(url, window.location.origin).pathname;
    return decodeURIComponent(path.split('/').filter(Boolean).pop() || url);
  } catch {
    return url.split('/').filter(Boolean).pop() || url;
  }
}

type Rendered = Pick<EvidencePreview, 'dataUrl' | 'width' | 'height'>;

function canvasToRendered(canvas: HTMLCanvasElement): Rendered {
  return { dataUrl: canvas.toDataURL('image/jpeg', JPEG_QUALITY), width: canvas.width, height: canvas.height };
}

async function renderImage(url: string): Promise<Rendered | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timeout = window.setTimeout(() => resolve(null), IMAGE_TIMEOUT_MS);

    img.onload = () => {
      window.clearTimeout(timeout);
      try {
        const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(null);
        // Flatten onto white: transparent PNGs otherwise turn black as JPEG.
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvasToRendered(canvas));
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => {
      window.clearTimeout(timeout);
      resolve(null);
    };
    img.src = url;
  });
}

async function renderPdfCover(url: string): Promise<Rendered | null> {
  let pdf: any = null;
  try {
    const pdfjsLib = await import('pdfjs-dist');
    pdfjsLib.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString();

    const loadingTask = pdfjsLib.getDocument({ url });
    pdf = await new Promise<any>((resolve, reject) => {
      const timeout = window.setTimeout(() => {
        void loadingTask.destroy();
        reject(new Error('PDF evidence preview timed out'));
      }, PDF_TIMEOUT_MS);
      loadingTask.promise
        .then((value) => { window.clearTimeout(timeout); resolve(value); })
        .catch((error) => { window.clearTimeout(timeout); reject(error); });
    });

    const page = await pdf.getPage(1);
    const base = page.getViewport({ scale: 1 });
    const scale = Math.min(1, MAX_SIDE / Math.max(base.width, base.height));
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(viewport.width));
    canvas.height = Math.max(1, Math.round(viewport.height));
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    await (page as any).render({ canvasContext: ctx, viewport }).promise;
    return canvasToRendered(canvas);
  } catch (error) {
    console.warn('Failed to render PDF evidence cover:', url, error);
    return null;
  } finally {
    if (pdf) void pdf.destroy();
  }
}

/** Loads one evidence preview. Never throws — an unpreviewable file just has no `dataUrl`. */
export async function loadEvidencePreview(url: string): Promise<EvidencePreview> {
  const kind = evidenceKind(url);
  const rendered =
    kind === 'image' ? await renderImage(url) : kind === 'pdf' ? await renderPdfCover(url) : null;
  return { url, label: evidenceLabel(url), kind, ...(rendered || {}) };
}

/**
 * Loads many previews with bounded concurrency. Evidence lives in R2 behind a
 * worker; firing forty parallel requests gets them throttled, and a report that
 * silently drops half its appendix is worse than one that takes a few seconds.
 */
export async function loadEvidencePreviews(
  urls: string[],
  opts: { concurrency?: number; onProgress?: (done: number, total: number) => void } = {},
): Promise<EvidencePreview[]> {
  const { concurrency = 4, onProgress } = opts;
  const out: EvidencePreview[] = new Array(urls.length);
  let cursor = 0;
  let done = 0;

  const worker = async () => {
    while (cursor < urls.length) {
      const i = cursor++;
      out[i] = await loadEvidencePreview(urls[i]);
      onProgress?.(++done, urls.length);
    }
  };

  await Promise.all(Array.from({ length: Math.min(concurrency, urls.length) }, worker));
  return out;
}

/** Fetches any URL as a data URL. Used for the report logo. */
export async function fetchAsDataUrl(url: string): Promise<string | null> {
  try {
    const response = await fetch(url);
    if (!response.ok) return null;
    const blob = await response.blob();
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}
