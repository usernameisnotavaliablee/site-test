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
    // 每片花瓣是一张有曲率的薄面。沿两侧的叶脉取点，绕长短轴翻转后再透视投影。
    const petals = Array.from({ length: 26 }, (_, i) => ({
      seed: random() * tau, depth: (i + .4) / 26,
      x: random() * 990, y: random() * 650, rate: .56 + random() * .75
    }));
    const pollen = Array.from({ length: 68 }, () => [random() * 800, random() * 560, random() * tau]);
    function fall(p, t, gust) {
      const z = p.depth, a = p.seed, phase = t * p.rate;
      const k = .34 + 1.22 * z * z;
      const x = (p.x + t * (13 + 29 * z) + 990) % 990 - 117 + Math.sin(phase + a) * 29 + gust * k;
      const y = (p.y + t * (27 + 32 * z) * p.rate) % 650 - 74 + 15 * Math.sin(phase * 1.7 + a);
      const tilt = .95 * Math.sin(phase * 1.4 + a) + .32;
      const roll = a + phase * .96;
      const cosine = Math.cos(roll), sine = Math.sin(roll);
      const ct = Math.cos(tilt), st = Math.sin(tilt);
      function project(u, side) {
        const length = 27 * (u - .5);
        const across = side * (7.8 * Math.sin(Math.PI * u ** 1.4) ** .65 + .2);
        const bow = .067 * across ** 2 + 5.3 * u ** 3;
        const back = across * sine + bow * cosine;
        const perspective = k * 96 / (96 + back * ct + length * st);
        return [perspective * (length * ct - back * st), perspective * (across * cosine - bow * sine)];
      }
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(a + .8 * Math.sin(phase) + phase * .47);
      const lum = .5 + .5 * cosine * ct;
      ctx.globalAlpha = (.43 + z * .45) * (.55 + .45 * lum);
      // 对焦在中景，近镜头和远景的花瓣形成柔和弥散。
      if (z > .82 || z < .23) ctx.filter = 'blur(' + (z > .82 ? 3.6 : 1.5) + 'px)';
      for (const side of [-1, 1]) {
        ctx.beginPath();
        for (let j = 0; j <= 12; j++) ctx.lineTo(...project(j / 12, side));
        for (let j = 12; j >= 0; j--) ctx.lineTo(...project(j / 12, 0));
        ctx.closePath();
        const grad = ctx.createLinearGradient(-10 * k, 0, 11 * k, 0);
        grad.addColorStop(0, '#6b2c46');
        grad.addColorStop(.62, side * sine > 0 ? '#dc8197' : '#a95573');
        grad.addColorStop(1, '#ffe3d5');
        ctx.fillStyle = grad;
        ctx.fill();
      }
      ctx.restore();
    }
    return t => {
      const gust = 16 * Math.sin(t * .68) - 11 * Math.cos(t * 1.32);
      ctx.fillStyle = '#ffd7a6';
      for (const [px, py, a] of pollen) {
        ctx.globalAlpha = .14 + .13 * Math.sin(a + t);
        ctx.beginPath();
        ctx.arc((px + 14 * t + gust) % 800, py + 12 * Math.cos(t + a), .37 + a * .13, 0, tau);
        ctx.fill();
      }
      for (const p of petals) fall(p, t, gust);
    };

  }
}
