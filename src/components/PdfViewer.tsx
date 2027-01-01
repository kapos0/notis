import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Eraser,
  FolderOpen,
  Highlighter,
  Maximize,
  Minus,
  MousePointer2,
  PenTool,
  Save,
  Trash2,
  Type,
  Undo2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { BinaryFileDocument } from '../types/notis';
import {
  applyAnnotationsToPdf,
  hitTestAnnotation,
  type PdfAnnotation,
  type PdfTool,
} from '../utils/pdfAnnotations';
import { formatBytes, formatRelativeDateTr } from '../utils/vaultTree';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface PdfViewerProps {
  file: BinaryFileDocument;
  onSavePdf: (relativePath: string, bytes: Uint8Array) => Promise<void>;
  onSavePdfAs: (defaultName: string, bytes: Uint8Array) => Promise<void>;
  onRevealInFolder: (relativePath: string) => void;
  onDirtyChange?: (dirty: boolean) => void;
}

const PEN_COLORS = [
  { hex: '#1A1918', label: 'Siyah' },
  { hex: '#1D4ED8', label: 'Mavi' },
  { hex: '#DC2626', label: 'Kırmızı' },
  { hex: '#059669', label: 'Yeşil' },
  { hex: '#D97706', label: 'Turuncu' },
];

const HIGHLIGHT_COLORS = [
  { hex: '#FACC15', label: 'Sarı' },
  { hex: '#4ADE80', label: 'Yeşil' },
  { hex: '#60A5FA', label: 'Mavi' },
  { hex: '#F472B6', label: 'Pembe' },
  { hex: '#FB923C', label: 'Turuncu' },
];

interface DraftTextBox {
  pageIndex: number;
  x: number;
  y: number;
  text: string;
}

interface PdfPageItemProps {
  pdfDoc: pdfjsLib.PDFDocumentProxy;
  pageNumber: number;
  scale: number;
  tool: PdfTool;
  color: string;
  strokeWidth: number;
  fontSize: number;
  annotations: PdfAnnotation[];
  draftText: DraftTextBox | null;
  onAddAnnotation: (ann: PdfAnnotation) => void;
  onEraseAt: (pageIndex: number, nx: number, ny: number) => void;
  onStartText: (pageIndex: number, nx: number, ny: number) => void;
  onDraftTextChange: (text: string) => void;
  onCommitDraftText: () => void;
  onCancelDraftText: () => void;
  onDeleteAnnotation: (id: string) => void;
}

const PdfPageItem: React.FC<PdfPageItemProps> = React.memo(({
  pdfDoc,
  pageNumber,
  scale,
  tool,
  color,
  strokeWidth,
  fontSize,
  annotations,
  draftText,
  onAddAnnotation,
  onEraseAt,
  onStartText,
  onDraftTextChange,
  onCommitDraftText,
  onCancelDraftText,
  onDeleteAnnotation,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayRef = useRef<SVGSVGElement | null>(null);
  const textInputRef = useRef<HTMLTextAreaElement | null>(null);
  const [viewportSize, setViewportSize] = useState<{ width: number; height: number }>({
    width: 612,
    height: 792,
  });
  const [activeDraft, setActiveDraft] = useState<PdfAnnotation | null>(null);
  const isDrawingRef = useRef(false);
  const pageIndex = pageNumber - 1;

  useEffect(() => {
    let cancelled = false;
    let renderTask: pdfjsLib.RenderTask | null = null;

    const renderPage = async () => {
      try {
        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled) return;
        const viewport = page.getViewport({ scale });
        setViewportSize({ width: viewport.width, height: viewport.height });

        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        canvas.style.width = `${viewport.width}px`;
        canvas.style.height = `${viewport.height}px`;

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        renderTask = page.render({ canvasContext: ctx, canvas, viewport });
        await renderTask.promise;
      } catch (err) {
        if (!cancelled && err instanceof Error && err.name !== 'RenderingCancelledException') {
          console.error('[Notis PDF render]', err);
        }
      }
    };

    void renderPage();
    return () => {
      cancelled = true;
      renderTask?.cancel();
    };
  }, [pdfDoc, pageNumber, scale]);

  useEffect(() => {
    if (draftText && draftText.pageIndex === pageIndex) {
      requestAnimationFrame(() => textInputRef.current?.focus());
    }
  }, [draftText, pageIndex]);

  const getNormalizedCoords = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    return { nx, ny };
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (tool === 'pan') return;
    if (e.button !== 0) return;
    e.preventDefault();
    const { nx, ny } = getNormalizedCoords(e);

    if (tool === 'text') {
      onStartText(pageIndex, nx, ny);
      return;
    }

    if (tool === 'eraser') {
      isDrawingRef.current = true;
      e.currentTarget.setPointerCapture(e.pointerId);
      onEraseAt(pageIndex, nx, ny);
      return;
    }

    isDrawingRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    const id = `ann-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    if (tool === 'line') {
      setActiveDraft({
        id,
        type: 'line',
        pageIndex,
        color,
        width: strokeWidth,
        opacity: 1,
        x1: nx,
        y1: ny,
        x2: nx,
        y2: ny,
      });
    } else if (tool === 'pen' || tool === 'highlighter') {
      setActiveDraft({
        id,
        type: tool,
        pageIndex,
        color,
        width: tool === 'highlighter' ? Math.max(12, strokeWidth * 4) : strokeWidth,
        opacity: tool === 'highlighter' ? 0.36 : 1,
        points: [{ x: nx, y: ny }],
      });
    }
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!isDrawingRef.current) return;
    const { nx, ny } = getNormalizedCoords(e);

    if (tool === 'eraser') {
      onEraseAt(pageIndex, nx, ny);
      return;
    }

    setActiveDraft((prev) => {
      if (!prev) return null;
      if (prev.type === 'line') {
        return { ...prev, x2: nx, y2: ny };
      }
      if (prev.type === 'pen' || prev.type === 'highlighter') {
        const last = prev.points[prev.points.length - 1];
        if (last && Math.hypot(nx - last.x, ny - last.y) < 0.0025) return prev;
        return { ...prev, points: [...prev.points, { x: nx, y: ny }] };
      }
      return prev;
    });
  };

  const finishDrawing = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    if (activeDraft) {
      onAddAnnotation(activeDraft);
      setActiveDraft(null);
    }
  };

  const allPageAnnotations = activeDraft ? [...annotations, activeDraft] : annotations;

  const cursorClass =
    tool === 'pan'
      ? 'cursor-default'
      : tool === 'text'
        ? 'cursor-text'
        : tool === 'eraser'
          ? 'cursor-cell'
          : 'cursor-crosshair';

  const renderSvgAnnotation = (ann: PdfAnnotation) => {
    if (ann.type === 'pen' || ann.type === 'highlighter') {
      if (ann.points.length === 1) {
        return (
          <circle
            key={ann.id}
            cx={ann.points[0].x * viewportSize.width}
            cy={ann.points[0].y * viewportSize.height}
            r={(ann.width * scale) / 2}
            fill={ann.color}
            fillOpacity={ann.opacity}
          />
        );
      }
      const d = ann.points
        .map(
          (pt, idx) =>
            `${idx === 0 ? 'M' : 'L'} ${(pt.x * viewportSize.width).toFixed(1)} ${(pt.y * viewportSize.height).toFixed(1)}`,
        )
        .join(' ');
      return (
        <path
          key={ann.id}
          d={d}
          fill="none"
          stroke={ann.color}
          strokeOpacity={ann.opacity}
          strokeWidth={ann.width * scale}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      );
    }

    if (ann.type === 'line') {
      return (
        <line
          key={ann.id}
          x1={ann.x1 * viewportSize.width}
          y1={ann.y1 * viewportSize.height}
          x2={ann.x2 * viewportSize.width}
          y2={ann.y2 * viewportSize.height}
          stroke={ann.color}
          strokeOpacity={ann.opacity}
          strokeWidth={ann.width * scale}
          strokeLinecap="round"
        />
      );
    }

    return null;
  };

  const textAnnotations = annotations.filter((a) => a.type === 'text');

  return (
    <div
      data-pdf-page={pageNumber}
      style={{ width: `${viewportSize.width}px`, height: `${viewportSize.height}px` }}
      className="relative mx-auto shrink-0 overflow-hidden rounded-md border border-[#DDD9CE] bg-white shadow-sm dark:border-[#2C303C]"
    >
      <canvas ref={canvasRef} className="block" />

      {/* Vector Annotation Overlay */}
      <svg
        ref={overlayRef}
        width={viewportSize.width}
        height={viewportSize.height}
        viewBox={`0 0 ${viewportSize.width} ${viewportSize.height}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishDrawing}
        onPointerCancel={finishDrawing}
        className={`absolute inset-0 touch-none select-none ${cursorClass} ${
          tool === 'pan' ? 'pointer-events-none' : 'pointer-events-auto'
        }`}
      >
        {allPageAnnotations.map(renderSvgAnnotation)}
      </svg>

      {/* Committed Text Annotations */}
      {textAnnotations.map((ann) => (
        <div
          key={ann.id}
          style={{
            left: `${ann.x * 100}%`,
            top: `${ann.y * 100}%`,
            color: ann.color,
            fontSize: `${Math.round(ann.fontSize * scale)}px`,
            lineHeight: 1.3,
          }}
          className="group pointer-events-auto absolute max-w-[80%] font-semibold whitespace-pre-wrap break-words select-none"
        >
          <span>{ann.text}</span>
          {tool !== 'pan' && (
            <button
              type="button"
              onClick={() => onDeleteAnnotation(ann.id)}
              title="Metni sil"
              aria-label="Metin notunu sil"
              className="ml-1 hidden h-4 w-4 items-center justify-center rounded-full bg-red-600 text-[10px] text-white group-hover:inline-flex"
            >
              ×
            </button>
          )}
        </div>
      ))}

      {/* Inline Text Input Box */}
      {draftText && draftText.pageIndex === pageIndex && (
        <div
          style={{
            left: `${Math.min(82, draftText.x * 100)}%`,
            top: `${Math.min(88, draftText.y * 100)}%`,
          }}
          className="absolute z-20 min-w-[160px] max-w-[60%] rounded-md border border-[#1D4ED8] bg-white/95 p-1 shadow-lg"
        >
          <textarea
            ref={textInputRef}
            rows={2}
            value={draftText.text}
            placeholder="Metin yazın… (Ctrl+Enter kaydet)"
            style={{
              color,
              fontSize: `${Math.round(fontSize * scale)}px`,
              lineHeight: 1.3,
            }}
            onChange={(e) => onDraftTextChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault();
                onCancelDraftText();
              } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey || !e.shiftKey)) {
                e.preventDefault();
                onCommitDraftText();
              }
            }}
            onBlur={onCommitDraftText}
            className="w-full resize-none bg-transparent font-semibold outline-none placeholder:text-xs placeholder:font-normal placeholder:text-[#8A857D]"
          />
        </div>
      )}

      {/* Subtle Page Number Badge */}
      <span className="font-code pointer-events-none absolute right-2 bottom-1.5 rounded bg-black/50 px-1.5 py-0.5 text-[10px] text-white/90">
        {pageNumber}
      </span>
    </div>
  );
});

export const PdfViewer: React.FC<PdfViewerProps> = ({
  file,
  onSavePdf,
  onSavePdfAs,
  onRevealInFolder,
  onDirtyChange,
}) => {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [basePageWidth, setBasePageWidth] = useState(612);
  const [zoomMode, setZoomMode] = useState<'fit' | 'manual'>('fit');
  const [manualScale, setManualScale] = useState(1.15);
  const [containerWidth, setContainerWidth] = useState(900);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadingPdf, setLoadingPdf] = useState(true);

  // Annotation state
  const [tool, setTool] = useState<PdfTool>('pan');
  const [penColor, setPenColor] = useState('#1D4ED8');
  const [highlightColor, setHighlightColor] = useState('#FACC15');
  const [strokeWidth, setStrokeWidth] = useState(2.5);
  const [fontSize, setFontSize] = useState(16);
  const [annotations, setAnnotations] = useState<PdfAnnotation[]>([]);
  const [draftText, setDraftText] = useState<DraftTextBox | null>(null);
  const [saving, setSaving] = useState(false);

  const activeColor = tool === 'highlighter' ? highlightColor : penColor;
  const hasUnsaved = annotations.length > 0;

  useEffect(() => {
    onDirtyChange?.(hasUnsaved);
  }, [hasUnsaved, onDirtyChange]);

  // Observe container width for responsive fit-width scaling
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const updateWidth = () => {
      setContainerWidth(Math.max(320, el.clientWidth - 48));
    };
    updateWidth();
    const observer = new ResizeObserver(updateWidth);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Load PDF document whenever file bytes change
  useEffect(() => {
    let cancelled = false;
    let loadingTask: pdfjsLib.PDFDocumentLoadingTask | null = null;
    let loadedDoc: pdfjsLib.PDFDocumentProxy | null = null;

    setLoadingPdf(true);
    setLoadError(null);
    setAnnotations([]);
    setDraftText(null);
    setCurrentPage(1);

    const load = async () => {
      try {
        // Clone bytes because pdfjs-dist transfers the ArrayBuffer to its worker
        const bytesCopy = new Uint8Array(file.data);
        loadingTask = pdfjsLib.getDocument({ data: bytesCopy });
        const doc = await loadingTask.promise;
        if (cancelled) {
          void loadingTask.destroy();
          return;
        }
        loadedDoc = doc;
        const firstPage = await doc.getPage(1);
        const vp = firstPage.getViewport({ scale: 1 });
        if (!cancelled) {
          setBasePageWidth(vp.width || 612);
          setNumPages(doc.numPages);
          setPdfDoc(doc);
          setLoadingPdf(false);
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'PDF dosyası açılamadı.');
          setLoadingPdf(false);
        }
      }
    };

    void load();
    return () => {
      cancelled = true;
      void loadedDoc?.cleanup();
      void loadingTask?.destroy();
    };
  }, [file.path, file.data]);

  const effectiveScale =
    zoomMode === 'fit'
      ? Math.max(0.45, Math.min(2.4, Math.round(((containerWidth - 16) / basePageWidth) * 100) / 100))
      : manualScale;

  const handleZoomIn = () => {
    setZoomMode('manual');
    setManualScale(Math.min(3, Math.round((effectiveScale + 0.2) * 100) / 100));
  };

  const handleZoomOut = () => {
    setZoomMode('manual');
    setManualScale(Math.max(0.4, Math.round((effectiveScale - 0.2) * 100) / 100));
  };

  const jumpToPage = useCallback(
    (pageNum: number) => {
      const clamped = Math.max(1, Math.min(numPages, pageNum));
      setCurrentPage(clamped);
      const target = scrollContainerRef.current?.querySelector<HTMLElement>(
        `[data-pdf-page="${clamped}"]`,
      );
      target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    },
    [numPages],
  );

  const handleAddAnnotation = useCallback((ann: PdfAnnotation) => {
    setAnnotations((prev) => [...prev, ann]);
  }, []);

  const handleEraseAt = useCallback((pageIndex: number, nx: number, ny: number) => {
    setAnnotations((prev) =>
      prev.filter((ann) => ann.pageIndex !== pageIndex || !hitTestAnnotation(ann, nx, ny)),
    );
  }, []);

  const handleDeleteAnnotation = useCallback((id: string) => {
    setAnnotations((prev) => prev.filter((ann) => ann.id !== id));
  }, []);

  const handleStartText = useCallback((pageIndex: number, nx: number, ny: number) => {
    setDraftText({ pageIndex, x: nx, y: ny, text: '' });
  }, []);

  const handleCommitDraftText = useCallback(() => {
    setDraftText((current) => {
      if (current && current.text.trim()) {
        const ann: PdfAnnotation = {
          id: `txt-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          type: 'text',
          pageIndex: current.pageIndex,
          color: penColor,
          fontSize,
          x: current.x,
          y: current.y,
          text: current.text.trim(),
        };
        setAnnotations((prev) => [...prev, ann]);
      }
      return null;
    });
  }, [fontSize, penColor]);

  const handleUndo = useCallback(() => {
    setAnnotations((prev) => prev.slice(0, -1));
  }, []);

  const handleSave = useCallback(async () => {
    if (saving || annotations.length === 0) return;
    setSaving(true);
    try {
      const nextBytes = await applyAnnotationsToPdf(file.data, annotations);
      await onSavePdf(file.path, nextBytes);
      setAnnotations([]);
      setDraftText(null);
    } finally {
      setSaving(false);
    }
  }, [annotations, file.data, file.path, onSavePdf, saving]);

  const handleSaveAs = useCallback(async () => {
    if (saving) return;
    setSaving(true);
    try {
      const nextBytes =
        annotations.length > 0
          ? await applyAnnotationsToPdf(file.data, annotations)
          : file.data;
      await onSavePdfAs(file.name, nextBytes);
    } finally {
      setSaving(false);
    }
  }, [annotations, file.data, file.name, onSavePdfAs, saving]);

  // Keyboard shortcuts for PDF editor (Ctrl+S save, Ctrl+Z undo, Escape back to pan)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping = target?.tagName === 'TEXTAREA' || target?.tagName === 'INPUT';
      const mod = e.metaKey || e.ctrlKey;

      if (mod && !e.shiftKey && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void handleSave();
        return;
      }
      if (!isTyping && mod && !e.shiftKey && e.key.toLowerCase() === 'z' && annotations.length > 0) {
        e.preventDefault();
        handleUndo();
        return;
      }
      if (!isTyping && e.key === 'Escape' && tool !== 'pan') {
        setTool('pan');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [annotations.length, handleSave, handleUndo, tool]);

  const handleScroll = () => {
    const container = scrollContainerRef.current;
    if (!container || numPages <= 1) return;
    const containerTop = container.getBoundingClientRect().top;
    const pages = container.querySelectorAll<HTMLElement>('[data-pdf-page]');
    let bestPage = 1;
    let bestDist = Infinity;
    pages.forEach((el) => {
      const dist = Math.abs(el.getBoundingClientRect().top - containerTop - 24);
      if (dist < bestDist) {
        bestDist = dist;
        bestPage = Number.parseInt(el.dataset.pdfPage || '1', 10);
      }
    });
    if (bestPage !== currentPage) setCurrentPage(bestPage);
  };

  const palette = tool === 'highlighter' ? HIGHLIGHT_COLORS : PEN_COLORS;

  return (
    <div
      data-testid="pdf-viewer"
      className="flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-[#ECEAE4] dark:bg-[#101216]"
    >
      {/* Chrome-like PDF Reading & Annotation Toolbar */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#E6E3DC] bg-[#FAF9F6] px-3 py-1.5 text-xs dark:border-[#262932] dark:bg-[#15171C]">
        {/* Left: Page Navigation & Zoom */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={currentPage <= 1}
            onClick={() => jumpToPage(currentPage - 1)}
            title="Önceki sayfa"
            aria-label="Önceki sayfa"
            className="flex h-7 w-7 items-center justify-center rounded-md text-[#5C5852] transition-colors hover:bg-[#ECE9E2] disabled:opacity-40 dark:text-[#A39F96] dark:hover:bg-[#222630]"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <span className="font-code px-1.5 text-[11px] tabular-nums text-[#1A1918] dark:text-[#ECEAE4]">
            {numPages > 0 ? `${currentPage} / ${numPages}` : '—'}
          </span>
          <button
            type="button"
            disabled={currentPage >= numPages}
            onClick={() => jumpToPage(currentPage + 1)}
            title="Sonraki sayfa"
            aria-label="Sonraki sayfa"
            className="flex h-7 w-7 items-center justify-center rounded-md text-[#5C5852] transition-colors hover:bg-[#ECE9E2] disabled:opacity-40 dark:text-[#A39F96] dark:hover:bg-[#222630]"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>

          <span className="mx-1 h-4 w-px bg-[#E2DFD7] dark:bg-[#2A2E38]" aria-hidden="true" />

          <button
            type="button"
            onClick={handleZoomOut}
            title="Uzaklaştır"
            aria-label="Uzaklaştır"
            className="flex h-7 w-7 items-center justify-center rounded-md text-[#5C5852] transition-colors hover:bg-[#ECE9E2] dark:text-[#A39F96] dark:hover:bg-[#222630]"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setZoomMode((m) => (m === 'fit' ? 'manual' : 'fit'))}
            title="Genişliğe sığdır / Manuel yakınlaştırma"
            className="font-code min-w-[52px] rounded-md px-1.5 py-1 text-center text-[11px] tabular-nums text-[#1A1918] hover:bg-[#ECE9E2] dark:text-[#ECEAE4] dark:hover:bg-[#222630]"
          >
            {Math.round(effectiveScale * 100)}%
          </button>
          <button
            type="button"
            onClick={handleZoomIn}
            title="Yakınlaştır"
            aria-label="Yakınlaştır"
            className="flex h-7 w-7 items-center justify-center rounded-md text-[#5C5852] transition-colors hover:bg-[#ECE9E2] dark:text-[#A39F96] dark:hover:bg-[#222630]"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setZoomMode('fit')}
            title="Genişliğe sığdır"
            aria-label="Genişliğe sığdır"
            className={`flex h-7 w-7 items-center justify-center rounded-md transition-colors ${
              zoomMode === 'fit'
                ? 'bg-[#ECE9E2] text-[#1A1918] dark:bg-[#262932] dark:text-[#F6F4EF]'
                : 'text-[#5C5852] hover:bg-[#ECE9E2] dark:text-[#A39F96] dark:hover:bg-[#222630]'
            }`}
          >
            <Maximize className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Center: Annotation Tools */}
        <div className="flex flex-wrap items-center gap-1">
          {(
            [
              { id: 'pan', label: 'Gezin', icon: MousePointer2 },
              { id: 'pen', label: 'Kalem', icon: PenTool },
              { id: 'highlighter', label: 'Vurgula', icon: Highlighter },
              { id: 'line', label: 'Çizgi', icon: Minus },
              { id: 'text', label: 'Metin', icon: Type },
              { id: 'eraser', label: 'Silgi', icon: Eraser },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tool === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTool(item.id)}
                title={item.label}
                aria-pressed={active}
                className={`flex h-7 items-center gap-1 rounded-md px-2 text-[11px] font-medium transition-colors ${
                  active
                    ? 'bg-[#1D4ED8] text-white dark:bg-[#2563EB]'
                    : 'text-[#5C5852] hover:bg-[#ECE9E2] hover:text-[#1A1918] dark:text-[#A39F96] dark:hover:bg-[#222630] dark:hover:text-[#F6F4EF]'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span className="hidden lg:inline">{item.label}</span>
              </button>
            );
          })}

          {(tool === 'pen' || tool === 'highlighter' || tool === 'line' || tool === 'text') && (
            <>
              <span className="mx-1 h-4 w-px bg-[#E2DFD7] dark:bg-[#2A2E38]" aria-hidden="true" />
              <div className="flex items-center gap-1">
                {palette.map((swatch) => (
                  <button
                    key={swatch.hex}
                    type="button"
                    onClick={() =>
                      tool === 'highlighter'
                        ? setHighlightColor(swatch.hex)
                        : setPenColor(swatch.hex)
                    }
                    title={swatch.label}
                    aria-label={`Renk: ${swatch.label}`}
                    style={{ backgroundColor: swatch.hex }}
                    className={`h-4 w-4 rounded-full border transition-transform ${
                      activeColor === swatch.hex
                        ? 'scale-115 border-[#1D4ED8] ring-2 ring-[#1D4ED8]/35 dark:border-white'
                        : 'border-black/20 hover:scale-110'
                    }`}
                  />
                ))}
              </div>

              {tool === 'text' ? (
                <select
                  aria-label="Metin boyutu"
                  value={fontSize}
                  onChange={(e) => setFontSize(Number(e.target.value))}
                  className="font-code ml-1 h-7 rounded-md border border-[#E2DFD7] bg-white px-1.5 text-[11px] text-[#1A1918] outline-none dark:border-[#2A2E38] dark:bg-[#121316] dark:text-[#ECEAE4]"
                >
                  {[12, 14, 16, 20, 24, 30].map((sz) => (
                    <option key={sz} value={sz}>
                      {sz}pt
                    </option>
                  ))}
                </select>
              ) : (
                <select
                  aria-label="Çizgi kalınlığı"
                  value={strokeWidth}
                  onChange={(e) => setStrokeWidth(Number(e.target.value))}
                  className="font-code ml-1 h-7 rounded-md border border-[#E2DFD7] bg-white px-1.5 text-[11px] text-[#1A1918] outline-none dark:border-[#2A2E38] dark:bg-[#121316] dark:text-[#ECEAE4]"
                >
                  {[
                    { value: 1.5, label: 'İnce' },
                    { value: 2.5, label: 'Orta' },
                    { value: 4.5, label: 'Kalın' },
                    { value: 7, label: 'Çok Kalın' },
                  ].map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              )}
            </>
          )}

          {annotations.length > 0 && (
            <>
              <span className="mx-1 h-4 w-px bg-[#E2DFD7] dark:bg-[#2A2E38]" aria-hidden="true" />
              <button
                type="button"
                onClick={handleUndo}
                title="Son eklemeyi geri al (Ctrl+Z)"
                aria-label="Geri al"
                className="flex h-7 w-7 items-center justify-center rounded-md text-[#5C5852] hover:bg-[#ECE9E2] dark:text-[#A39F96] dark:hover:bg-[#222630]"
              >
                <Undo2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setAnnotations([]);
                  setDraftText(null);
                }}
                title="Kaydedilmemiş tüm çizimleri temizle"
                aria-label="Çizimleri temizle"
                className="flex h-7 w-7 items-center justify-center rounded-md text-[#5C5852] hover:bg-red-100 hover:text-red-700 dark:text-[#A39F96] dark:hover:bg-red-950/60 dark:hover:text-red-400"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </>
          )}
        </div>

        {/* Right: Save / Save As / Reveal */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={!hasUnsaved || saving}
            onClick={() => void handleSave()}
            title="Değişiklikleri PDF dosyasına kaydet (Ctrl+S)"
            className={`flex h-7 items-center gap-1.5 rounded-md px-2.5 text-[11px] font-semibold transition-colors ${
              hasUnsaved
                ? 'bg-[#1D4ED8] text-white hover:bg-[#1E40AF] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8]'
                : 'bg-[#ECE9E2] text-[#8A857D] opacity-60 dark:bg-[#222630] dark:text-[#6E6B64]'
            }`}
          >
            <Save className="h-3.5 w-3.5" />
            <span>{saving ? 'Kaydediliyor…' : hasUnsaved ? `Kaydet (${annotations.length})` : 'Kaydet'}</span>
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSaveAs()}
            title="PDF olarak farklı kaydet"
            aria-label="Farklı kaydet"
            className="flex h-7 w-7 items-center justify-center rounded-md text-[#5C5852] transition-colors hover:bg-[#ECE9E2] hover:text-[#1A1918] dark:text-[#A39F96] dark:hover:bg-[#222630] dark:hover:text-[#F6F4EF]"
          >
            <Download className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => onRevealInFolder(file.path)}
            title="Klasörde göster"
            aria-label="Klasörde göster"
            className="flex h-7 w-7 items-center justify-center rounded-md text-[#5C5852] transition-colors hover:bg-[#ECE9E2] hover:text-[#1A1918] dark:text-[#A39F96] dark:hover:bg-[#222630] dark:hover:text-[#F6F4EF]"
          >
            <FolderOpen className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Scrollable PDF Pages Viewport */}
      <div
        ref={scrollContainerRef}
        onScroll={handleScroll}
        className="flex min-h-0 flex-1 flex-col gap-5 overflow-auto p-6"
      >
        {loadingPdf ? (
          <div className="flex flex-1 items-center justify-center text-sm text-[#5C5852] dark:text-[#A39F96]">
            PDF belgesi yükleniyor…
          </div>
        ) : loadError ? (
          <div className="mx-auto my-auto max-w-md rounded-xl border border-[#E6E3DC] bg-white p-6 text-center text-sm text-[#5C5852] dark:border-[#262932] dark:bg-[#181A1F] dark:text-[#A39F96]">
            <p className="font-semibold text-[#1A1918] dark:text-[#ECEAE4]">PDF açılamadı</p>
            <p className="mt-1 text-xs">{loadError}</p>
          </div>
        ) : pdfDoc ? (
          Array.from({ length: numPages }, (_, idx) => (
            <PdfPageItem
              key={`${file.path}-${idx + 1}`}
              pdfDoc={pdfDoc}
              pageNumber={idx + 1}
              scale={effectiveScale}
              tool={tool}
              color={activeColor}
              strokeWidth={strokeWidth}
              fontSize={fontSize}
              annotations={annotations.filter((a) => a.pageIndex === idx)}
              draftText={draftText}
              onAddAnnotation={handleAddAnnotation}
              onEraseAt={handleEraseAt}
              onStartText={handleStartText}
              onDraftTextChange={(text) =>
                setDraftText((prev) => (prev ? { ...prev, text } : null))
              }
              onCommitDraftText={handleCommitDraftText}
              onCancelDraftText={() => setDraftText(null)}
              onDeleteAnnotation={handleDeleteAnnotation}
            />
          ))
        ) : null}
      </div>

      {/* Quiet Footer */}
      <footer className="flex h-7 shrink-0 items-center justify-between border-t border-[#E6E3DC] bg-[#FAF9F6] px-3 text-[11px] text-[#8A857D] dark:border-[#262932] dark:bg-[#121316] dark:text-[#7D7A73]">
        <div className="flex items-center gap-3">
          <span className="font-code truncate">{file.path}</span>
          <span>{numPages} sayfa</span>
        </div>
        <div className="flex items-center gap-3">
          <span className="font-code tabular-nums">{formatBytes(file.size)}</span>
          <span>{formatRelativeDateTr(file.updatedAt)}</span>
        </div>
      </footer>
    </div>
  );
};
