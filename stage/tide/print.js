'use strict';

// 画稿以原图像素为坐标。静态纸纹与运动物件分层，字样保留在 HTML 中。
function makePrint(section, reduced, signal) {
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
    const dx = clamp(w / scale * 0.56 - 1142, w / scale - width, 0);
    left = -dx;
    right = w / scale - dx;
    ctx.setTransform(scale, 0, 0, scale, dx * scale, (h - height * scale) * 0.75);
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
  }, { signal });
  sheet.onload = () => {
    if (signal.aborted) return;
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
    const resize = new ResizeObserver(() => {
      size();
      cancelAnimationFrame(raf);
      last = 0;
      render(performance.now());
    });
    resize.observe(art);
    signal.addEventListener('abort', () => resize.disconnect(), { once: true });
    size();
    render(performance.now());
  };
  sheet.src = 'stage/tide/print.webp';
  return show;

  function prepare() {
    // 把朱红折纸与海鸥从原画笔触中分离。浪线保留原来的蓝色油墨。
    const hull = pigment(82, 48);
    const patch = base.getImageData(1102, 701, 82, 48);
    const paper = base.getImageData(1102, 645, 82, 48);
    const sprite = hull.createImageData(82, 48);
    for (let i = 0; i < patch.data.length; i += 4) {
      const red = patch.data[i] - patch.data[i + 1];
      if (red < 47) continue;
      sprite.data.set(patch.data.subarray(i, i + 4), i);
      patch.data.set(paper.data.subarray(i, i + 4), i);
    }
    hull.putImageData(sprite, 0, 0);
    base.putImageData(patch, 1102, 701);
    base.drawImage(sheet, 1340, 120, 142, 70, 1340, 40, 142, 70);
    return (t, impulse) => {
      const sway = Math.sin(t * .81);
      const boat = 1142 + sway * 47 + 31 * x + 24 * impulse;
      const level = 745 + .08 * (boat - 1142) + 2.7 * Math.sin(t * 2.23);
      ctx.save();
      ctx.translate(boat, level);
      ctx.rotate(.11 * Math.sin(t * 2.23 + 1.4) - .23 * impulse);
      ctx.drawImage(hull.canvas, -40, -44);
      ctx.restore();
      // 近处的墨线比远处的浪脊移动得快。
      for (let i = 0; i < 34; i++) {
        const z = (i * .618) % 1;
        const px = ((i * 121.8 + t * (18 + 53 * z)) % 1830) - 95;
        const py = 814 + 116 * z + 9 * Math.sin(.012 * px + t + i);
        ctx.strokeStyle = i % 3 ? '#fff7df9c' : '#0a3896';
        ctx.lineWidth = .9 + 2.2 * z;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.quadraticCurveTo(px + 43, py + 13 * Math.cos(i + t), px + 111 * z, py - 6);
        ctx.stroke();
      }
      for (let i = 0; i < 5; i++) {
        const a = (t * .53 + i / 5) % 1;
        ctx.strokeStyle = i % 2 ? '#fff4cc' : '#113a91';
        ctx.globalAlpha = .9 * (1 - a);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(boat, level + 6 + a * 22, 18 + a * 108, 2 + a * 3, .045, 0, tau);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      for (let i = 0; i < 2; i++) {
        const cx = left + (right - left) * (.77 - .16 * Math.sin(t * .24) + i * .064);
        const cy = 108 + 19 * Math.sin(t * .8 + i) - i * 42;
        const dy = 14 * Math.cos(t * 2.85 + i) - 4;
        ctx.fillStyle = '#183477';
        ctx.beginPath();
        ctx.moveTo(cx - 25, cy + dy);
        ctx.quadraticCurveTo(cx - 8, cy - 8, cx, cy);
        ctx.quadraticCurveTo(cx + 11, cy - 16, cx + 23, cy + dy - 6);
        ctx.quadraticCurveTo(cx + 9, cy - 10, cx, cy + 6);
        ctx.quadraticCurveTo(cx - 10, cy - 4, cx - 25, cy + dy);
        ctx.fill();
      }
    };

  }
}
