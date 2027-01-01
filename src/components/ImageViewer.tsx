import React, { useEffect, useState } from 'react';
import {
  FolderOpen,
  Maximize,
  RotateCw,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { resolveVaultFileUrl } from '../services/vaultClient';
import type { VaultFileMeta } from '../types/notis';
import { formatBytes, formatRelativeDateTr, getFileExtension } from '../utils/vaultTree';

interface ImageViewerProps {
  file: VaultFileMeta;
  onRevealInFolder: (relativePath: string) => void;
}

const MIN_ZOOM = 0.2;
const MAX_ZOOM = 5;

export const ImageViewer: React.FC<ImageViewerProps> = ({ file, onRevealInFolder }) => {
  const [zoom, setZoom] = useState<number | 'fit'>('fit');
  const [rotation, setRotation] = useState(0);
  const [naturalSize, setNaturalSize] = useState<{ width: number; height: number } | null>(null);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    setZoom('fit');
    setRotation(0);
    setNaturalSize(null);
    setLoadError(false);
  }, [file.path, file.updatedAt]);

  const imageUrl = resolveVaultFileUrl(file.path, file.updatedAt);
  const extLabel = getFileExtension(file.name).slice(1).toUpperCase() || 'IMG';

  const zoomIn = () => {
    setZoom((prev) => {
      const current = prev === 'fit' ? 1 : prev;
      return Math.min(MAX_ZOOM, Math.round((current + 0.25) * 100) / 100);
    });
  };

  const zoomOut = () => {
    setZoom((prev) => {
      const current = prev === 'fit' ? 1 : prev;
      return Math.max(MIN_ZOOM, Math.round((current - 0.25) * 100) / 100);
    });
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    if (e.deltaY < 0) zoomIn();
    else zoomOut();
  };

  return (
    <div
      data-testid="image-viewer"
      className="flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-[#F6F4EF] dark:bg-[#101216]"
    >
      {/* Viewer Toolbar */}
      <div className="flex h-10 shrink-0 items-center justify-between gap-2 border-b border-[#E6E3DC] bg-[#FAF9F6] px-3 text-xs dark:border-[#262932] dark:bg-[#15171C]">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={zoomOut}
            title="Uzaklaştır"
            aria-label="Uzaklaştır"
            className="flex h-7 w-7 items-center justify-center rounded-md text-[#5C5852] transition-colors hover:bg-[#ECE9E2] hover:text-[#1A1918] dark:text-[#A39F96] dark:hover:bg-[#222630] dark:hover:text-[#F6F4EF]"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setZoom((prev) => (prev === 'fit' ? 1 : 'fit'))}
            title="Ekrana sığdır / %100"
            className="font-code min-w-[58px] rounded-md px-2 py-1 text-center text-[11px] font-medium text-[#1A1918] transition-colors hover:bg-[#ECE9E2] dark:text-[#ECEAE4] dark:hover:bg-[#222630]"
          >
            {zoom === 'fit' ? 'Sığdır' : `${Math.round(zoom * 100)}%`}
          </button>
          <button
            type="button"
            onClick={zoomIn}
            title="Yakınlaştır"
            aria-label="Yakınlaştır"
            className="flex h-7 w-7 items-center justify-center rounded-md text-[#5C5852] transition-colors hover:bg-[#ECE9E2] hover:text-[#1A1918] dark:text-[#A39F96] dark:hover:bg-[#222630] dark:hover:text-[#F6F4EF]"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>

          <span className="mx-1 h-4 w-px bg-[#E2DFD7] dark:bg-[#2A2E38]" aria-hidden="true" />

          <button
            type="button"
            onClick={() => setZoom('fit')}
            title="Ekrana sığdır"
            className={`flex h-7 items-center gap-1 rounded-md px-2 text-[11px] font-medium transition-colors ${
              zoom === 'fit'
                ? 'bg-[#ECE9E2] text-[#1A1918] dark:bg-[#262932] dark:text-[#F6F4EF]'
                : 'text-[#5C5852] hover:bg-[#ECE9E2] hover:text-[#1A1918] dark:text-[#A39F96] dark:hover:bg-[#222630] dark:hover:text-[#F6F4EF]'
            }`}
          >
            <Maximize className="h-3 w-3" />
            <span>Sığdır</span>
          </button>

          <button
            type="button"
            onClick={() => setZoom(1)}
            title="Gerçek boyut (%100)"
            className={`font-code flex h-7 items-center rounded-md px-2 text-[11px] font-medium transition-colors ${
              zoom === 1
                ? 'bg-[#ECE9E2] text-[#1A1918] dark:bg-[#262932] dark:text-[#F6F4EF]'
                : 'text-[#5C5852] hover:bg-[#ECE9E2] hover:text-[#1A1918] dark:text-[#A39F96] dark:hover:bg-[#222630] dark:hover:text-[#F6F4EF]'
            }`}
          >
            100%
          </button>

          <button
            type="button"
            onClick={() => setRotation((r) => (r + 90) % 360)}
            title="90° döndür"
            aria-label="90 derece döndür"
            className="flex h-7 items-center gap-1 rounded-md px-2 text-[11px] font-medium text-[#5C5852] transition-colors hover:bg-[#ECE9E2] hover:text-[#1A1918] dark:text-[#A39F96] dark:hover:bg-[#222630] dark:hover:text-[#F6F4EF]"
          >
            <RotateCw className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Döndür</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          <span className="font-code rounded bg-[#ECE9E2] px-1.5 py-0.5 text-[10px] font-semibold text-[#5C5852] dark:bg-[#222630] dark:text-[#A39F96]">
            {extLabel}
          </span>
          <button
            type="button"
            onClick={() => onRevealInFolder(file.path)}
            title="Klasörde göster"
            className="flex h-7 items-center gap-1 rounded-md px-2 text-[11px] font-medium text-[#5C5852] transition-colors hover:bg-[#ECE9E2] hover:text-[#1A1918] dark:text-[#A39F96] dark:hover:bg-[#222630] dark:hover:text-[#F6F4EF]"
          >
            <FolderOpen className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Klasörde Göster</span>
          </button>
        </div>
      </div>

      {/* Image Canvas */}
      <div
        onWheel={handleWheel}
        className="flex min-h-0 flex-1 items-center justify-center overflow-auto p-6"
      >
        {loadError ? (
          <div className="rounded-xl border border-[#E6E3DC] bg-white px-6 py-5 text-center text-sm text-[#5C5852] dark:border-[#262932] dark:bg-[#181A1F] dark:text-[#A39F96]">
            Görsel yüklenemedi: <span className="font-code">{file.name}</span>
          </div>
        ) : (
          <img
            src={imageUrl}
            alt={file.title}
            draggable={false}
            onLoad={(e) => {
              const img = e.currentTarget;
              setNaturalSize({ width: img.naturalWidth, height: img.naturalHeight });
            }}
            onError={() => setLoadError(true)}
            onClick={() => setZoom((prev) => (prev === 'fit' ? 1 : 'fit'))}
            style={
              zoom === 'fit'
                ? {
                    transform: rotation ? `rotate(${rotation}deg)` : undefined,
                  }
                : {
                    width: naturalSize ? `${Math.round(naturalSize.width * zoom)}px` : undefined,
                    maxWidth: 'none',
                    maxHeight: 'none',
                    transform: rotation ? `rotate(${rotation}deg)` : undefined,
                  }
            }
            className={`rounded-lg border border-[#E6E3DC] bg-white/70 object-contain shadow-sm transition-transform duration-150 dark:border-[#262932] dark:bg-[#181A1F]/70 ${
              zoom === 'fit' ? 'max-h-full max-w-full cursor-zoom-in' : 'cursor-zoom-out'
            }`}
          />
        )}
      </div>

      {/* Quiet Footer */}
      <footer className="flex h-7 shrink-0 items-center justify-between border-t border-[#E6E3DC] bg-[#FAF9F6] px-3 text-[11px] text-[#8A857D] dark:border-[#262932] dark:bg-[#121316] dark:text-[#7D7A73]">
        <div className="flex items-center gap-3">
          <span className="font-code truncate">{file.path}</span>
          {naturalSize && (
            <span className="font-code tabular-nums">
              {naturalSize.width} × {naturalSize.height} px
            </span>
          )}
        </div>
        <div className="flex items-center gap-3">
          <span className="font-code tabular-nums">{formatBytes(file.size)}</span>
          <span>{formatRelativeDateTr(file.updatedAt)}</span>
        </div>
      </footer>
    </div>
  );
};
