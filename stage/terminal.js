'use strict';

// 两套字形先在同一坐标系采样，按排序后的点对插值。只在入场时改变网格密度。
function makeTerminal(canvas, reduce) {
  const ctx = canvas.getContext('2d');
  const word = 'hzyyyyy';
  const bands = ['>>>>>>>>', '////////', '********', '<<<<<<<<', '@#%@%#;:', '01234012', '^v^v^v^v', '========'];
  const colors = ['#5FA382', '#6A8AB8', '#B86B77'];
  const hex = ['0c', 'f4', '65', 'd6', '47', 'b8', '2a', '9b'];
  let w, h, scale, dpr, grid = -1, cells, time = 0, last = 0, paused = false;
  let trail = [], waves = [], mouse;
  function mask(cols, rows, start) {
    const buf = document.createElement('canvas');
    buf.width = cols;
    buf.height = rows;
    const c = buf.getContext('2d');
    c.font = start ? '100px Skeletal, cursive' : '900 100px Arial, sans-serif';
    const m = c.measureText(word);
    const height = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
    const k = Math.min(cols * .86 / m.width, rows * .68 / height);
    c.translate(cols * .5, rows * .48);
    c.scale(k, k);
    const baseline = (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
    if (!start) {
      c.lineWidth = 3.6;
      c.lineJoin = 'round';
      c.strokeText(word, -m.width / 2, baseline);
    }
    c.fillText(word, -m.width / 2, baseline);
    const data = c.getImageData(0, 0, cols, rows).data;
    const alpha = new Uint8Array(cols * rows);
    const dots = [];
    for (let i = 0; i < alpha.length; i++) alpha[i] = data[4 * i + 3] > (start ? 30 : 90) ? 1 : 0;
    for (let x = 0; x < cols; x++) {
      for (let y = 0; y < rows; y++) {
        const i = y * cols + x;
        if (!alpha[i]) continue;
        if (!alpha[i - 1] || !alpha[i + 1] || !alpha[i - cols] || !alpha[i + cols]) alpha[i] = 2;
        dots.push({ x, y, edge: alpha[i] === 2 });
      }
    }
    return dots;
  }

  function sample(step) {
    grid = step;
    const cols = Math.max(16, Math.round(w / ((20 - 15 * step) * scale)));
    const rows = Math.max(10, Math.round(h / ((20 - 13 * step) * scale)));
    const end = mask(cols, rows, false);
    const start = step === 1 ? end : mask(cols, rows, true);
    cells = end.map((pt, i) => {
      const origin = start[Math.floor(i * start.length / end.length)] || pt;
      return {
        ...pt, x0: (origin.x + .5) * w / cols, y0: (origin.y + .5) * h / rows,
        x1: (pt.x + .5) * w / cols, y1: (pt.y + .5) * h / rows
      };
    });
    ctx.font = '700 ' + Math.round((17 - 10 * step) * scale * dpr) + 'px Consolas, ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
  }

  function resize() {
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    dpr = Math.max(2.5, Math.min(3.5, devicePixelRatio || 1));
    scale = w < 520 ? .78 : w < 820 ? .9 : 1;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    grid = -1;
    trail = [];
    waves = [];
    mouse = null;
    last = 0;
  }

  // 动画速度以 CSS 像素和秒计算，绘制前才换算为设备像素。
  function draw(now, progress, force = false) {
    if (!w || canvas.clientWidth !== w || canvas.clientHeight !== h) resize();
    const step = Math.round(progress * 20) / 20;
    if (!force && step === grid && last && (paused || reduce || now - last < 1000 / 45)) return;
    if (step !== grid) sample(step);
    const dt = last ? Math.min(.08, (now - last) / 1000) : 0;
    if (!paused && !reduce) time += dt;
    last = now;
    trail = trail.filter(p => (p.life -= 2.2 * dt) > 0);
    waves = waves.filter(p => (p.r += dt * 420) < Math.hypot(w, h));
    const radius = .22 * Math.min(w, h);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const p of cells) {
      const row = p.y, col = p.x;
      const flow = Math.floor(time * [6, 10, 14][row % 3]) * (row % 2 ? 1 : -1);
      const band = bands[(row + Math.floor(col / 29)) % 8];
      let glyph = band[(col + flow) & 7];
      let color = p.edge ? '#7EC2A2' : colors[Math.floor(row / 3) % 3];
      if (Math.sin(Math.hypot(col - 80, row - 30) * .27 - time * 4.) > .84) color = '#C8D0DC';
      if (!reduce && Math.random() < .03) {
        color = '#C47582';
        glyph = '@#*'[(col + row) % 3];
      }
      let x = p.x0 + progress * (p.x1 - p.x0);
      let y = p.y0 + progress * (p.y1 - p.y0);
      let power = 0, nearest;
      for (const point of trail) {
        const d = Math.hypot(x - point.x, y - point.y);
        const f = Math.max(0, 1 - d / radius) ** 2 * point.life;
        if (f > power) { power = f; nearest = point; }
      }
      if (nearest) {
        const angle = Math.atan2(y - nearest.y, x - nearest.x);
        x += power * (20 * Math.cos(angle) + nearest.vx * .24);
        y += power * (20 * Math.sin(angle) + nearest.vy * .24);
        const tick = Math.floor(time * 24);
        glyph = '@%#*><01'[(tick + col + row) & 7];
        color = ['#E2E8F0', '#C47582', '#7EC2A2'][(tick + col) % 3];
      }
      for (const wave of waves) {
        if (Math.abs(Math.hypot(x - wave.x, y - wave.y) - wave.r) < 11) {
          color = '#E2E8F0';
          glyph = (col + row) % 2 ? '*' : '#';
        }
      }
      ctx.fillStyle = color;
      ctx.fillText(glyph, Math.round(x * dpr), Math.round(y * dpr));
    }
    if (mouse) {
      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.translate(mouse.x, mouse.y);
      ctx.font = '9px Consolas, monospace';
      ctx.fillStyle = '#e2e8f0';
      ctx.strokeStyle = '#c8d0dc80';
      ctx.lineWidth = .55;
      ctx.beginPath();
      ctx.arc(0, 0, 28, 0, 2 * Math.PI);
      ctx.stroke();
      hex.forEach((v, i) => {
        const a = time * .55 + i * Math.PI / 4;
        ctx.fillText(v, 38 * Math.cos(a), 38 * Math.sin(a));
      });
      ctx.restore();
    }
  }
  if (!reduce) {
    canvas.addEventListener('pointermove', e => {
      if (paused) return;
      mouse = { x: e.offsetX, y: e.offsetY, vx: e.movementX, vy: e.movementY, life: 1 };
      trail.unshift(mouse);
      trail.length = Math.min(16, trail.length);
    });
    canvas.addEventListener('pointerleave', () => { mouse = null; });
    canvas.addEventListener('pointerdown', e => {
      if (!paused) waves = [...waves.slice(-5), { x: e.offsetX, y: e.offsetY, r: 0 }];
    });
    addEventListener('keydown', e => {
      if (e.code !== 'Space' || canvas.closest('section').inert || e.target.closest('button,a')) return;
      e.preventDefault();
      if (!e.repeat) paused = !paused;
    });
  }
  return { draw, resize, get paused() { return paused; } };
}
