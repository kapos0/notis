import assert from 'node:assert/strict';
import test from 'node:test';
import { PDFDocument } from 'pdf-lib';
import {
  applyAnnotationsToPdf,
  hexToRgbNormalized,
  hitTestAnnotation,
  normalizedToPdfCoords,
  type PdfAnnotation,
} from './pdfAnnotations';

test('hexToRgbNormalized parses 6-digit and 3-digit hex colors', () => {
  const red = hexToRgbNormalized('#ff0000');
  assert.equal(red.r, 1);
  assert.equal(red.g, 0);
  assert.equal(red.b, 0);

  const short = hexToRgbNormalized('#0f0');
  assert.equal(short.r, 0);
  assert.equal(short.g, 1);
  assert.equal(short.b, 0);
});

test('normalizedToPdfCoords flips Y axis for standard 0-degree pages', () => {
  const topLeft = normalizedToPdfCoords(0, 0, 600, 800, 0);
  assert.deepEqual(topLeft, { x: 0, y: 800 });

  const bottomRight = normalizedToPdfCoords(1, 1, 600, 800, 0);
  assert.deepEqual(bottomRight, { x: 600, y: 0 });
});

test('hitTestAnnotation detects clicks near lines, strokes, and text', () => {
  const line: PdfAnnotation = {
    id: 'l1',
    type: 'line',
    pageIndex: 0,
    color: '#1D4ED8',
    width: 2,
    opacity: 1,
    x1: 0.2,
    y1: 0.2,
    x2: 0.6,
    y2: 0.2,
  };
  assert.equal(hitTestAnnotation(line, 0.4, 0.205), true);
  assert.equal(hitTestAnnotation(line, 0.4, 0.5), false);

  const textAnn: PdfAnnotation = {
    id: 't1',
    type: 'text',
    pageIndex: 0,
    color: '#1A1918',
    fontSize: 16,
    x: 0.3,
    y: 0.3,
    text: 'Merhaba',
  };
  assert.equal(hitTestAnnotation(textAnn, 0.35, 0.32), true);
  assert.equal(hitTestAnnotation(textAnn, 0.8, 0.8), false);
});

test('applyAnnotationsToPdf embeds pen, highlighter, line, and text into a valid PDF', async () => {
  const blank = await PDFDocument.create();
  blank.addPage([600, 800]);
  const originalBytes = await blank.save();

  const annotations: PdfAnnotation[] = [
    {
      id: 'p1',
      type: 'pen',
      pageIndex: 0,
      color: '#1D4ED8',
      width: 2.5,
      opacity: 1,
      points: [
        { x: 0.1, y: 0.1 },
        { x: 0.2, y: 0.2 },
        { x: 0.3, y: 0.15 },
      ],
    },
    {
      id: 'h1',
      type: 'highlighter',
      pageIndex: 0,
      color: '#FACC15',
      width: 14,
      opacity: 0.35,
      points: [
        { x: 0.1, y: 0.4 },
        { x: 0.5, y: 0.4 },
      ],
    },
    {
      id: 'l1',
      type: 'line',
      pageIndex: 0,
      color: '#DC2626',
      width: 2,
      opacity: 1,
      x1: 0.1,
      y1: 0.6,
      x2: 0.7,
      y2: 0.6,
    },
    {
      id: 't1',
      type: 'text',
      pageIndex: 0,
      color: '#1A1918',
      fontSize: 16,
      x: 0.2,
      y: 0.7,
      text: 'Test Notu',
    },
  ];

  const modifiedBytes = await applyAnnotationsToPdf(originalBytes, annotations);
  assert.ok(modifiedBytes.byteLength > originalBytes.byteLength);

  const reloaded = await PDFDocument.load(modifiedBytes);
  assert.equal(reloaded.getPageCount(), 1);
});
