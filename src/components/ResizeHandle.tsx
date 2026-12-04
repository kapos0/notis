import React, { useEffect, useRef, useState } from 'react';

interface ResizeHandleProps {
  ariaLabel: string;
  valueNow: number;
  valueMin: number;
  valueMax: number;
  onDragDelta: (deltaX: number) => void;
  onDragEnd?: () => void;
  onReset?: () => void;
  onStep?: (direction: -1 | 1, large: boolean) => void;
  testId?: string;
}

export const ResizeHandle: React.FC<ResizeHandleProps> = ({
  ariaLabel,
  valueNow,
  valueMin,
  valueMax,
  onDragDelta,
  onDragEnd,
  onReset,
  onStep,
  testId,
}) => {
  const [dragging, setDragging] = useState(false);
  const lastXRef = useRef<number | null>(null);
  const onDragDeltaRef = useRef(onDragDelta);
  const onDragEndRef = useRef(onDragEnd);

  onDragDeltaRef.current = onDragDelta;
  onDragEndRef.current = onDragEnd;

  useEffect(() => {
    if (!dragging) return;

    const prevCursor = document.body.style.cursor;
    const prevUserSelect = document.body.style.userSelect;
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';

    const handlePointerMove = (e: PointerEvent) => {
      if (lastXRef.current === null) {
        lastXRef.current = e.clientX;
        return;
      }
      const deltaX = e.clientX - lastXRef.current;
      if (deltaX !== 0) {
        lastXRef.current = e.clientX;
        onDragDeltaRef.current(deltaX);
      }
    };

    const finishDrag = () => {
      lastXRef.current = null;
      setDragging(false);
      onDragEndRef.current?.();
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', finishDrag);
    window.addEventListener('pointercancel', finishDrag);
    window.addEventListener('blur', finishDrag);

    return () => {
      document.body.style.cursor = prevCursor;
      document.body.style.userSelect = prevUserSelect;
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', finishDrag);
      window.removeEventListener('pointercancel', finishDrag);
      window.removeEventListener('blur', finishDrag);
    };
  }, [dragging]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    lastXRef.current = e.clientX;
    setDragging(true);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      onStep?.(-1, e.shiftKey);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      onStep?.(1, e.shiftKey);
    } else if (e.key === 'Home') {
      e.preventDefault();
      onReset?.();
    }
  };

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={ariaLabel}
      aria-valuenow={Math.round(valueNow)}
      aria-valuemin={Math.round(valueMin)}
      aria-valuemax={Math.round(valueMax)}
      tabIndex={0}
      data-testid={testId}
      title="Boyutlandırmak için sürükleyin, sıfırlamak için çift tıklayın"
      onPointerDown={handlePointerDown}
      onDoubleClick={() => onReset?.()}
      onKeyDown={handleKeyDown}
      className={`group relative z-20 flex w-px shrink-0 cursor-col-resize items-stretch justify-center select-none transition-colors focus:outline-none ${
        dragging
          ? 'bg-[#1D4ED8] dark:bg-[#60A5FA]'
          : 'bg-[#E6E3DC] hover:bg-[#1D4ED8]/70 focus-visible:bg-[#1D4ED8] dark:bg-[#262932] dark:hover:bg-[#60A5FA]/80 dark:focus-visible:bg-[#60A5FA]'
      }`}
    >
      {/* Generous invisible hit area for effortless pointer grabbing */}
      <div className="absolute inset-y-0 -left-1.5 w-3 cursor-col-resize" />
      {/* Active/hover highlight bar */}
      <div
        className={`pointer-events-none absolute inset-y-0 left-1/2 w-[2px] -translate-x-1/2 transition-opacity ${
          dragging
            ? 'bg-[#1D4ED8] opacity-100 dark:bg-[#60A5FA]'
            : 'bg-[#1D4ED8]/70 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 dark:bg-[#60A5FA]/80'
        }`}
      />
    </div>
  );
};
