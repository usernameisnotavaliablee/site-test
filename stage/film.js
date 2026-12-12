'use strict';

// 动态层和底片共用 768 × 512 的取景坐标。签名及 EXIF 在上层独立排版。
function makeFilm(frame, reduced) {
  if (reduced) return () => {};
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return () => {};
  canvas.setAttribute('aria-hidden', 'true');
  frame.append(canvas);

  const tau = 2 * Math.PI;
  let seed = 319;
  function random() {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  let visible = false, request = 0, previous = null, elapsed = 0, paint;
  function draw(now) {
    request = requestAnimationFrame(draw);
    if (previous !== null && now - previous < 1000 / 30 - 1) return;
    if (previous !== null) elapsed += Math.min(100, now - previous) / 1000;
    previous = now;
    ctx.clearRect(0, 0, 768, 512);
    ctx.save();
    paint(elapsed);
    ctx.restore();
  }
  function resize() {
    const ratio = Math.min(2, Math.max(1, canvas.clientWidth * devicePixelRatio / 768));
    canvas.width = Math.round(768 * ratio);
    canvas.height = Math.round(512 * ratio);
    ctx.setTransform(canvas.width / 768, 0, 0, canvas.height / 512, 0, 0);
    previous = null;
  }
  const observer = new ResizeObserver(resize);
  function sync() {
    if (visible && !document.hidden) {
      if (request) return;
      paint ??= prepare();
      resize();
      observer.observe(canvas);
      request = requestAnimationFrame(draw);
    } else {
      observer.disconnect();
      cancelAnimationFrame(request);
      request = 0;
    }
  }
  document.addEventListener('visibilitychange', sync);
  return value => {
    if (visible === value) return;
    visible = value;
    sync();
  };

  function prepare() {
    // 周期噪声逐层叠加，生成连续的透光云带。只生成一次，平移时首尾相接。
    function cloud(width, height, rgb, stretch) {
      const texture = document.createElement('canvas');
      texture.width = width;
      texture.height = height;
      const c = texture.getContext('2d');
      const data = c.createImageData(width, height);
      const density = new Float32Array(width * height);
      for (let octave = 0; octave < 7; octave++) {
        const cols = 6 << octave, rows = stretch << octave;
        const grid = Float32Array.from({ length: cols * (rows + 1) }, () => random() * 2 - 1);
        const amplitude = .62 ** octave;
        for (let y = 0; y < height; y++) {
          const row = y * rows / height;
          const j = Math.floor(row) * cols;
          const fy = sm(row % 1);
          for (let x = 0; x < width; x++) {
            const col = x * cols / width;
            const l = Math.floor(col), r = (l + 1) % cols, fx = sm(col % 1);
            const top = lerp(grid[j + l], grid[j + r], fx);
            const bottom = lerp(grid[j + cols + l], grid[j + cols + r], fx);
            density[y * width + x] += amplitude * lerp(top, bottom, fy);
          }
        }
      }
      for (let i = 0; i < density.length; i++) {
        const v = Math.floor(i / width) / height;
        const alpha = Math.min(1, Math.max(0, density[i] * .71 + .36)) * Math.sin(Math.PI * v) ** 1.6;
        data.data.set(rgb, 4 * i);
        data.data[4 * i + 3] = 255 * alpha;
      }
      c.putImageData(data, 0, 0);
      return texture;
    }
    const cirrus = cloud(864, 126, [255, 150, 93], 5);
    const smoke = cloud(960, 146, [54, 19, 37], 7);
    const fog = cloud(820, 70, [255, 159, 134], 2);
    const peaks = new Path2D('M0 0H768V173L720 177L671 175L620 182L550 171L500 178L458 172L406 182L346 166L279 179L240 176L201 160L154 158L143 153L75 171L54 170L0 193Z');
    const valley = new Path2D('M0 200H768V297L718 310L637 355L589 361L501 340L463 329L422 320L357 310L332 314L261 309L180 286L80 267L0 267Z');
    function drift(layer, t, y, speed, alpha) {
      ctx.globalAlpha = alpha;
      const dx = ((t * speed) % layer.width + layer.width) % layer.width;
      ctx.drawImage(layer, dx, y);
      ctx.drawImage(layer, dx - layer.width, y);
    }
    return t => {
      ctx.save();
      ctx.clip(peaks);
      const halo = ctx.createRadialGradient(659, 141, 18, 659, 141, 140);
      halo.addColorStop(0, '#ffb34d');
      halo.addColorStop(1, '#ff450000');
      ctx.fillStyle = halo;
      ctx.globalAlpha = .17 + .12 * Math.sin(.8 * t);
      ctx.fillRect(504, 0, 264, 300);
      drift(cirrus, t + 19, -5, 7, .31);
      drift(smoke, t, -46, 13, .46);
      drift(cirrus, t, 75, 10, .28);
      drift(smoke, t + 3, 64 + 5 * Math.sin(t * .56), 20, .58);
      ctx.restore();
      ctx.clip(valley);
      drift(fog, t + 7, 212, -4.2, .094);
      drift(fog, t, 272 + 4 * Math.sin(.3 * t), -9.5, .115);
    };

  }
}
