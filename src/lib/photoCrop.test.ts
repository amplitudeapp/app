import { describe, expect, it } from 'vitest';
import { computeCropWindow } from './photoCrop';

/**
 * The three measurement points mark the part of the photo that actually
 * matters — the posture being measured. Cropping around them keeps the subject
 * framed whatever output ratio the shared image needs.
 *
 * Most measurements predate the points column, so the fallback matters as much
 * as the main path.
 */
describe('computeCropWindow', () => {
  const points = [
    { x: 0.28, y: 0.72 },
    { x: 0.5, y: 0.45 },
    { x: 0.72, y: 0.78 },
  ];

  it('centres the window on the measured points', () => {
    const window = computeCropWindow(points, 4 / 3);
    const centreX = window.x + window.width / 2;

    expect(centreX).toBeCloseTo(0.5, 1);
  });

  it('produces a window at the requested ratio', () => {
    const window = computeCropWindow(points, 4 / 3);

    // width/height are fractions of the source, so the ratio only holds once
    // both are expressed against the same source dimensions. Compared here on a
    // square source for simplicity.
    expect(window.width / window.height).toBeCloseTo(4 / 3, 2);
  });

  it('keeps every point inside the window', () => {
    const window = computeCropWindow(points, 4 / 3);

    for (const point of points) {
      expect(point.x).toBeGreaterThanOrEqual(window.x);
      expect(point.x).toBeLessThanOrEqual(window.x + window.width);
      expect(point.y).toBeGreaterThanOrEqual(window.y);
      expect(point.y).toBeLessThanOrEqual(window.y + window.height);
    }
  });

  it('never leaves the bounds of the photo', () => {
    // Points hard against the top-left corner would push the window negative.
    const corner = [
      { x: 0.02, y: 0.02 },
      { x: 0.06, y: 0.05 },
      { x: 0.1, y: 0.03 },
    ];
    const window = computeCropWindow(corner, 4 / 3);

    expect(window.x).toBeGreaterThanOrEqual(0);
    expect(window.y).toBeGreaterThanOrEqual(0);
    expect(window.x + window.width).toBeLessThanOrEqual(1.0001);
    expect(window.y + window.height).toBeLessThanOrEqual(1.0001);
  });

  it('falls back to a centred window when the measurement has no points', () => {
    const window = computeCropWindow(undefined, 4 / 3);

    expect(window.x + window.width / 2).toBeCloseTo(0.5, 5);
    expect(window.y + window.height / 2).toBeCloseTo(0.5, 5);
    expect(window.width).toBeLessThanOrEqual(1);
    expect(window.height).toBeLessThanOrEqual(1);
  });

  it('falls back when the points are incomplete or degenerate', () => {
    expect(computeCropWindow([{ x: 0.5, y: 0.5 }] as never, 4 / 3).width).toBeLessThanOrEqual(1);

    const identical = [
      { x: 0.5, y: 0.5 },
      { x: 0.5, y: 0.5 },
      { x: 0.5, y: 0.5 },
    ];
    const window = computeCropWindow(identical, 4 / 3);
    expect(window.width).toBeGreaterThan(0);
    expect(window.height).toBeGreaterThan(0);
  });
});
