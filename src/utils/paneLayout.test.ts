import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampLeftWidth,
  clampRightWidth,
  clampSplitRatio,
  DEFAULT_LEFT_WIDTH,
  DEFAULT_RIGHT_WIDTH,
  DEFAULT_SPLIT_RATIO,
  MAX_LEFT_WIDTH,
  MAX_RIGHT_WIDTH,
  MAX_SPLIT_RATIO,
  MIN_LEFT_WIDTH,
  MIN_RIGHT_WIDTH,
  MIN_SPLIT_RATIO,
  normalizePaneLayout,
} from './paneLayout';

test('clampLeftWidth enforces min, max, and viewport constraints', () => {
  assert.equal(clampLeftWidth(50), MIN_LEFT_WIDTH);
  assert.equal(clampLeftWidth(999), MAX_LEFT_WIDTH);
  assert.equal(clampLeftWidth(320, 1280, 256), 320);
  // Narrow viewport: leaves at least MIN_CENTER_WIDTH (340) + rightWidth (256)
  assert.equal(clampLeftWidth(420, 820, 256), 224);
});

test('clampRightWidth enforces min, max, and viewport constraints', () => {
  assert.equal(clampRightWidth(80), MIN_RIGHT_WIDTH);
  assert.equal(clampRightWidth(999), MAX_RIGHT_WIDTH);
  assert.equal(clampRightWidth(300, 1280, 256), 300);
  assert.equal(clampRightWidth(420, 860, 256), 264);
});

test('clampSplitRatio keeps split ratio within readable bounds', () => {
  assert.equal(clampSplitRatio(5), MIN_SPLIT_RATIO);
  assert.equal(clampSplitRatio(95), MAX_SPLIT_RATIO);
  assert.equal(clampSplitRatio(62.34), 62.3);
});

test('normalizePaneLayout fills defaults and clamps out-of-range persisted values', () => {
  assert.deepEqual(normalizePaneLayout(undefined), {
    leftSidebarWidth: DEFAULT_LEFT_WIDTH,
    rightSidebarWidth: DEFAULT_RIGHT_WIDTH,
    splitRatio: DEFAULT_SPLIT_RATIO,
  });

  assert.deepEqual(
    normalizePaneLayout({
      leftSidebarWidth: 10,
      rightSidebarWidth: 1200,
      splitRatio: 99,
    }),
    {
      leftSidebarWidth: MIN_LEFT_WIDTH,
      rightSidebarWidth: MAX_RIGHT_WIDTH,
      splitRatio: MAX_SPLIT_RATIO,
    },
  );
});
