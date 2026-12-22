/*!
 * The display contours and the inset corner geometry are adapted from
 * rounded-drawer, https://github.com/Skywt2003/rounded-drawer
 *
 * MIT License
 *
 * Copyright (c) 2026 SkyWT
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */

export interface DisplayCorners {
  bottomLeft: number;
  bottomRight: number;
  continuous: boolean;
}

type CornerCurve = readonly [extent: number, control: number, diagonal: number, tangent: number];
type Point = readonly [number, number];
type Cubic = readonly [Point, Point, Point, Point];
type Place = (x: number, y: number) => Point;

interface Corner {
  extent: number;
  segments: Cubic[];
}

const SHEET_CORNER: Corner = {
  extent: 43,
  segments: [
    [
      [0, 43],
      [0, 13.25],
      [13.25, 0],
      [43, 0],
    ],
  ],
};

const TIGHT_CORNER: Corner = {
  extent: 12,
  segments: [
    [
      [0, 12],
      [0, 5.37],
      [5.37, 0],
      [12, 0],
    ],
  ],
};

const IPHONE_CORNERS: ReadonlyArray<readonly [width: number, height: number, dpr: number, radius: number, curve: CornerCurve]> = [
  [420, 912, 3, 62, [77.976, 41.447, 19.028, 8.195]],
  [402, 874, 3, 62, [74.896, 39.583, 18.225, 7.832]],
  [440, 956, 3, 62, [75.324, 39.862, 18.326, 7.844]],
  [393, 852, 3, 55, [66.384, 35.319, 16.166, 7.017]],
  [430, 932, 3, 55, [66.414, 35.369, 16.166, 7.057]],
  [428, 926, 3, 53.33, [64.606, 33.942, 15.616, 6.746]],
  [390, 844, 3, 47.33, [57.654, 30.214, 13.878, 5.991]],
  [375, 812, 3, 39, [45.099, 25.117, 11.525, 5.192]],
  [375, 812, 3, 44, [53.886, 28.111, 12.882, 5.622]],
  [414, 896, 3, 39, [45.436, 25.127, 11.411, 5.054]],
  [414, 896, 2, 41.5, [48.509, 26.622, 12.168, 5.358]],
];

const REFERENCE_RADIUS = 62;
const REFERENCE_CURVE = IPHONE_CORNERS[1][4];
const SAMPLES = 12;
// a 45° arc as one cubic
const ARC = (4 / 3) * Math.tan(Math.PI / 16);

const insetCorners = new Map<string, Corner | null>();
let displayCorners: DisplayCorners | null = null;

export function setDisplayCorners(corners: DisplayCorners | null): void {
  displayCorners = corners;
}

export function sheetOutline(width: number, height: number, inset: number, gapBelow = inset): string {
  const bottom = Math.abs(gapBelow - inset) <= 1 && reachesScreenCorners(width, inset) ? screenCorners(inset) : null;
  const left = bottom?.left ?? SHEET_CORNER;
  const right = bottom?.right ?? SHEET_CORNER;
  const top = SHEET_CORNER.extent;
  const scale = Math.min(1, width / (2 * top), width / (left.extent + right.extent), height / (top + Math.max(left.extent, right.extent)));

  const path = [`M${round(top * scale)} 0`, `L${round(width - top * scale)} 0`];
  path.push(...corner(SHEET_CORNER, scale, (x, y) => [width - x, y], true));
  path.push(`L${round(width)} ${round(height - right.extent * scale)}`);
  path.push(...corner(right, scale, (x, y) => [width - x, height - y], false));
  path.push(`L${round(left.extent * scale)} ${round(height)}`);
  path.push(...corner(left, scale, (x, y) => [x, height - y], true));
  path.push(`L0 ${round(top * scale)}`);
  path.push(...corner(SHEET_CORNER, scale, (x, y) => [x, y], false), 'Z');
  return path.join(' ');
}

function reachesScreenCorners(width: number, inset: number): boolean {
  const fullScreen = Math.abs(innerWidth - screen.width) <= 1 && Math.abs(innerHeight - screen.height) <= 1;
  return fullScreen && Math.abs(width + 2 * inset - innerWidth) <= 1;
}

function screenCorners(inset: number): { left: Corner; right: Corner } | null {
  const curves = displayCurves();
  if (!curves) return null;
  const left = insetCorner(curves.left, inset);
  const right = insetCorner(curves.right, inset);
  if (!left && !right) return null;
  return { left: left ?? TIGHT_CORNER, right: right ?? TIGHT_CORNER };
}

function displayCurves(): { left: CornerCurve; right: CornerCurve } | null {
  if (displayCorners) {
    const { bottomLeft, bottomRight, continuous } = displayCorners;
    return { left: cornerCurve(bottomLeft, continuous), right: cornerCurve(bottomRight, continuous) };
  }
  if (!/\biPhone\b/.test(navigator.userAgent)) return null;
  const radii = iphoneProfiles().map(([, , , radius]) => radius);
  if (!radii.length) return null;
  // two models share one screen size, the rounder corner never pokes past the display
  const curve = cornerCurve(Math.max(...radii), true);
  return { left: curve, right: curve };
}

function cornerCurve(radius: number, continuous: boolean): CornerCurve {
  if (!continuous) return [radius, radius * (1 - ARC), radius * (1 - Math.SQRT1_2), radius * ARC * Math.SQRT1_2];
  const fitted = iphoneProfiles().find(([, , , known]) => Math.abs(known - radius) < 0.5);
  if (fitted) return fitted[4];
  const scale = radius / REFERENCE_RADIUS;
  const [extent, control, diagonal, tangent] = REFERENCE_CURVE;
  return [extent * scale, control * scale, diagonal * scale, tangent * scale];
}

function iphoneProfiles() {
  const short = Math.min(screen.width, screen.height);
  const long = Math.max(screen.width, screen.height);
  return IPHONE_CORNERS.filter(([width, height, dpr]) => width === short && height === long && dpr === devicePixelRatio);
}

function insetCorner(curve: CornerCurve, inset: number): Corner | null {
  const key = `${curve.join()}:${inset}`;
  if (!insetCorners.has(key)) insetCorners.set(key, offsetCorner(curve, inset));
  return insetCorners.get(key) ?? null;
}

function offsetCorner([extent, control, diagonal, tangent]: CornerCurve, inset: number): Corner | null {
  if (extent <= inset * 2) return null;
  const half: Cubic = [
    [0, extent],
    [0, control],
    [diagonal - tangent, diagonal + tangent],
    [diagonal, diagonal],
  ];
  const samples = Array.from({ length: SAMPLES + 1 }, (_, i) => offsetSample(half, i / SAMPLES, inset));
  const step = 1 / (3 * SAMPLES);
  const segments = samples.slice(1).map((end, i): Cubic => {
    const start = samples[i];
    return [
      start.point,
      [start.point[0] + start.velocity[0] * step, start.point[1] + start.velocity[1] * step],
      [end.point[0] - end.velocity[0] * step, end.point[1] - end.velocity[1] * step],
      end.point,
    ];
  });
  const swap = ([x, y]: Point): Point => [y, x];
  const mirrored = segments
    .slice()
    .reverse()
    .map(([a, b, c, d]): Cubic => [swap(d), swap(c), swap(b), swap(a)]);
  return { extent: extent - inset, segments: [...segments, ...mirrored] };
}

function offsetSample(curve: Cubic, t: number, inset: number): { point: Point; velocity: Point } {
  const u = 1 - t;
  const [p0, p1, p2, p3] = curve;
  const at = (axis: 0 | 1) => u * u * u * p0[axis] + 3 * u * u * t * p1[axis] + 3 * u * t * t * p2[axis] + t * t * t * p3[axis];
  const speed = (axis: 0 | 1) => 3 * u * u * (p1[axis] - p0[axis]) + 6 * u * t * (p2[axis] - p1[axis]) + 3 * t * t * (p3[axis] - p2[axis]);
  const bend = (axis: 0 | 1) => 6 * u * (p2[axis] - 2 * p1[axis] + p0[axis]) + 6 * t * (p3[axis] - 2 * p2[axis] + p1[axis]);
  const velocity: Point = [speed(0), speed(1)];
  const acceleration: Point = [bend(0), bend(1)];
  const length = Math.hypot(velocity[0], velocity[1]);
  const normal: Point = [-velocity[1] / length, velocity[0] / length];
  const stretch = (velocity[0] * acceleration[0] + velocity[1] * acceleration[1]) / (length * length);
  const turn: Point = [-acceleration[1] / length - normal[0] * stretch, acceleration[0] / length - normal[1] * stretch];
  // parallel curve inside the display edge, moved to the sheet's own corner
  return {
    point: [at(0) + inset * normal[0] - inset, at(1) + inset * normal[1] - inset],
    velocity: [velocity[0] + inset * turn[0], velocity[1] + inset * turn[1]],
  };
}

function corner(shape: Corner, scale: number, place: Place, reverse: boolean): string[] {
  const segments = reverse
    ? shape.segments
        .slice()
        .reverse()
        .map(([a, b, c, d]): Cubic => [d, c, b, a])
    : shape.segments;
  const point = ([x, y]: Point) => {
    const [px, py] = place(x * scale, y * scale);
    return `${round(px)} ${round(py)}`;
  };
  return segments.map(([, c1, c2, end]) => `C${point(c1)} ${point(c2)} ${point(end)}`);
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}
