function makeVisionClient(workerFactory = () => new Worker(new URL('./s4VisionWorker.js', import.meta.url), { type: 'module' })) {
  let worker = null,
    id = 0,
    inflight = null,
    closed = false;
  function getWorker() {
    if (closed) throw Error('Focus cancelled');
    if (!worker) {
      worker = workerFactory();
      worker.onmessage = (e) => {
        if (!inflight || e.data.id !== inflight.id) return;
        const p = inflight;
        inflight = null;
        clearTimeout(p.timer);
        if (e.data.error) p.reject(Error('Visual locator unavailable'));
        else p.resolve(e.data);
      };
      worker.onerror = () => {
        if (inflight) {
          const p = inflight;
          inflight = null;
          clearTimeout(p.timer);
          p.reject(Error('Visual locator could not start'));
        }
        worker?.terminate();
        worker = null;
      };
    }
    return worker;
  }
  function send(data, transfer = [], timeout = 10000) {
    if (inflight) return Promise.reject(Error('Visual locator busy'));
    try {
      const w = getWorker(),
        n = ++id;
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          inflight = null;
          worker?.terminate();
          worker = null;
          reject(Error('Visual locator timed out'));
        }, timeout);
        inflight = { id: n, resolve, reject, timer };
        try {
          w.postMessage({ id: n, ...data }, transfer);
        } catch (e) {
          clearTimeout(timer);
          inflight = null;
          reject(e);
        }
      });
    } catch (e) {
      return Promise.reject(e);
    }
  }
  let warmed;
  function warm() {
    return (warmed ??= send({})
      .then(() => true)
      .catch((e) => {
        warmed = null;
        throw e;
      }));
  }
  async function locate(box) {
    await warm();
    const frame = captureS4Frame(box);
    if (!frame) return null;
    return (await send({ gray: frame.buffer, w: 800, h: 900 }, [frame.buffer], 3500)).result ?? null;
  }
  function dispose() {
    closed = true;
    worker?.terminate();
    worker = null;
    if (inflight) {
      clearTimeout(inflight.timer);
      inflight.reject(Error('Focus cancelled'));
      inflight = null;
    }
  }
  return { warm, locate, dispose };
}
function s4MediaGeometry(box) {
  const player = box?.querySelector('[data-player-id]') || box;
  if (!player) return null;
  const candidates = [...(player.matches?.('video,canvas') ? [player] : []), ...player.querySelectorAll('video,canvas')];
  let best = null;
  for (const m of candidates) {
    const video = m.tagName === 'VIDEO',
      w = video ? m.videoWidth : m.width,
      h = video ? m.videoHeight : m.height;
    const rect = m.getBoundingClientRect(),
      css = getComputedStyle(m);
    if (
      w <= 0 ||
      h <= 0 ||
      rect.width <= 0 ||
      rect.height <= 0 ||
      Math.abs(w / h - 8 / 9) >= 0.045 ||
      (video && m.readyState < 2) ||
      css.display === 'none' ||
      css.visibility === 'hidden' ||
      css.opacity === '0'
    )
      continue;
    let width = rect.width,
      height = rect.height,
      left = rect.left,
      top = rect.top;
    // Canvas/video can be fitted by the player or by CSS. Refuse a non-central
    // crop instead of turning toward a point based on the wrong image geometry.
    if (css.objectFit === 'contain' || css.objectFit === 'cover' || css.objectFit === 'scale-down') {
      const scale = css.objectFit === 'cover' ? Math.max(width / w, height / h) : Math.min(width / w, height / h, css.objectFit === 'scale-down' ? 1 : Infinity);
      const dw = w * scale,
        dh = h * scale;
      if (dw > width * 1.025 || dh > height * 1.025) continue;
      const pos = (css.objectPosition || '50% 50%').trim().split(/ +/);
      const offsets = pos.map((v) =>
        v === 'center' ? 50 : v === 'left' || v === 'top' ? 0 : v === 'right' || v === 'bottom' ? 100 : /^[0-9.]+%$/.test(v) ? parseFloat(v) : NaN,
      );
      if (offsets.length !== 2 || offsets.some((v) => !Number.isFinite(v))) continue;
      left += ((width - dw) * offsets[0]) / 100;
      top += ((height - dh) * offsets[1]) / 100;
      width = dw;
      height = dh;
    } else if (css.objectFit === 'none') continue;
    const size = width * height;
    if (!best || size > best.width * best.height) best = { element: m, left, top, width, height };
  }
  return best;
}
function captureS4Frame(box) {
  const geometry = s4MediaGeometry(box);
  if (!geometry) return null;
  const e = geometry.element;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 800;
    canvas.height = 900;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(e, 0, 0, 800, 900);
    const rgba = ctx.getImageData(0, 0, 800, 900).data,
      gray = new Uint8Array(800 * 900);
    for (let i = 0; i < gray.length; i++) gray[i] = (77 * rgba[i * 4] + 150 * rgba[i * 4 + 1] + 29 * rgba[i * 4 + 2]) >> 8;
    return gray;
  } catch {
    return null;
  }
}

export { makeVisionClient, s4MediaGeometry };
