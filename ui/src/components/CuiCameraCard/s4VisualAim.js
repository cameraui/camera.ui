// One bounded proportional movement at a time; every subsequent move is
// conditioned on live image progress. Native diagonal command not verified.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const close = (p, q, x = 0.032, y = 0.046) => Math.abs(p.x - q.x) <= x && Math.abs(p.y - q.y) <= y;
const distance = (p, q) => Math.hypot(p.x - q.x, (p.y - q.y) * 0.5625);
const valid = (p) => p && Number.isFinite(p.x) && Number.isFinite(p.y) && p.x >= -0.13 && p.x <= 1.13 && p.y >= -0.13 && p.y <= 1.13;
const targetValid = (p) => valid(p) && p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1;
const avg = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const clamp = (v, l, h) => Math.min(h, Math.max(l, v));
function direction(p, t) {
  const x = t.x - p.x,
    y = t.y - p.y;
  if (Math.abs(x) <= 0.037 && Math.abs(y) <= 0.062) return null;
  return Math.abs(x) > 0.037 && (Math.abs(y) <= 0.062 || Math.abs(x) >= Math.abs(y) * 0.5625) ? (x > 0 ? 'right' : 'left') : y > 0 ? 'down' : 'up';
}
function signedDelta(a, b, d) {
  return d === 'right' ? b.x - a.x : d === 'left' ? a.x - b.x : d === 'down' ? b.y - a.y : a.y - b.y;
}
const opposite = (a, b) => (a === 'left' && b === 'right') || (a === 'right' && b === 'left') || (a === 'up' && b === 'down') || (a === 'down' && b === 'up');
async function aim(opts) {
  const { target, locate, move, active, reacquire, report = () => {}, marker = () => {}, wait = sleep, now = () => performance.now() } = opts;
  const finish = (outcome, moves, position) => ({ outcome, moves, position });
  if (!targetValid(target) || !active()) return finish('cancelled', 0);
  let moves = 0,
    widened = false,
    reversed = false;
  const started = now(),
    within = () => active() && now() - started < 24000;
  const gain = { horizontal: null, vertical: null };
  async function position() {
    let a = await locate(),
      b = await locate();
    if (valid(a) && valid(b) && close(a, b, 0.055, 0.075)) return avg(a, b);
    if (!within()) return null;
    // One additional frame tolerates a transitional/blurred keyframe.
    const c = await locate();
    if (valid(b) && valid(c) && close(b, c, 0.055, 0.075)) return avg(b, c);
    if (valid(a) && valid(c) && close(a, c, 0.055, 0.075)) return avg(a, c);
    return null;
  }
  async function widen() {
    if (widened || !reacquire || !within()) return null;
    widened = true;
    report('widening');
    await reacquire();
    await wait(600);
    for (let i = 0; i < 2 && within(); i++) {
      const p = await position();
      if (p) return p;
    }
    return null;
  }
  report('locating');
  let p = await position();
  if (!p && within()) p = await widen();
  if (!within()) return finish('cancelled', 0);
  if (!p) return finish('no-match', 0);
  marker(p);
  const lastDir = { horizontal: null, vertical: null };
  while (within() && moves < 7) {
    const d = direction(p, target);
    if (!d) return finish('focused', moves, p);
    const axis = d === 'left' || d === 'right' ? 'horizontal' : 'vertical';
    const delta = axis === 'horizontal' ? Math.abs(target.x - p.x) : Math.abs(target.y - p.y);
    // SDK rotate(direction, zoom) defines 1 as its ordinary step. First
    // motion is no larger than stock; adapt from actually measured movement.
    // A single smaller correction after an observed overshoot is permitted.
    const correction = lastDir[axis] && opposite(lastDir[axis], d);
    if (correction && reversed) return finish('overshoot', moves, p);
    if (correction) reversed = true;
    const step = gain[axis] === null ? clamp(delta / (axis === 'horizontal' ? 0.1 : 0.15), 0.45, 1) : clamp((delta / gain[axis]) * 0.82, 0.35, 1.25);
    report('moving');
    if (!within()) return finish('cancelled', moves, p);
    await move(d, correction ? Math.min(step, 0.65) : step);
    moves++;
    if (!within()) return finish('cancelled', moves, p);
    report('checking');
    await wait(220);
    const before = now(),
      oldDist = distance(p, target);
    let candidate = null,
      settled = null,
      unexpected = false,
      sawValid = false;
    while (within() && now() - before < 2900) {
      const q = await locate();
      if (!within()) return finish('cancelled', moves, p);
      if (!valid(q)) {
        candidate = null;
        await wait(100);
        continue;
      }
      sawValid = true;
      const shift = signedDelta(p, q, d),
        improved = oldDist - distance(q, target);
      if (distance(p, q) > 0.29 || shift < -0.04) {
        unexpected = true;
        break;
      }
      const minShift = axis === 'horizontal' ? 0.014 : 0.022;
      if (shift >= minShift && (improved >= 0.005 || opposite(direction(q, target), d))) {
        if (candidate && close(candidate, q, 0.026, 0.042)) {
          settled = avg(candidate, q);
          break;
        }
        candidate = q;
      } else candidate = null;
      await wait(65);
    }
    if (!settled) {
      // Only a new optical registration may authorize any subsequent
      // movement. Auto widen does not pan/tilt and can occur once per aim.
      if (!unexpected && !sawValid && within()) {
        const recovered = await widen();
        if (recovered && within()) {
          p = recovered;
          marker(p);
          lastDir.horizontal = lastDir.vertical = null;
          gain.horizontal = gain.vertical = null;
          continue;
        }
      }
      return finish(unexpected ? 'unexpected' : 'unverified', moves, p);
    }
    const actual = signedDelta(p, settled, d);
    const dispatched = correction ? Math.min(step, 0.65) : step;
    if (actual > 0.014 && actual < 0.29) gain[axis] = clamp(actual / dispatched, 0.035, 0.26);
    // A known, registered overshoot gets one smaller correction, not a blind return.
    p = settled;
    marker(p);
    lastDir[axis] = d;
    if (!direction(p, target)) return finish('focused', moves, p);
  }
  return finish(active() ? 'limit' : 'cancelled', moves, p);
}
export { aim, direction, distance };
