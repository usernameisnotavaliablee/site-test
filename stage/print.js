'use strict';

// 画稿以原图像素为坐标。静态纸纹与运动物件分层，字样保留在 HTML 中。
function makePrint(section, reduced) {
  const art = section.querySelector('.art');
  const sheet = new Image();
  const surface = document.createElement('canvas');
  const ctx = surface.getContext('2d');
  const width = 1672, height = 941;
  const pigment = (w, h) => {
    const layer = document.createElement('canvas');
    layer.width = w;
    layer.height = h;
    return layer.getContext('2d', { willReadFrequently: true });
  };
  const base = pigment(width, height);
  const tau = Math.PI * 2;
  const clamp = (v, low, high) => Math.max(low, Math.min(high, v));
  let active = false, ready = false, raf = 0, last = 0, time = 0;
  let targetX = 0, targetY = 0, x = 0, y = 0, strike = -10;
  let left, right, drawMotion;

  function size() {
    const ratio = Math.min(3, devicePixelRatio || 1, 3840 / art.clientWidth);
    const w = surface.width = Math.round(art.clientWidth * ratio);
    const h = surface.height = Math.round(art.clientHeight * ratio);
    const scale = Math.max(w / width, h / height);
    // 竖屏跟随主角取景，保留手势和细小的动作。
    const dx = clamp(w / scale * 0.51 - 1230, w / scale - width, 0);
    left = -dx;
    right = w / scale - dx;
    ctx.setTransform(scale, 0, 0, scale, dx * scale, (h - height * scale) * 0.25);
    ctx.imageSmoothingQuality = 'high';
  }

  function render(now) {
    raf = 0;
    if (!ready || !active || document.hidden) return;
    if (!reduced && last && now - last < 1000 / 40) {
      raf = requestAnimationFrame(render);
      return;
    }
    const dt = last ? Math.min(.06, (now - last) / 1000) : 0;
    last = now;
    if (!reduced) time += dt;
    const follow = 1 - Math.exp(-4 * dt);
    x += (targetX - x) * follow;
    y += (targetY - y) * follow;
    ctx.drawImage(base.canvas, 0, 0);
    const age = time - strike;
    ctx.save();
    drawMotion(time, Math.exp(-age * 1.9) * Math.sin(age * 6));
    ctx.restore();
    if (!reduced) raf = requestAnimationFrame(render);
  }

  function show(value) {
    if (active === value) return;
    active = value;
    last = 0;
    cancelAnimationFrame(raf);
    if (active) render(performance.now());
  }

  if (!reduced) {
    section.addEventListener('pointermove', e => {
      targetX = e.clientX / innerWidth * 2 - 1;
      targetY = e.clientY / innerHeight * 2 - 1;
    });
    section.addEventListener('pointerleave', () => { targetX = targetY = 0; });
    section.addEventListener('pointerdown', () => { strike = time; });
  }
  document.addEventListener('visibilitychange', () => {
    cancelAnimationFrame(raf);
    last = 0;
    if (!document.hidden) render(performance.now());
  });
  sheet.onload = () => {
    base.drawImage(sheet, 0, 0);
    // 本地 file 协议可能限制图片像素读取，此时保留 CSS 的静态插画。
    try {
      drawMotion = prepare();
    } catch (error) {
      if (error.name !== 'SecurityError') throw error;
      return;
    }
    art.append(surface);
    ready = true;
    new ResizeObserver(() => {
      size();
      cancelAnimationFrame(raf);
      last = 0;
      render(performance.now());
    }).observe(art);
    size();
    render(performance.now());
  };
  sheet.src = 'stage/print.webp';
  return show;

  function prepare() {
    // 以腕部为轴，月片和两根手指一起转动。遮住的太阳用同一张画的朱砂补齐。
    const cut = new Path2D('M1674 122 L1500 38 Q1489 34 1475 43 L1433 66 Q1322 77 1312 99 L1243 149 Q1216 151 1224 169 A87 87 0 0 0 1226 343 Q1224 363 1266 378 L1340 419 L1422 457 Q1486 481 1535 536 Q1603 602 1674 627Z M1296 199 Q1312 197 1359 174 L1413 155 L1435 141 L1423 187 L1422 296 L1417 338 Q1371 316 1290 315 Q1350 263 1296 199Z');
    const hand = pigment(width, height);
    hand.save();
    hand.clip(cut, 'evenodd');
    hand.drawImage(sheet, 0, 0);
    hand.restore();
    base.save();
    base.beginPath();
    base.rect(1141, 0, 540, 632);
    base.clip();
    base.drawImage(sheet, 32, 205, 534, 632, 1141, 0, 534, 632);
    base.beginPath();
    base.arc(1192, -12, 501, 0, tau);
    base.clip();
    base.translate(1141, 0);
    for (let j = 0; j < 3; j++) {
      for (let i = 0; i < 2; i++) base.drawImage(sheet, 838, 18, 285, 180, i * 285, j * 180, 285, 180);
    }
    base.restore();
    return (t, impulse) => {
      const angle = .124 * Math.sin(t * .79) - .078 * y + .12 * impulse;
      const shift = 33 * Math.cos(t * .8) + 28 * x - 22;
      const cx = 1750 + shift - 519 * Math.cos(angle) + 92 * Math.sin(angle);
      const cy = 350 - 519 * Math.sin(angle) - 92 * Math.cos(angle);
      const r = 98 + 8 * Math.cos(t * 1.61);
      ctx.strokeStyle = '#fff4ce';
      ctx.lineWidth = 1.35;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, tau);
      ctx.stroke();
      for (let i = 0; i < 60; i++) {
        const a = tau * i / 60 + t * .15;
        const k = r + 8 + (i % 5 ? 6 : 21);
        ctx.beginPath();
        ctx.moveTo(cx + (r + 4) * Math.cos(a), cy + (r + 4) * Math.sin(a));
        ctx.lineTo(cx + k * Math.cos(a), cy + k * Math.sin(a));
        ctx.stroke();
      }
      ctx.translate(1750 + shift, 350);
      ctx.rotate(angle);
      ctx.translate(-1750, -350);
      ctx.drawImage(hand.canvas, 0, 0);
      // 袖口在画面外继续，转动时不露断面。
      ctx.translate(3343, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(hand.canvas, 0, 0);
    };

  }
}
