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
    const dx = clamp(w / scale * 0.49 - 1090, w / scale - width, 0);
    left = -dx;
    right = w / scale - dx;
    ctx.setTransform(scale, 0, 0, scale, dx * scale, (h - height * scale) * 0.5);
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
    // 从两片花瓣采集深浅两种透印。用纸色与油墨的色差保留半透明叶脉。
    const petals = [[0, 17, 204, 118], [100, 91, 247, 157]].map(([u, v, w, h]) => {
      const layer = pigment(w, h);
      const ink = base.getImageData(u, v, w, h);
      for (let i = 0; i < ink.data.length; i += 4) {
        const density = (221 - ink.data[i + 1]) / 165;
        const alpha = clamp((density - .035) * 1.32, 0, 1);
        ink.data[i] = 204 - 56 * density;
        ink.data[i + 1] = 73 - 38 * density;
        ink.data[i + 2] = 102 - 18 * density;
        ink.data[i + 3] = 255 * alpha;
      }
      layer.putImageData(ink, 0, 0);
      return layer.canvas;
    });
    return (t, impulse) => {
      // 不同深度的花瓣绕自身两轴翻滚，掠过花心时有短暂的阵风。
      const gust = Math.sin(.73 * t) + .62 * x + impulse * 2;
      for (let i = 0; i < 7; i++) {
        const a = t * (.062 + (i % 3) * .013) + i * .47;
        const progress = a % 1;
        const depth = Math.sin(2 * tau * a + i);
        const u = right - (right - left) * ((i * .3819) % .56 + progress * .53);
        const v = progress * 1190 - 126;
        const tilt = Math.sin(7 * t / 5 + i);
        const size = (.32 + .12 * depth) * (i % 3 ? .79 : 1.45);
        ctx.save();
        ctx.translate(u + 54 * gust + 67 * Math.cos(t * 1.7 + i), v + depth * 21 + 25 * y);
        ctx.rotate(.9 * Math.cos(t + i) + i + impulse);
        ctx.transform(size, .18 * tilt, .12 * tilt, size * Math.cos(2.22 * t + i), 0, 0);
        ctx.globalAlpha = .62 + .28 * depth;
        ctx.drawImage(petals[i % 2], -100, -70);
        ctx.restore();
      }
      ctx.fillStyle = '#863b3a';
      for (let i = 0; i < 43; i++) {
        const s = (t * .14 + i * .618) % 1;
        ctx.globalAlpha = Math.sin(Math.PI * s) * .54;
        ctx.beginPath();
        ctx.arc(1410 - 664 * s + gust * 41, 640 - s * (150 + 14 * i) + 20 * Math.sin(i + t), 1 + i % 3, 0, tau);
        ctx.fill();
      }
    };

  }
}
