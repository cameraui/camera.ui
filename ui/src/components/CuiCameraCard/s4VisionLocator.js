// Locate the movable optical axis in the fixed half of one synchronized frame.
// No storage, network or hardware access. OpenCV runs only in the aim worker.
function project(h, x, y) {
  const d = h[6] * x + h[7] * y + h[8];
  if (!Number.isFinite(d) || Math.abs(d) < 1e-8) return null;
  const u = (h[0] * x + h[1] * y + h[2]) / d,
    v = (h[3] * x + h[4] * y + h[5]) / d;
  return Number.isFinite(u) && Number.isFinite(v) ? [u, v] : null;
}
function cross(a, b, c) {
  return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
}
function hull(points) {
  const p = points.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return [];
  let lo = [],
    hi = [];
  for (const q of p) {
    while (lo.length > 1 && cross(lo.at(-2), lo.at(-1), q) <= 0) lo.pop();
    lo.push(q);
  }
  for (const q of p.slice().reverse()) {
    while (hi.length > 1 && cross(hi.at(-2), hi.at(-1), q) <= 0) hi.pop();
    hi.push(q);
  }
  return lo.slice(0, -1).concat(hi.slice(0, -1));
}
function area(p) {
  return (
    Math.abs(
      p.reduce((a, q, i) => {
        const r = p[(i + 1) % p.length];
        return a + q[0] * r[1] - q[1] * r[0];
      }, 0),
    ) / 2
  );
}
function median(a) {
  if (!a.length) return Infinity;
  a.sort((x, y) => x - y);
  return a[a.length >> 1];
}
function locate(cv, gray, w, h) {
  if (!(gray instanceof Uint8Array) || w !== 800 || h !== 900 || gray.length !== w * h) return null;
  const half = h / 2,
    owned = [],
    mem = (x) => (owned.push(x), x);
  try {
    const stack = mem(cv.matFromArray(h, w, cv.CV_8UC1, gray));
    const fixed = mem(stack.roi(new cv.Rect(0, 0, w, half)));
    const ptz = mem(stack.roi(new cv.Rect(0, half, w, half)));
    const mask = mem(cv.Mat.ones(half, w, cv.CV_8UC1));
    mask.data.fill(255);
    // Avoid timestamps, OSD text and dark cropped borders.
    for (let y = 0; y < Math.round(0.1 * half); y++) mask.data.fill(0, y * w, y * w + Math.round(0.42 * w));
    mask.data.fill(0, Math.round(0.92 * half) * w);
    const orb = mem(new cv.ORB(3000, 1.2, 10, 15, 0, 2, cv.ORB_HARRIS_SCORE, 31, 7));
    const a = mem(new cv.KeyPointVector()),
      b = mem(new cv.KeyPointVector()),
      da = mem(new cv.Mat()),
      db = mem(new cv.Mat());
    orb.detectAndCompute(ptz, mask, a, da);
    orb.detectAndCompute(fixed, mask, b, db);
    if (a.size() < 60 || b.size() < 60 || da.empty() || db.empty()) return null;
    const matcher = mem(new cv.BFMatcher(cv.NORM_HAMMING, false)),
      knn = mem(new cv.DMatchVectorVector());
    matcher.knnMatch(da, db, knn, 2);
    const src = [],
      dst = [],
      used = new Map();
    for (let i = 0; i < knn.size(); i++) {
      const pair = knn.get(i);
      try {
        if (pair.size() < 2) continue;
        const m = pair.get(0),
          n = pair.get(1);
        if (m.distance >= 0.77 * n.distance || m.distance > 70) continue;
        // Keep only one source feature per destination, selecting closest.
        const old = used.get(m.trainIdx);
        if (!old || m.distance < old.distance) used.set(m.trainIdx, { queryIdx: m.queryIdx, trainIdx: m.trainIdx, distance: m.distance });
      } finally {
        pair.delete();
      }
    }
    for (const m of used.values()) {
      const p = a.get(m.queryIdx).pt,
        q = b.get(m.trainIdx).pt;
      src.push([p.x, p.y]);
      dst.push([q.x, q.y]);
    }
    if (src.length < 30) return null;
    const am = mem(cv.matFromArray(src.length, 1, cv.CV_32FC2, src.flat())),
      bm = mem(cv.matFromArray(dst.length, 1, cv.CV_32FC2, dst.flat()));
    const inliers = mem(new cv.Mat()),
      H = mem(cv.findHomography(am, bm, cv.RANSAC, 3.5, inliers, 3000, 0.995));
    if (H.empty() || H.rows !== 3 || H.cols !== 3) return null;
    const hh = Array.from(H.data64F),
      s = [],
      t = [],
      errs = [];
    if (hh.length !== 9 || hh.some((x) => !Number.isFinite(x))) return null;
    for (let i = 0; i < src.length; i++)
      if (inliers.data[i]) {
        const q = project(hh, ...src[i]);
        if (!q) continue;
        s.push(src[i]);
        t.push(dst[i]);
        errs.push(Math.hypot(q[0] - dst[i][0], q[1] - dst[i][1]));
      }
    const spread = area(hull(s)) / (w * half),
      fixedSpread = area(hull(t)) / (w * half);
    if (s.length < 25 || s.length / src.length < 0.28 || spread < 0.06 || fixedSpread < 0.01 || median(errs) > 2.8) return null;
    const center = project(hh, w / 2, half / 2),
      right = project(hh, w * 0.55, half / 2),
      down = project(hh, w / 2, half * 0.55);
    if (!center || !right || !down) return null;
    // Reject flips, folds and extreme extrapolation (different scene, poor fit).
    const jx = [(right[0] - center[0]) / (w * 0.05), (right[1] - center[1]) / (w * 0.05)];
    const jy = [(down[0] - center[0]) / (half * 0.05), (down[1] - center[1]) / (half * 0.05)];
    const det = jx[0] * jy[1] - jx[1] * jy[0],
      sx = Math.hypot(...jx),
      sy = Math.hypot(...jy);
    if (
      det <= 0 ||
      sx < 0.12 ||
      sx > 2.4 ||
      sy < 0.12 ||
      sy > 2.4 ||
      Math.abs(jx[1]) > Math.abs(jx[0]) * 0.75 ||
      Math.abs(jy[0]) > Math.abs(jy[1]) * 0.75 ||
      jx[0] <= 0 ||
      jy[1] <= 0
    )
      return null;
    // A verified centre just outside the fixed field can still be steered back.
    if (center[0] < -w * 0.13 || center[0] > w * 1.13 || center[1] < -half * 0.13 || center[1] > half * 1.13) return null;
    // A side-looking PTZ can overlap just one side of the fixed lens.
    // Permit a bounded extrapolation only if independent fits agree.
    const xs = s.map((q) => q[0]),
      ys = s.map((q) => q[1]);
    const xlo = Math.min(...xs),
      xhi = Math.max(...xs),
      ylo = Math.min(...ys),
      yhi = Math.max(...ys);
    if (xhi - xlo < w * 0.17 || yhi - ylo < half * 0.2 || Math.max(0, xlo - w / 2, w / 2 - xhi) > w * 0.29 || Math.max(0, ylo - half / 2, half / 2 - yhi) > half * 0.22)
      return null;
    const outside = center[0] < 0 || center[0] > w || center[1] < 0 || center[1] > half;
    if (outside && (s.length < 38 || s.length / src.length < 0.4 || fixedSpread < 0.016)) return null;
    for (let skip = 0; skip < 3; skip++) {
      const sa = [],
        ta = [];
      for (let i = 0; i < s.length; i++)
        if (i % 3 !== skip) {
          sa.push(...s[i]);
          ta.push(...t[i]);
        }
      const ma = mem(cv.matFromArray(sa.length / 2, 1, cv.CV_32FC2, sa)),
        mb = mem(cv.matFromArray(ta.length / 2, 1, cv.CV_32FC2, ta));
      const alt = mem(cv.findHomography(ma, mb, 0));
      if (alt.empty()) return null;
      const q = project(Array.from(alt.data64F), w / 2, half / 2);
      if (!q || Math.abs(q[0] - center[0]) > w * 0.055 || Math.abs(q[1] - center[1]) > half * 0.08) return null;
    }
    return { x: center[0] / w, y: center[1] / half, inliers: s.length, ratio: s.length / src.length, spread, scaleX: sx, scaleY: sy };
  } catch {
    return null;
  } finally {
    for (const a of owned.reverse())
      try {
        a.delete();
      } catch {}
  }
}
export { locate };
