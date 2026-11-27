/* 픽셀 펫 – 도트 스프라이트 엔진
   몬스터는 도형(타원·다각형·사각형)으로 부위를 그린 뒤
   자동으로 테두리·명암·하이라이트·컬러 외곽선을 입혀 32×32 도트로 만듭니다.
   모든 몬스터는 오른쪽을 바라보도록 그립니다. */
(function () {
  'use strict';

  /* ---------- 색 도구 ---------- */
  function hexToRgb(h) { h = h.replace('#', ''); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)); }
  function rgbToHex(r, g, b) { return '#' + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join(''); }
  function mix(a, b, t) { const A = hexToRgb(a), B = hexToRgb(b); return rgbToHex(...A.map((v, i) => v + (B[i] - v) * t)); }
  function lum(h) { const [r, g, b] = hexToRgb(h); return 0.299 * r + 0.587 * g + 0.114 * b; }
  const lighten = (c, t) => mix(c, '#fffbe8', t);
  const darken = (c, t) => mix(c, '#1a1030', t);
  function hueShift(hex, deg) {
    let [r, g, b] = hexToRgb(hex).map(v => v / 255);
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    let h = 0, s = 0; const l = (mx + mn) / 2;
    if (mx !== mn) {
      const d = mx - mn; s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
      h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h /= 6;
    }
    h = ((h * 360 + deg) % 360 + 360) % 360 / 360;
    const f = (p, q, t) => { if (t < 0) t += 1; if (t > 1) t -= 1; if (t < 1 / 6) return p + (q - p) * 6 * t; if (t < 1 / 2) return q; if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6; return p; };
    if (s === 0) { r = g = b = l; } else { const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q; r = f(p, q, h + 1 / 3); g = f(p, q, h); b = f(p, q, h - 1 / 3); }
    return rgbToHex(r * 255, g * 255, b * 255);
  }

  /* 특수 색: 명암을 넣지 않는 눈·볼 등 */
  const SPECIAL = { K: '#1b1426', W: '#ffffff', R: '#ff3d5e', Y: '#ffe14d', G: '#6effc1', P: '#ff9eb5', B: '#5ec8ff' };

  /* ---------- 도형 판정 ---------- */
  function hit(s, x, y) {
    switch (s[0]) {
      case 'e': {
        const [, cx, cy, rx, ry, rot = 0] = s;
        let dx = x - cx, dy = y - cy;
        if (rot) { const c = Math.cos(-rot), si = Math.sin(-rot); const nx = dx * c - dy * si, ny = dx * si + dy * c; dx = nx; dy = ny; }
        return (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry) <= 1;
      }
      case 'c': { const [, cx, cy, r] = s; return (x - cx) ** 2 + (y - cy) ** 2 <= r * r; }
      case 'r': { const [, rx, ry, w, h] = s; return x >= rx && x < rx + w && y >= ry && y < ry + h; }
      case 'p': {
        const pts = s[1]; let inside = false;
        for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
          const [xi, yi] = pts[i], [xj, yj] = pts[j];
          if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
        }
        return inside;
      }
    }
    return false;
  }
  const E = (cx, cy, rx, ry, rot) => ['e', cx, cy, rx, ry, rot || 0];
  const C = (cx, cy, r) => ['c', cx, cy, r];
  const Rc = (x, y, w, h) => ['r', x, y, w, h];
  const P = (...pts) => ['p', pts];
  const mirror = (pts, cx) => pts.map(([x, y]) => [2 * cx - x, y]);

  function makeApi(grid, N) {
    const api = {
      N,
      part(key, shapes, opts) {
        const edge = !(opts && opts.edge === false) && key !== null;
        if (!Array.isArray(shapes[0])) shapes = [shapes];
        const set = new Set();
        for (const s of shapes) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (hit(s, x + 0.5, y + 0.5)) set.add(y * N + x);
        for (const i of set) grid[i] = key;
        if (edge) for (const i of set) {
          const x = i % N, y = (i / N) | 0;
          if (x === 0 || y === 0 || x === N - 1 || y === N - 1 || !set.has(i - 1) || !set.has(i + 1) || !set.has(i - N) || !set.has(i + N)) grid[i] = 'line';
        }
      },
      px(x, y, key) { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < N && y < N) grid[y * N + x] = key; },
      pxs(list, key) { for (const [x, y] of list) api.px(x, y, key); },
      line(x0, y0, x1, y1, key) {
        x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
        const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1; let err = dx + dy;
        for (;;) { api.px(x0, y0, key); if (x0 === x1 && y0 === y1) break; const e2 = 2 * err; if (e2 >= dy) { err += dy; x0 += sx; } if (e2 <= dx) { err += dx; y0 += sy; } }
      },
      // 눈: 2×3 (반짝이 1칸)
      eye(x, y) { api.pxs([[x + 1, y], [x, y + 1], [x + 1, y + 1], [x, y + 2], [x + 1, y + 2]], 'K'); api.px(x, y, 'W'); },
      // 작은 눈: 2×2
      eyeS(x, y) { api.pxs([[x + 1, y], [x, y + 1], [x + 1, y + 1]], 'K'); api.px(x, y, 'W'); },
      // 색 눈: 홍채 색 + 동공
      eyeC(x, y, c) { api.pxs([[x, y], [x + 1, y], [x, y + 1]], c); api.px(x + 1, y + 1, 'K'); },
      get(x, y) { return (x < 0 || y < 0 || x >= N || y >= N) ? null : grid[y * N + x]; },
    };
    return api;
  }

  /* ---------- 렌더링: 명암 + 컬러 외곽선 ---------- */
  function render(spec, frame, opts) {
    const N = spec.size || 32;
    const grid = new Array(N * N).fill(null);
    spec.draw(makeApi(grid, N), frame || 0);
    let pal = Object.assign({}, spec.pal);
    if (opts && opts.hue) for (const k in pal) pal[k] = hueShift(pal[k], opts.hue);
    const key = (x, y) => (x < 0 || y < 0 || x >= N || y >= N) ? null : grid[y * N + x];
    const isPart = (k) => k && k !== 'line' && !SPECIAL[k];
    const out = new Array(N * N).fill(null);
    const darkestNeighbor = (x, y) => {
      let best = null;
      for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
        const k = key(x + dx, y + dy);
        if (isPart(k) && pal[k] && (best === null || lum(pal[k]) < lum(best))) best = pal[k];
      }
      return best;
    };
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const k = grid[y * N + x];
      if (!k) continue;
      if (SPECIAL[k]) { out[y * N + x] = SPECIAL[k]; continue; }
      if (k === 'line') { const b = darkestNeighbor(x, y); out[y * N + x] = b ? darken(b, 0.62) : '#241a33'; continue; }
      const base = pal[k] || '#ff00ff';
      let c = base;
      const up = key(x, y - 1), dn = key(x, y + 1), dn2 = key(x, y + 2), lf = key(x - 1, y), rt = key(x + 1, y);
      if (up !== k && lf !== k) c = lighten(base, 0.38);
      else if (up !== k) c = lighten(base, 0.2);
      else if (dn !== k) c = darken(base, 0.26);
      else if (dn2 !== k) c = darken(base, 0.12);
      else if (rt !== k) c = darken(base, 0.1);
      out[y * N + x] = c;
    }
    // 바깥 외곽선 (테두리 없이 그린 부위용)
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      if (grid[y * N + x]) continue;
      let nb = null;
      for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) { const k = key(x + dx, y + dy); if (isPart(k)) { nb = k; break; } }
      if (nb) out[y * N + x] = darken(pal[nb], 0.62);
    }
    const cv = document.createElement('canvas'); cv.width = N; cv.height = N;
    const g = cv.getContext('2d');
    const img = g.createImageData(N, N);
    for (let i = 0; i < N * N; i++) {
      if (!out[i]) continue;
      const [r, gg, b] = hexToRgb(out[i]);
      img.data[i * 4] = r; img.data[i * 4 + 1] = gg; img.data[i * 4 + 2] = b; img.data[i * 4 + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    return cv;
  }

  /* ---------- 공용 몸체 ---------- */
  function dragonBody(a, f, o) {
    // 날개 (뒤)
    const flap = f ? 2 : 0;
    a.part('wing', P([12, 15], [5, 1 + flap], [7, 7 + flap], [1, 8 + flap], [6, 12 + flap], [2, 16 + flap], [10, 19]));
    a.part('membrane', P([11, 15], [6, 5 + flap], [7, 9 + flap], [4, 10 + flap], [7, 13 + flap], [5, 15 + flap], [10, 17]), { edge: false });
    if (o.bigWings) {
      a.part('wing', P([14, 13], [10, -1 + flap], [13, 4 + flap], [16, 1 + flap], [17, 12]));
    }
    // 꼬리
    a.part('body', P([10, 23], [2, 27], [1, 30], [5, 29], [12, 28]));
    a.part('horn', P([2, 27], [0, 23], [4, 26]));
    a.part('horn', P([6, 26], [5, 22], [8, 25]));
    if (o.backFlame) { a.part('flame', P([18, 9], [14, 10 - f], [16, 12], [12, 15 - f], [15, 16], [12, 19], [16, 18])); }
    // 뒷다리
    a.part('body', [E(11, 27, 3.5, 3.5)]);
    a.part('horn', [E(11, 30.2, 3.5, 1.2)]);
    // 몸통 + 목 + 머리
    a.part('body', [E(15, 21, 7, 7), E(20, 13, 4, 5.5), E(23, 9, 6, 4.5), E(28, 10.5, 3.5, 2.8)]);
    a.part('belly', [E(17, 22.5, 4, 5.2), E(21, 15, 2, 3)]);
    // 앞다리, 팔
    a.part('body', [E(20, 27, 3.5, 3.5)]);
    a.part('horn', [E(21, 30.2, 3.5, 1.2)]);
    a.part('body', [E(23, 20, 2, 3.6, -0.6)]);
    // 뿔
    a.part('horn', P([19, 7], [15, 1], [21, 5]));
    a.part('horn', P([22, 5], [21, 0], [24, 5]));
    if (o.crown) { a.part('halo', P([17, 6], [17, 2], [19, 4], [20, 1], [21, 4], [23, 1], [23, 5])); }
    a.eyeC(23, 8, 'Y');
    a.line(26, 12, 30, 12, 'K');
    a.px(29, 9, 'K');
  }

  function bearBody(a, f, o) {
    if (o.cape) a.part('cape', P([9, 14], [28, 14], [31, 30], [6, 30]));
    a.part('body', [E(15, 6, 3, 3), E(24, 6, 3, 3)]);
    a.part('ear', [E(15, 6.3, 1.4, 1.4), E(24, 6.3, 1.4, 1.4)], { edge: false });
    a.part('body', [E(13, 29, 3.5, 2.2), E(23, 29, 3.5, 2.2)]);
    a.part('body', [E(18, 22, 9, 8)]);
    a.part('belly', [E(19, 24, 5.5, 5)]);
    a.part('body', [E(19, 12, 7.5, 6.5)]);
    a.part('belly', [E(22, 14.5, 3.5, 2.5)]);
    a.pxs([[23, 13], [24, 13]], 'K');
    a.px(23, 16, 'K');
    a.part('body', [E(9.5, 21, 2.6, 5, 0.35)]);
    a.part('body', [E(27.5, 21, 2.6, 5, -0.35)]);
    a.part('cloud', [E(12, 18, 3, 2.4), E(16.5, 19, 3.5, 2.5), E(21.5, 19, 3.5, 2.5), E(26, 18, 3, 2.4)]);
    a.eye(16, 9); a.eye(21, 9);
    a.px(14, 14, 'P'); a.px(26, 14, 'P');
    const d = f ? 1 : 0;
    if (o.storm) {
      a.part('storm', [E(5 + d, 6, 4, 2.5), E(9 + d, 4.5, 3.5, 2.5), E(2 + d, 7, 2.5, 2)]);
      a.part('bolt', P([6 + d, 8], [8 + d, 8], [6 + d, 11], [8 + d, 11], [4 + d, 16], [5 + d, 12], [3 + d, 12]));
      a.part('bolt', P([17, 22], [20, 22], [18, 25], [21, 25], [16, 30], [17, 26], [15, 26]));
    } else {
      a.part('cloud', [E(5 + d, 8, 3, 2), E(8 + d, 7, 2.5, 2)]);
    }
  }

  function batBody(a, f, o) {
    const up = f ? -2 : 0;
    const L = [[13, 16], [1, 7 + up], [2, 13 + up], [4, 12 + up], [4, 18 + up], [7, 16 + up], [8, 21 + up], [13, 21]];
    a.part('wing', P(...L));
    a.part('wing', P(...mirror(L, 16)));
    a.part('membrane', P([12, 17], [4, 10 + up], [5, 14 + up], [7, 13 + up], [8, 18 + up], [12, 19]), { edge: false });
    a.part('membrane', P(...mirror([[12, 17], [4, 10 + up], [5, 14 + up], [7, 13 + up], [8, 18 + up], [12, 19]], 16)), { edge: false });
    if (o.lance) {
      a.part('lance', P([27, 1], [29, 1], [29, 22], [27, 22]));
      a.part('armor', P([28, -2], [31, 6], [25, 6]));
    }
    a.part('body', [E(16, 20, 5.5, 6.5), E(16, 12, 5.5, 5), ...(o.ears ? [P([12, 10], [11, 3], [15, 8]), P([20, 10], [21, 3], [17, 8])] : [])]);
    a.part('body', [E(14, 26.5, 1.8, 1.6), E(18, 26.5, 1.8, 1.6)]);
    if (o.armor) {
      a.part('armor', P([11, 17], [21, 17], [20, 24], [16, 27], [12, 24]));
      a.part('armor', [E(11, 16, 2.5, 2), E(21, 16, 2.5, 2)]);
      a.part('trim', P([15, 19], [17, 19], [17, 23], [16, 24], [15, 23]), { edge: false });
    } else {
      a.part('belly', [E(16, 21.5, 3, 3.5)]);
    }
    if (o.moon) a.part('moon', P([13, 1], [16, 0], [14, 2.5], [15, 4.5], [19, 4], [16, 6.5], [13, 5]));
    if (o.helm) a.part('armor', P([10, 10], [16, 5], [22, 10], [21, 12], [11, 12]));
    a.eyeC(13, o.helm ? 12 : 11, o.eye); a.eyeC(17, o.helm ? 12 : 11, o.eye);
    if (o.fang) { a.px(15, 15, 'W'); a.px(17, 15, 'W'); }
  }

  function golemBody(a, f, o) {
    const s = f ? 1 : 0;
    a.part('dark', [Rc(10, 24, 5, 6), Rc(18, 24, 5, 6)]);
    a.part('body', [Rc(9, 29, 7, 2), Rc(17, 29, 7, 2)]);
    a.part('dark', [Rc(3, 13 + s, 5, 11), Rc(25, 13 + s, 5, 11)]);
    a.part('body', [Rc(8, 12, 17, 13)]);
    a.part('body', [Rc(11, 4, 11, 8)]);
    if (o.horns) { a.part('trim', P([11, 6], [8, 0], [13, 4])); a.part('trim', P([22, 6], [25, 0], [20, 4])); }
    a.part('dark', [Rc(13, 7, 7, 3)], { edge: false });
    a.pxs([[14, 8], [15, 8], [18, 8], [19, 8]], o.eye || 'G');
    a.part('body', [Rc(2, 22 + s, 7, 5), Rc(24, 22 + s, 7, 5)]);
    a.part('trim', [Rc(6, 11, 6, 4), Rc(21, 11, 6, 4)]);
    a.part('core', [C(16.5, 18, 2.6)]);
    a.px(16, 17, 'W');
    if (o.rust) a.pxs([[10, 21], [11, 21], [10, 22], [22, 14], [23, 15], [13, 5], [20, 23], [4, 18], [27, 16], [28, 17]], 'rust');
    if (o.blade) a.part('blade', P([31, 10], [29, 12], [27, 23], [29, 23]));
  }

  /* ---------- 몬스터 목록 ---------- */
  const S = {};
  const def = (id, o) => { S[id] = Object.assign({ id }, o); };

  def('egg', { name: '알', stage: 0, elem: 'normal',
    pal: { shell: '#f6ecd4', spot: '#e9a24f', band: '#7fb6e0' },
    draw(a) {
      a.part('shell', [E(16, 19.5, 8.5, 10.5)]);
      a.part('band', P([8, 19], [11, 17], [14, 20], [17, 17], [20, 20], [23, 17], [25, 19], [25, 21], [23, 19], [20, 22], [17, 19], [14, 22], [11, 19], [8, 21]), { edge: false });
      a.part('spot', [E(12.5, 13.5, 2, 1.8), E(19.5, 12, 1.6, 1.4), E(13, 25, 2, 1.5), E(20.5, 25.5, 1.6, 1.6)], { edge: false });
    } });

  def('drop', { name: '방울이', stage: 1, elem: 'water', hint: '알에서 태어난 아기',
    pal: { body: '#8fd3ff', tuft: '#4aa6e8' },
    draw(a, f) {
      a.part('tuft', P([15, 21], [16, 14], [18, 17], [20, 15], [19, 21]));
      a.part('body', [E(16.5, 25 + f * 0.5, 7.5, 6 - f * 0.5)]);
      a.eyeS(15, 23); a.eyeS(19, 23);
      a.px(18, 26, 'K');
      a.px(13, 26, 'P'); a.px(22, 26, 'P');
    } });

  def('malang', { name: '말랑이', stage: 2, elem: 'water', hint: '방울이가 자라면',
    pal: { body: '#7fe0bd', belly: '#e4fff2' },
    draw(a, f) {
      const sq = f * 0.6;
      a.part('body', [E(11, 29, 2.8, 1.7), E(21, 29, 2.8, 1.7)]);
      a.part('body', [E(16, 22 + sq, 9, 7.5 - sq), E(10, 14 + sq * 2, 2.5, 3.8, -0.35), E(22, 14 + sq * 2, 2.5, 3.8, 0.35)]);
      a.part('belly', [E(17.5, 25, 5, 3.5)]);
      a.eye(14, 19); a.eye(19, 19);
      a.pxs([[16, 23], [17, 24], [18, 23]], 'K');
      a.px(12, 23, 'P'); a.px(23, 23, 'P');
    } });

  def('kong', { name: '콩돌이', stage: 3, elem: 'leaf', hint: '유년기에 돌봄 실수 1회 이하',
    pal: { body: '#8fd16a', belly: '#f4f1c4', leaf: '#45ad3b', stem: '#3c7d2f' },
    draw(a, f) {
      a.part('body', P([9, 23], [2, 21], [3, 25], [10, 28]));
      a.part('body', [E(12, 29, 3, 1.8), E(20, 29, 3, 1.8)]);
      a.part('body', [E(16, 23, 8, 7), E(18, 14, 8, 7)]);
      a.part('belly', [E(18, 24, 5, 4.5)]);
      a.part('body', [E(23.5, 21, 2, 3, 0.5)]);
      a.part('stem', [Rc(18, 3, 1, 5)], { edge: false });
      a.part('leaf', [E(14.5, 4.5 + f * 0.5, 3.4, 1.7, -0.45), E(22, 4 + f * 0.5, 3.4, 1.7, 0.45)]);
      a.eye(17, 11); a.eye(22, 11);
      a.pxs([[20, 17], [21, 17]], 'K');
      a.px(15, 15, 'P'); a.px(25, 15, 'P');
    } });

  def('kkomul', { name: '꼬물이', stage: 3, elem: 'poison', hint: '유년기에 돌봄 실수 2회 이상',
    pal: { body: '#b48ef0', seg: '#8a62d6', spot: '#ffd36e' },
    draw(a, f) {
      const w = f ? 1 : 0;
      a.part('seg', [E(7, 29.5, 1.6, 1), E(12, 29.5, 1.6, 1), E(18, 29.5, 1.6, 1)]);
      a.part('body', [E(6.5 - w, 26, 4, 3.5)]);
      a.part('body', [E(12, 25, 4.8, 4.6)]);
      a.part('body', [E(18, 23, 5.6, 5.6)]);
      a.part('spot', [E(6, 24.5, 1.2, 1), E(12, 22.5, 1.4, 1.1), E(17.5, 19.5, 1.5, 1.2)], { edge: false });
      a.line(21, 12, 19, 6 + w, 'line'); a.line(25, 12, 27, 6 + w, 'line');
      a.part('spot', [C(19, 5 + w, 1.6), C(27, 5 + w, 1.6)]);
      a.part('body', [E(23, 17, 6.2, 6)]);
      a.eye(21, 14); a.eye(25, 14);
      a.pxs([[25, 19], [26, 19]], 'K');
    } });

  def('bulkkori', { name: '불갈기', stage: 4, elem: 'fire', hint: '성장기에 전투 5회 이상',
    pal: { body: '#ff7a59', belly: '#ffe0a3', flame: '#ff4a3a', flame2: '#ffd23f', claw: '#fff1dc' },
    draw(a, f) {
      // 등을 따라 타오르는 불꽃 갈기
      a.part('flame', P([16, 3 - f], [10, 5], [12, 8], [6, 10 - f], [10, 13], [4, 16 - f], [9, 18], [5, 22 - f], [13, 21], [15, 12]));
      a.part('flame2', P([14, 6], [11, 8], [12, 10], [8, 12], [11, 14], [7, 17], [12, 17], [14, 12]), { edge: false });
      a.part('body', P([10, 22], [2, 23], [0, 26], [3, 27], [9, 27]));
      a.part('claw', P([2, 23], [1, 20], [4, 23]));
      a.part('claw', P([5, 23], [5, 20], [7, 23]));
      a.part('body', [E(11, 27, 3, 3.5)]);
      a.part('claw', [E(11.5, 30.3, 3.3, 1.1)]);
      a.part('body', [E(15, 21, 6, 7), E(19, 12, 7, 6.5), E(25, 13, 4, 3.5)]);
      a.part('belly', [E(17, 22, 3.5, 5)]);
      a.part('body', [E(19, 27, 3, 3.5)]);
      a.part('claw', [E(19.5, 30.3, 3.3, 1.1)]);
      a.part('body', [E(21, 20, 2, 3.5, -0.6)]);
      a.part('claw', P([25, 10], [28, 5], [28, 11]));
      a.eye(20, 9); a.eye(24, 10);
      a.line(23, 15, 27, 15, 'K'); a.px(28, 13, 'K');
    } });

  def('somi', { name: '솜뭉치', stage: 4, elem: 'light', hint: '성장기를 무난하게 보내면',
    pal: { body: '#f6e3c3', mane: '#fffaf0', ear: '#eab196', paw: '#dcc59f', nose: '#e07a8a' },
    draw(a, f) {
      a.part('mane', [E(5, 16 - f, 3.5, 4.5, -0.5), E(4, 11 - f, 3, 3)]);
      a.part('paw', [Rc(7, 24, 3, 6), Rc(11, 25, 3, 5)]);
      a.part('body', [E(14, 22, 9, 6)]);
      a.part('ear', P([19, 10], [19, 3], [23, 8]));
      a.part('ear', P([24, 8], [27, 2], [28, 10]));
      a.part('body', [E(23, 14, 6.5, 6)]);
      a.part('mane', [E(19, 20, 4, 5), E(16.5, 17, 3, 3), E(21, 23, 3, 3)]);
      a.part('paw', [Rc(17, 25, 3, 6), Rc(22, 24, 3, 7)]);
      a.part('mane', [E(27, 16.5, 3.2, 2.5)]);
      a.pxs([[29, 15], [30, 15]], 'K');
      a.px(28, 18, 'K');
      a.eye(21, 11); a.eye(25, 11);
      a.px(19, 15, 'P');
    } });

  def('bat', { name: '먹물박쥐', stage: 4, elem: 'dark', float: true, hint: '성장기에 돌봄 실수 3회 이상',
    pal: { body: '#4a4e7a', wing: '#5e4e94', membrane: '#8d7bc6', belly: '#7a80b8' },
    draw(a, f) { batBody(a, f, { ears: true, eye: 'R', fang: true }); } });

  def('dragon', { name: '홍염룡', stage: 5, elem: 'fire', hint: '불갈기를 잘 키우면',
    pal: { body: '#d8463c', belly: '#ffd27a', wing: '#9c2c3a', membrane: '#f08a5a', horn: '#fff1d6', flame: '#ffb13f', flame2: '#fff2a0' },
    draw(a, f) { dragonBody(a, f, { backFlame: true }); } });

  def('cloud', { name: '구름곰', stage: 5, elem: 'water', hint: '솜뭉치를 잘 키우면',
    pal: { body: '#8eb8f5', belly: '#eaf3ff', ear: '#ffc4d6', cloud: '#f7fbff' },
    draw(a, f) { bearBody(a, f, {}); } });

  def('moon', { name: '그믐날개', stage: 5, elem: 'dark', float: true, hint: '먹물박쥐를 잘 키우면',
    pal: { body: '#3a3d6e', wing: '#272a52', membrane: '#5b4f9a', belly: '#6f74b5', moon: '#ffe066' },
    draw(a, f) { batBody(a, f, { ears: true, eye: 'Y', moon: true }); } });

  def('golem', { name: '녹슨골렘', stage: 5, elem: 'metal', hint: '성숙기에 돌봄 실수 4회 이상',
    pal: { body: '#8d99a6', dark: '#5f6b78', trim: '#a7b0b8', core: '#4fd6a0', rust: '#c26a3a' },
    draw(a, f) { golemBody(a, f, { rust: true }); } });

  def('sun', { name: '태양룡', stage: 6, elem: 'fire', hint: '홍염룡 + 전투 승리 15회',
    pal: { body: '#ffae34', belly: '#fff1b8', wing: '#e0563a', membrane: '#ffd166', horn: '#ffffff', halo: '#ffe66b', flame: '#ff6b3d', flame2: '#fff2a0' },
    draw(a, f) {
      a.part('halo', [C(18, 10, 10.5)]);
      a.part(null, [C(18, 10, 8)]);
      dragonBody(a, f, { bigWings: true, crown: true });
    } });

  def('storm', { name: '천둥대곰', stage: 6, elem: 'thunder', hint: '구름곰 + 전투 승리 15회',
    pal: { body: '#6d74d6', belly: '#dfe4ff', ear: '#ffc4d6', cloud: '#c9cff0', cape: '#3b3f8f', storm: '#7a7fa6', bolt: '#ffe14d' },
    draw(a, f) { bearBody(a, f, { storm: true, cape: true }); } });

  def('knight', { name: '월광기사', stage: 6, elem: 'dark', float: true, hint: '그믐날개 + 전투 승리 15회',
    pal: { body: '#2e3160', wing: '#1f2147', membrane: '#6a5fb8', armor: '#cfd5ee', trim: '#ffd95e', moon: '#ffe066', lance: '#9aa3c8', belly: '#6f74b5' },
    draw(a, f) { batBody(a, f, { eye: 'B', moon: true, armor: true, helm: true, lance: true }); } });

  def('steel', { name: '강철거신', stage: 6, elem: 'metal', hint: '녹슨골렘 + 전투 승리 15회',
    pal: { body: '#6f9fd8', dark: '#3d5d8f', trim: '#ffd24a', core: '#7af7ff', blade: '#bff6ff', rust: '#ffd24a' },
    draw(a, f) { golemBody(a, f, { horns: true, blade: true, eye: 'B' }); } });

  /* ---------- 작은 아이콘 (문자 도트) ---------- */
  const ICON_PAL = { k: '#2b2140', w: '#ffffff', a: '#8a5a2b', b: '#b07a45', c: '#e0644f', d: '#ffd23f', g: '#2f5130', p: '#ff7aa8', s: '#cfd8e8', z: '#2b2140' };
  const ICONS = {
    poop: ['...kk...', '..kbak..', '..kaak..', '.kbaaak.', '.kaaaak.', 'kbaaaaak', 'kaaaaaak', '.kkkkkk.'],
    rice: ['..kkkk..', '.kwwwwk.', 'kwwwwwwk', 'kwwwwwwk', 'kwwwwwwk', 'kggggggk', 'kggggggk', '.kkkkkk.'],
    candy: ['........', 'k.kkkk.k', 'kkpppkkk', 'kkpwppkk', 'kkppppkk', 'k.kkkk.k', '........', '........'],
    heart: ['.kk.kk.', 'kcckcck', 'kcwcccck', 'kcccccck', '.kccccck', '..kccck.', '...kck..', '....k...'],
    skull: ['.kkkk.', 'kwwwwk', 'kwkkwk', 'kwwwwk', '.kwwk.', '..kk..'],
    zz: ['kkkk', '..k.', '.k..', 'kkkk'],
    bang: ['kk', 'cc', 'cc', 'cc', 'kk', 'cc', 'kk'],
    no: ['c...c', '.c.c.', '..c..', '.c.c.', 'c...c'],
    star: ['..d..', '.ddd.', 'ddddd', '.ddd.', '..d..'],
  };
  const iconCache = {};
  function icon(name, color) {
    const k = name + (color || '');
    if (iconCache[k]) return iconCache[k];
    const rows = ICONS[name]; const w = Math.max(...rows.map(r => r.length)), h = rows.length;
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const g = cv.getContext('2d');
    rows.forEach((r, y) => [...r].forEach((ch, x) => { if (ch === '.') return; g.fillStyle = color || ICON_PAL[ch] || '#000'; g.fillRect(x, y, 1, 1); }));
    return (iconCache[k] = cv);
  }

  /* 숫자 3×5 도트 글꼴 */
  const DIGITS = {
    0: ['111', '101', '101', '101', '111'], 1: ['010', '110', '010', '010', '111'], 2: ['111', '001', '111', '100', '111'],
    3: ['111', '001', '111', '001', '111'], 4: ['101', '101', '111', '001', '001'], 5: ['111', '100', '111', '001', '111'],
    6: ['111', '100', '111', '101', '111'], 7: ['111', '001', '010', '010', '010'], 8: ['111', '101', '111', '101', '111'],
    9: ['111', '101', '111', '001', '111'], '!': ['010', '010', '010', '000', '010'],
  };
  function drawNumber(g, text, x, y, color, shadow) {
    const str = String(text);
    for (let i = 0; i < str.length; i++) {
      const d = DIGITS[str[i]]; if (!d) continue;
      for (let r = 0; r < 5; r++) for (let c = 0; c < 3; c++) if (d[r][c] === '1') {
        if (shadow) { g.fillStyle = shadow; g.fillRect(x + i * 4 + c + 1, y + r + 1, 1, 1); }
        g.fillStyle = color; g.fillRect(x + i * 4 + c, y + r, 1, 1);
      }
    }
  }

  /* ---------- 캐시 ---------- */
  const cache = {};
  function sprite(id, frame, opts) {
    opts = opts || {};
    const k = [id, frame | 0, opts.hue || 0, opts.flip ? 1 : 0, opts.flash ? 1 : 0].join(':');
    if (cache[k]) return cache[k];
    let cv;
    if (opts.flip || opts.flash) {
      const src = sprite(id, frame, { hue: opts.hue });
      cv = document.createElement('canvas'); cv.width = src.width; cv.height = src.height;
      const g = cv.getContext('2d');
      if (opts.flip) { g.translate(src.width, 0); g.scale(-1, 1); }
      g.drawImage(src, 0, 0);
      if (opts.flash) { g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-atop'; g.fillStyle = '#ffffff'; g.fillRect(0, 0, cv.width, cv.height); }
    } else {
      cv = render(S[id], frame, opts);
    }
    return (cache[k] = cv);
  }

  window.PixelSprites = { SPECIES: S, sprite, icon, drawNumber, hueShift, mix, darken, lighten };
})();
