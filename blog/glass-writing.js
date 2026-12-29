(() => {
  'use strict';
  const svg = document.getElementById('glass-writing');
  const button = svg.closest('button');
  const partsById = new Map([...svg.querySelectorAll('[id]')].map((node) => [node.id, node]));
  const part = (id) => partsById.get(id);
  const source = part('originalInk');
  const seconds = 6.5;
  const maxFps = 90;
  const coast = 2;
  const coastAt = seconds - coast;
  // 尾段目标帧率线性降至零。积分后得到笔迹的时间，让动作和更新一同放慢。
  function motionTime(elapsed) {
    const t = Math.min(seconds, Math.max(0, elapsed));
    const slow = Math.max(0, t - coastAt);
    return t - (slow * slow) / (2 * coast);
  }
  const rest = motionTime(seconds);
  const settings = { power: 0.93, split: 0.092, light: 1 };
  const clamp = (v) => Math.max(0, Math.min(1, v));
  const ease = (t) => t * t * (3 - 2 * t);
  const step = (time, a, b) => ease(clamp((time - a) / (b - a)));
  const format = (v) => v.toFixed(3);
  const set = (id, values) => {
    const el = part(id);
    for (const k in values) el.setAttribute(k, values[k]);
  };
  // 先按原签名字形的弧长采样一次，后续按同一组点重算墨线与笔尖。
  const N = 530;
  const length = source.getTotalLength();
  const xy = Array.from({ length: N + 1 }, (_, i) => {
    const p = source.getPointAtLength((length * i) / N);
    return [p.x * 0.234 - 3, p.y * 0.234 + 30];
  });
  function at(u) {
    const index = clamp(u) * N,
      i = Math.min(N - 1, Math.floor(index)),
      f = index - i;
    return [xy[i][0] * (1 - f) + xy[i + 1][0] * f, xy[i][1] * (1 - f) + xy[i + 1][1] * f];
  }
  function poses(t, keys) {
    let j = 1;
    while (j < keys.length - 1 && t > keys[j][0]) j++;
    const a = keys[j - 1],
      b = keys[j],
      f = ease(clamp((t - a[0]) / (b[0] - a[0])));
    return b.slice(1).map((v, i) => a[i + 1] + (v - a[i + 1]) * f);
  }
  function draw(t) {
    const pull = step(t, 0.33, 1.51);
    const hop = clamp((t - 1.52) / 0.57);
    const land = step(t, 1.996, 2.09) - step(t, 2.09, 2.245);
    const run = clamp((t - 2.105) / 2.29);
    const ink = clamp(
      0.58 * run +
        0.42 * ease(run) +
        0.014 * Math.sin(run * Math.PI * 6) -
        0.008 * Math.sin(run * Math.PI * 10)
    );
    const from = t < 1.52 ? pull : 0;
    const to = t < 1.52 ? 1 : ink;
    // 右端收束，沿抛物线回到左端，触地之后才开始留痕。
    let [x, y, r] = poses(t, [
      [0, 96, 86, 42.5],
      [0.17, 96, 86, 42.5],
      [0.47, 89, 88, 43],
      [1.52, 152.38, 80.08, 10.2],
      [2.09, 24.14, 99.73, 10.2],
      [2.34, 32, 82, 18],
      [2.92, 55, 84, 31],
      [3.6, 90, 84, 40],
      [4.29, 122, 89, 36.5],
      [coastAt, 124, 85, 37],
      [5.14, 93, 85, 43.3],
      [rest, 96, 86, 42.5]
    ]);
    if (t >= 1.52 && t <= 2.09) {
      x = 152.38 - 128.24 * hop;
      y = 80.08 + 19.65 * hop - 210 * hop * (1 - hop);
    }
    const big = step(r, 11, 39);
    const sx = r * (1 + 0.19 * land);
    const sy = r * (1 - 0.21 * land);
    const glint =
      -24 * step(t, 0.15, 1.53) +
      44 * step(t, 1.53, 2.35) -
      43 * step(t, 2.35, 4.5) +
      23 * step(t, coastAt, rest);
    const transform =
      'translate(' + format(x) + ' ' + format(y) + ') scale(' + format(sx) + ' ' + format(sy) + ')';
    set('sphere', { transform });
    set('surface', { transform });
    set('reflection', { transform: 'rotate(' + format(glint) + ')', opacity: settings.light });
    // 透镜在边界处与原曲线连续。红、蓝通道仅在靠近珠缘处分开。
    const bend = (p) => {
      const dx = p[0] - x,
        dy = p[1] - y,
        a = dx / sx,
        b = dy / sy,
        q = a * a + b * b;
      if (q >= 1) return [p[0], p[1], 0, 0, 0];
      const k = settings.power * Math.pow(1 - q, 1.72);
      const split = settings.split * 5.38 * q * (1 - q);
      return [p[0] + dx * k, p[1] + dy * k, dx * split, dy * split, k];
    };
    const parts = [[], [], []];
    const tip = bend(at(to));
    const nib = step(t, 2.077, 2.172) - step(t, 4.3, 4.45);
    const fade = 1 - step(t, 1.41, 1.518) + step(t, 2.09, 2.16);
    set('inkCore', { cx: x, cy: y, r: r });
    function dot(p) {
      const [u, v, du, dv] = p;
      for (let s = -1; s < 2; s++) {
        parts[s + 1].push(format(u + s * du) + ',' + format(v + s * dv));
      }
    }
    if (to > from) {
      dot(bend(at(from)));
      for (let i = Math.floor(from * N) + 1; i < to * N; i++) dot(bend(xy[i]));
      dot(tip);
    }
    const d = (k) => (parts[k].length ? 'M' + parts[k].join('L') : '');
    const width = 2.85;
    // 彩色线条比主墨线略细，在透镜外完全由主墨线覆盖。
    set('warmInk', { d: d(2), 'stroke-width': 2.48, opacity: 0.96 * fade });
    set('coolInk', { d: d(0), 'stroke-width': 2.48, opacity: 0.98 * fade });
    const line = d(1);
    set('blackInk', { d: line, 'stroke-width': width, opacity: fade });
    set('boldInk', { d: line, opacity: fade * big });
    set('point', { cx: tip[0], cy: tip[1], r: (2.15 + tip[4] * 0.67) * nib });
  }
  // 用实际经过的时间定位，不依赖屏幕刷新率。离开视口时不绘制，返回时追上进度。
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let playing = !reduced.matches;
  let visible = true,
    frame = 0,
    elapsed = playing ? 0 : seconds,
    epoch = null;
  let lastSlot = -1;
  function finish() {
    playing = false;
    elapsed = seconds;
    epoch = null;
    draw(rest);
    sync();
  }
  function tick(now) {
    if (epoch === null) epoch = now - elapsed * 1000;
    elapsed = (now - epoch) / 1000;
    if (elapsed >= seconds) return finish();
    const t = motionTime(elapsed);
    const slot = Math.floor(t * maxFps + 1e-7);
    if (slot !== lastSlot) {
      draw(t);
      lastSlot = slot;
    }
    frame = requestAnimationFrame(tick);
  }
  function sync() {
    cancelAnimationFrame(frame);
    const ended = elapsed >= seconds;
    const label = playing ? '暂停玻璃书写动画' : ended ? '重播玻璃书写动画' : '继续玻璃书写动画';
    button.setAttribute('aria-label', label);
    if (playing && visible && !document.hidden) frame = requestAnimationFrame(tick);
  }
  button.addEventListener('click', () => {
    if (elapsed >= seconds) {
      elapsed = 0;
      lastSlot = -1;
    }
    epoch = null;
    playing = !playing;
    sync();
  });
  document.addEventListener('visibilitychange', sync);
  reduced.addEventListener('change', () => {
    if (reduced.matches) finish();
  });
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    }).observe(button);
  }
  draw(motionTime(elapsed));
  sync();
  part('stillInk').remove();
  button.disabled = false;
})();
