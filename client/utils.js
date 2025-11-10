// Helper utilities: uuid, decimation (RDP), smoothing, throttling, color generation.

window.Utils = (function () {
  function uuidv4() {
    if (crypto && crypto.randomUUID) return crypto.randomUUID();
    // Fallback RFC4122 version 4
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
      const r = (Math.random() * 16) | 0,
        v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }

  // Ramer–Douglas–Peucker
  function rdp(points, epsilon) {
    if (!points || points.length < 3) return points || [];
    const dmax = (pts, start, end) => {
      const [x1, y1] = pts[start];
      const [x2, y2] = pts[end];
      let idx = -1;
      let maxDist = 0;
      for (let i = start + 1; i < end; i++) {
        const [x0, y0] = pts[i];
        const num = Math.abs((y2 - y1) * x0 - (x2 - x1) * y0 + x2 * y1 - y2 * x1);
        const den = Math.sqrt((y2 - y1) ** 2 + (x2 - x1) ** 2) || 1;
        const d = num / den;
        if (d > maxDist) {
          idx = i;
          maxDist = d;
        }
      }
      return { idx, maxDist };
    };
    function simplify(pts, start, end, eps, out) {
      const { idx, maxDist } = dmax(pts, start, end);
      if (maxDist > eps) {
        simplify(pts, start, idx, eps, out);
        simplify(pts, idx, end, eps, out);
      } else {
        out.push(pts[start]);
        out.push(pts[end]);
      }
    }
    const result = [];
    simplify(points, 0, points.length - 1, epsilon, result);
    // remove duplicates
    return result.filter((p, i) => i === 0 || p[0] !== result[i - 1][0] || p[1] !== result[i - 1][1]);
  }

  // Simple Catmull-Rom smoothing returning interpolated points
  function smooth(points, alpha = 0.5, resolution = 8) {
    if (!points || points.length < 3) return points || [];
    const out = [];
    for (let i = -1; i < points.length - 2; i++) {
      const p0 = points[Math.max(i, 0)];
      const p1 = points[i + 1];
      const p2 = points[i + 2];
      const p3 = points[Math.min(i + 3, points.length - 1)];
      for (let t = 0; t <= 1; t += 1 / resolution) {
        const t2 = t * t;
        const t3 = t2 * t;
        const x = 0.5 * (
          (2 * p1[0]) +
          (-p0[0] + p2[0]) * t +
          (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
          (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3
        );
        const y = 0.5 * (
          (2 * p1[1]) +
          (-p0[1] + p2[1]) * t +
          (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
          (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3
        );
        out.push([x, y, p1[2]]);
      }
    }
    return out;
  }

  function throttle(fn, wait) {
    let last = 0;
    let timeout = null;
    let savedArgs = null;
    return function (...args) {
      const now = Date.now();
      savedArgs = args;
      if (now - last >= wait) {
        last = now;
        fn.apply(this, savedArgs);
        savedArgs = null;
      } else if (!timeout) {
        timeout = setTimeout(() => {
          last = Date.now();
          fn.apply(this, savedArgs);
          savedArgs = null;
          timeout = null;
        }, wait - (now - last));
      }
    };
  }

  // Distinct color generator using golden angle in HSL
  function colorForIndex(i) {
    const golden = 137.508;
    const hue = (i * golden) % 360;
    return hslToHex(hue, 65, 55);
  }
  function hslToHex(h, s, l) {
    s /= 100; l /= 100;
    const c = (1 - Math.abs(2 * l - 1)) * s;
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    const m = l - c / 2;
    let r = 0, g = 0, b = 0;
    if (0 <= h && h < 60) { r = c; g = x; b = 0; }
    else if (60 <= h && h < 120) { r = x; g = c; b = 0; }
    else if (120 <= h && h < 180) { r = 0; g = c; b = x; }
    else if (180 <= h && h < 240) { r = 0; g = x; b = c; }
    else if (240 <= h && h < 300) { r = x; g = 0; b = c; }
    else { r = c; g = 0; b = x; }
    r = Math.round((r + m) * 255);
    g = Math.round((g + m) * 255);
    b = Math.round((b + m) * 255);
    return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
  }

  // Coordinate normalization helpers
  function toNorm(x, y, w, h) { return [x / w, y / h]; }
  function fromNorm(nx, ny, w, h) { return [nx * w, ny * h]; }

  return { uuidv4, rdp, smooth, throttle, colorForIndex, toNorm, fromNorm };
})();