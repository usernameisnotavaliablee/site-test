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
    const dx = clamp(w / scale * 0.44 - 575, w / scale - width, 0);
    left = -dx;
    right = w / scale - dx;
    ctx.setTransform(scale, 0, 0, scale, dx * scale, (h - height * scale) * 0.2);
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
    // 由原画上的采样点拟合五条悬线，鸟鸣从喙部向右传到纸带。
    function wire(u, i) {
      const first = [10, 47, 76, 104, 134, 158, 173, 174, 170, 161, 150, 136, 120, 102, 88, 65, 52, 39];
      const fifth = [148, 176, 199, 219, 234, 247, 252, 255, 253, 249, 241, 226, 212, 201, 188, 177, 163, 157];
      const f = clamp(u * .01, 0, 16.999);
      const j = Math.floor(f);
      const line = row => row[j] + (row[j + 1] - row[j]) * (f - j);
      return line(first) + (line(fifth) - line(first)) * i / 4;
    }
    const cut = new Path2D('M565 113 L580 101 C590 76 614 79 625 91 L635 94 L623 100 Q618 129 605 140Z');
    const head = pigment(84, 69);
    head.translate(-558, -75);
    head.clip(cut);
    head.drawImage(sheet, 0, 0);
    base.save();
    base.clip(cut);
    base.drawImage(sheet, 710, 65, 84, 69, 558, 75, 84, 69);
    base.restore();
    return (t, impulse) => {
      const beat = (t % 3.4) / 3.4;
      const note = Math.exp(-beat * 8) * Math.sin(beat * tau * 4);
      ctx.save();
      ctx.translate(593, 119);
      ctx.rotate(-.19 * note + .087 * Math.sin(1.6 * t) + .11 * y - .22 * impulse);
      ctx.scale(1.07, 1.08);
      ctx.drawImage(head.canvas, -35, -44);
      ctx.restore();
      for (let i = 0; i < 3; i++) {
        const q = (beat * 3 - .22 * i);
        if (q < 0 || q > 1) continue;
        ctx.globalAlpha = 1 - q;
        ctx.strokeStyle = '#242c16';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(635, 95, 12 + q * 96, -.42, .31);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      const travel = t * 320 + 71 * x + 125 * impulse;
      for (let row = 0; row < 5; row++) {
        for (let j = 0; j < 13; j++) {
          const u = ((travel + 294 + row * 96 - j * 12) % 1820) - 40;
          if (u > 474 && u < 601) continue;
          const v = wire(u, row);
          const scale = 1 - j / 14;
          const side = scale * (row === 2 ? 13 : 10);
          ctx.fillStyle = j === 0 ? '#171a11' : '#ceed04';
          ctx.fillRect(u, v - side / 2, side, side);
        }
      }
      // 纸带上每个孔依次透光。
      ctx.fillStyle = '#fff5d1';
      const holes = [[1163,918],[1185,907],[1204,898],[1231,870],[1250,859],[1269,852],[1290,841],[1314,831],[1336,826],[1350,812],[1368,806],[1390,795],[1414,788],[1438,775],[1458,765],[1479,757],[1500,747],[1521,737],[1542,727],[1565,718]];
      holes.forEach(([px, py], i) => {
        const f = (i * .33 - t * 2.2) % tau;
        ctx.globalAlpha = Math.max(0, Math.cos(f)) ** 8;
        ctx.beginPath();
        ctx.arc(px, py, 5, 0, tau);
        ctx.fill();
      });
    };

  }
}
