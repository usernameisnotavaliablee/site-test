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
    // 车窗前的灯轨按纵深分组。光源越近，视速度越高，同一曝光时间内拖尾越长。
    const lights = Array.from({ length: 41 }, (_, i) => {
      const depth = i < 28 ? .18 + random() * .49 : .7 + random() * .3;
      const speed = 85 + depth ** 2 * 725;
      return {
        depth, speed, x: random() * 1280, life: random() * tau,
        y: 308 + 217 * depth + 14 * random(),
        color: ['#9dffce', '#fff1c3', '#42f7a1', '#ffca80'][i % 4]
      };
    });
    const windows = Array.from({ length: 42 }, () => ({
      x: 138 + random() * 621, y: 208 + random() * 68, phase: random() * tau
    }));
    function trail(light, t) {
      const { speed, depth, color, life } = light;
      const x = 1015 - (light.x + t * speed) % 1340;
      const y = light.y - x * (.028 + .123 * depth);
      const size = speed * (.13 + .083 * Math.cos(life));
      const spread = depth ** 2 * 10 + 1;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(-.02 - depth * .122 + .013 * Math.sin(life));
      const bar = ctx.createLinearGradient(0, 0, size, 0);
      bar.addColorStop(0, color + '00');
      bar.addColorStop(.09, color);
      bar.addColorStop(.32, color + 'ae');
      bar.addColorStop(1, color + '00');
      ctx.fillStyle = bar;
      for (let j = 5; j > 0; j--) {
        const thickness = .56 + spread * .115 * j * j;
        ctx.globalAlpha = (.51 + .15 * Math.sin(2 * t + life)) / (j * j);
        ctx.fillRect(0, -thickness / 2, size, thickness);
      }
      ctx.restore();
    }
    return t => {
      ctx.fillStyle = '#ffedba';
      for (const point of windows) {
        ctx.globalAlpha = .42 * Math.max(0, Math.sin(point.phase + t * .96)) ** 5;
        ctx.fillRect(point.x, point.y, 2.2, 1.1);
      }
      const beacon = ctx.createRadialGradient(707, 156, 0, 707, 156, 7);
      beacon.addColorStop(0, '#ff7348');
      beacon.addColorStop(1, '#ff200000');
      ctx.globalAlpha = .88 * Math.max(0, Math.cos(2.18 * t)) ** 9;
      ctx.fillStyle = beacon;
      ctx.fillRect(699, 148, 16, 16);
      ctx.globalCompositeOperation = 'lighter';
      for (const light of lights) trail(light, t);
    };

  }
}
