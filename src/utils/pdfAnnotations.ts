import { LineCapStyle, PDFDocument, rgb, StandardFonts } from 'pdf-lib';

export type PdfTool = 'pan' | 'pen' | 'highlighter' | 'line' | 'text' | 'eraser';

export interface NormalizedPoint {
  x: number; // 0..1 from left
  y: number; // 0..1 from top
}

export interface PdfStrokeAnnotation {
  id: string;
  type: 'pen' | 'highlighter';
  pageIndex: number;
  color: string;
  /** Width in PDF points (approx CSS px at 100%) */
  width: number;
  opacity: number;
  points: NormalizedPoint[];
}

export interface PdfLineAnnotation {
  id: string;
  type: 'line';
  pageIndex: number;
  color: string;
  width: number;
  opacity: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface PdfTextAnnotation {
  id: string;
  type: 'text';
  pageIndex: number;
  color: string;
  fontSize: number;
  x: number;
  y: number;
  text: string;
}

export type PdfAnnotation = PdfStrokeAnnotation | PdfLineAnnotation | PdfTextAnnotation;

export function hexToRgbNormalized(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = Number.parseInt(full, 16);
  if (Number.isNaN(num)) return { r: 0.1, g: 0.1, b: 0.1 };
  return {
    r: ((num >> 16) & 255) / 255,
    g: ((num >> 8) & 255) / 255,
    b: (num & 255) / 255,
  };
}

/**
 * Renders a Unicode/Turkish text annotation onto an offscreen HiDPI canvas and returns PNG bytes
 * + logical PDF point dimensions so Turkish characters (ç, ğ, ı, İ, ö, ş, ü) embed cleanly.
 */
function renderTextToPngBytes(
  text: string,
  color: string,
  fontSizePt: number,
): { pngBytes: Uint8Array; widthPt: number; heightPt: number } | null {
  if (typeof document === 'undefined') return null;
  const lines = text.split(/\r?\n/);
  const scale = 3;
  const fontFamily = "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
  const lineHeightPt = fontSizePt * 1.3;
  const padPt = 4;

  const measureCanvas = document.createElement('canvas');
  const mctx = measureCanvas.getContext('2d');
  if (!mctx) return null;
  mctx.font = `600 ${fontSizePt * scale}px ${fontFamily}`;

  let maxWidthPx = 0;
  for (const line of lines) {
    const w = mctx.measureText(line || ' ').width;
    if (w > maxWidthPx) maxWidthPx = w;
  }

  const widthPt = Math.max(12, maxWidthPx / scale + padPt * 2);
  const heightPt = Math.max(lineHeightPt, lines.length * lineHeightPt + padPt * 2);

  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(widthPt * scale);
  canvas.height = Math.ceil(heightPt * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.scale(scale, scale);
  ctx.font = `600 ${fontSizePt}px ${fontFamily}`;
  ctx.fillStyle = color;
  ctx.textBaseline = 'top';

  lines.forEach((line, idx) => {
    ctx.fillText(line, padPt, padPt + idx * lineHeightPt);
  });

  const dataUrl = canvas.toDataURL('image/png');
  const base64 = dataUrl.split(',')[1];
  if (!base64) return null;
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return { pngBytes: bytes, widthPt, heightPt };
}

/**
 * Maps visual normalized (x, y) coordinates (top-left origin, 0..1) into PDF page coordinates
 * (bottom-left origin, taking page rotation into account).
 */
export function normalizedToPdfCoords(
  nx: number,
  ny: number,
  pageWidth: number,
  pageHeight: number,
  rotationDeg: number,
): { x: number; y: number } {
  const rot = ((rotationDeg % 360) + 360) % 360;
  switch (rot) {
    case 90:
      return {
        x: ny * pageWidth,
        y: nx * pageHeight,
      };
    case 180:
      return {
        x: (1 - nx) * pageWidth,
        y: ny * pageHeight,
      };
    case 270:
      return {
        x: (1 - ny) * pageWidth,
        y: (1 - nx) * pageHeight,
      };
    default:
      return {
        x: nx * pageWidth,
        y: (1 - ny) * pageHeight,
      };
  }
}

/**
 * Flattens all user annotations into the PDF document and returns the new PDF bytes.
 */
export async function applyAnnotationsToPdf(
  originalBytes: Uint8Array,
  annotations: PdfAnnotation[],
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.load(originalBytes, { ignoreEncryption: true });
  if (annotations.length === 0) {
    return pdfDoc.save();
  }

  const pages = pdfDoc.getPages();
  let fallbackFont: Awaited<ReturnType<PDFDocument['embedFont']>> | null = null;

  for (const ann of annotations) {
    const page = pages[ann.pageIndex];
    if (!page) continue;

    const { width, height } = page.getSize();
    const rotationDeg = page.getRotation().angle;
    const { r, g, b } = hexToRgbNormalized(ann.color);
    const pdfColor = rgb(r, g, b);

    if (ann.type === 'pen' || ann.type === 'highlighter') {
      if (ann.points.length === 1) {
        const pt = normalizedToPdfCoords(ann.points[0].x, ann.points[0].y, width, height, rotationDeg);
        page.drawCircle({
          x: pt.x,
          y: pt.y,
          size: ann.width / 2,
          color: pdfColor,
          opacity: ann.opacity,
        });
      } else {
        for (let i = 1; i < ann.points.length; i += 1) {
          const p0 = normalizedToPdfCoords(ann.points[i - 1].x, ann.points[i - 1].y, width, height, rotationDeg);
          const p1 = normalizedToPdfCoords(ann.points[i].x, ann.points[i].y, width, height, rotationDeg);
          page.drawLine({
            start: p0,
            end: p1,
            thickness: ann.width,
            color: pdfColor,
            opacity: ann.opacity,
            lineCap: LineCapStyle.Round,
          });
        }
      }
      continue;
    }

    if (ann.type === 'line') {
      const p0 = normalizedToPdfCoords(ann.x1, ann.y1, width, height, rotationDeg);
      const p1 = normalizedToPdfCoords(ann.x2, ann.y2, width, height, rotationDeg);
      page.drawLine({
        start: p0,
        end: p1,
        thickness: ann.width,
        color: pdfColor,
        opacity: ann.opacity,
        lineCap: LineCapStyle.Round,
      });
      continue;
    }

    if (ann.type === 'text' && ann.text.trim()) {
      const rendered = renderTextToPngBytes(ann.text, ann.color, ann.fontSize);
      const anchor = normalizedToPdfCoords(ann.x, ann.y, width, height, rotationDeg);
      if (rendered) {
        const pngImage = await pdfDoc.embedPng(rendered.pngBytes);
        page.drawImage(pngImage, {
          x: anchor.x,
          y: anchor.y - rendered.heightPt,
          width: rendered.widthPt,
          height: rendered.heightPt,
        });
      } else {
        if (!fallbackFont) {
          fallbackFont = await pdfDoc.embedFont(StandardFonts.Helvetica);
        }
        // Fallback ASCII-safe text for headless/test environments
        const asciiSafe = ann.text.replace(/[^\x20-\x7E\n]/g, '?');
        page.drawText(asciiSafe, {
          x: anchor.x,
          y: anchor.y - ann.fontSize,
          size: ann.fontSize,
          font: fallbackFont,
          color: pdfColor,
        });
      }
    }
  }

  return pdfDoc.save();
}

/**
 * Checks if a normalized click point (nx, ny) hits an annotation (for Eraser tool).
 */
export function hitTestAnnotation(
  ann: PdfAnnotation,
  nx: number,
  ny: number,
  tolerance = 0.02,
): boolean {
  if (ann.type === 'text') {
    return (
      nx >= ann.x - 0.01 &&
      nx <= ann.x + Math.max(0.18, ann.text.length * 0.011) &&
      ny >= ann.y - 0.01 &&
      ny <= ann.y + 0.06
    );
  }

  const distToSegment = (
    px: number,
    py: number,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
  ): number => {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const lenSq = dx * dx + dy * dy;
    if (lenSq === 0) return Math.hypot(px - x1, py - y1);
    const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
  };

  if (ann.type === 'line') {
    return distToSegment(nx, ny, ann.x1, ann.y1, ann.x2, ann.y2) <= tolerance;
  }

  const tol = ann.type === 'highlighter' ? tolerance * 1.5 : tolerance;
  if (ann.points.length === 1) {
    return Math.hypot(nx - ann.points[0].x, ny - ann.points[0].y) <= tol;
  }
  for (let i = 1; i < ann.points.length; i += 1) {
    if (
      distToSegment(
        nx,
        ny,
        ann.points[i - 1].x,
        ann.points[i - 1].y,
        ann.points[i].x,
        ann.points[i].y,
      ) <= tol
    ) {
      return true;
    }
  }
  return false;
}
