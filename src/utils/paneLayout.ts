import type { WorkspaceLayout } from '../types/notis';

export const DEFAULT_LEFT_WIDTH = 256;
export const MIN_LEFT_WIDTH = 180;
export const MAX_LEFT_WIDTH = 440;

export const DEFAULT_RIGHT_WIDTH = 256;
export const MIN_RIGHT_WIDTH = 200;
export const MAX_RIGHT_WIDTH = 440;

export const DEFAULT_SPLIT_RATIO = 50;
export const MIN_SPLIT_RATIO = 25;
export const MAX_SPLIT_RATIO = 75;

export const MIN_CENTER_WIDTH = 340;

export interface PaneDimensions {
  leftSidebarWidth: number;
  rightSidebarWidth: number;
  splitRatio: number;
}

export function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  if (min > max) return min;
  return Math.min(max, Math.max(min, value));
}

export function clampLeftWidth(width: number, viewportWidth?: number, rightWidth = 0): number {
  const maxByViewport =
    typeof viewportWidth === 'number' && viewportWidth > 0
      ? Math.max(MIN_LEFT_WIDTH, viewportWidth - rightWidth - MIN_CENTER_WIDTH)
      : MAX_LEFT_WIDTH;
  return Math.round(clampNumber(width, MIN_LEFT_WIDTH, Math.min(MAX_LEFT_WIDTH, maxByViewport)));
}

export function clampRightWidth(width: number, viewportWidth?: number, leftWidth = 0): number {
  const maxByViewport =
    typeof viewportWidth === 'number' && viewportWidth > 0
      ? Math.max(MIN_RIGHT_WIDTH, viewportWidth - leftWidth - MIN_CENTER_WIDTH)
      : MAX_RIGHT_WIDTH;
  return Math.round(clampNumber(width, MIN_RIGHT_WIDTH, Math.min(MAX_RIGHT_WIDTH, maxByViewport)));
}

export function clampSplitRatio(ratio: number): number {
  return Math.round(clampNumber(ratio, MIN_SPLIT_RATIO, MAX_SPLIT_RATIO) * 10) / 10;
}

export function normalizePaneLayout(layout?: Partial<WorkspaceLayout>): PaneDimensions {
  const rawLeft =
    typeof layout?.leftSidebarWidth === 'number' ? layout.leftSidebarWidth : DEFAULT_LEFT_WIDTH;
  const rawRight =
    typeof layout?.rightSidebarWidth === 'number' ? layout.rightSidebarWidth : DEFAULT_RIGHT_WIDTH;
  const rawSplit =
    typeof layout?.splitRatio === 'number' ? layout.splitRatio : DEFAULT_SPLIT_RATIO;

  return {
    leftSidebarWidth: clampLeftWidth(rawLeft),
    rightSidebarWidth: clampRightWidth(rawRight),
    splitRatio: clampSplitRatio(rawSplit),
  };
}
