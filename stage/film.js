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
    // 浪脊沿岸推进。碎浪在礁石前减速，飞沫脱离水面后沿抛物线下落。
    const mist = document.createElement('canvas');
    mist.width = mist.height = 96;
    const air = mist.getContext('2d');
    const glow = air.createRadialGradient(48, 48, 0, 48, 48, 48);
    glow.addColorStop(0, '#d2e8ebce');
    glow.addColorStop(.38, '#c6e4f180');
    glow.addColorStop(1, '#94c8de00');
    air.fillStyle = glow;
    air.fillRect(0, 0, 96, 96);

    const sea = new Path2D('M207 302 L768 292 V512 H263 L233 477 L202 471 L165 488 L102 469 L71 470 L100 442 L235 416 L206 392 L145 373 L174 348 L203 346Z');
    const foam = Array.from({ length: 320 }, () => ({
      f: random(), rise: random() ** 2, vx: random() * 86 - 29,
      size: 1 + 2.1 * random(), delay: random() * .31
    }));
    function breaker(t, x, y, size) {
      // 先聚成一片水雾，浪尖越过石脊，再分裂为细小水滴。
      const age = t % 4.9;
      if (age > 2.8) return;
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(size, size);
      for (let i = 0; i < foam.length; i++) {
        const drop = foam[i];
        const u = age - drop.delay - .3 * drop.f;
        if (u <= 0) continue;
        const dx = drop.f * 62 - 35 + (drop.vx - 27) * u;
        const dy = 23 * (drop.f - .5) - (61 + 119 * drop.rise) * u + 138 * u * u;
        if (dy > 17) continue;
        ctx.globalAlpha = .49 * Math.min(1, u * 10, (17 - dy) / 22);
        const r = drop.size;
        ctx.drawImage(mist, dx, dy, r, r * 1.4);
        if (i % 4 === 0) {
          ctx.globalAlpha *= .31;
          ctx.drawImage(mist, dx - 15, dy - 7, 36, 36);
        }
      }
      ctx.globalAlpha = .73 * Math.sin(Math.PI * age / 2.8) * Math.exp(-.54 * age);
      ctx.drawImage(mist, -76 + age * 9, -47 - age * 4, 128 + age * 33, 75 + age * 3);
      ctx.restore();
    }
    // 每一组白沫用一连串短小、半透明的波峰组成，远处的波距和速度随透视压缩。
    const patches = Array.from({ length: 11 }, (_, i) => ({
      x: 42 + random() * 740, phase: i / 11, offset: random() * tau, speed: .071 + .034 * random()
    }));
    function swell(t, patch) {
      const d = (patch.phase + t * patch.speed) % 1;
      const z = d * d;
      const a = patch.offset;
      const py = 305 + z * 251;
      const px = patch.x + 88 - 191 * d + 14 * Math.sin(a + t);
      const power = Math.sin(Math.PI * d) ** 2 * (.35 + .65 * Math.sin(t * 1.6 + a) ** 2);
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(.18 * Math.cos(a) - .09);
      ctx.scale(.53 + .88 * d, .15 + z);
      for (let j = -90; j <= 90; j += 3) {
        const u = j * .042;
        const ripple = 7 * Math.sin(u + a + t) + 3 * Math.sin(2.9 * u + .9 * t) + Math.sin(8.3 * u - 3 * t);
        const fade = 1 - (j / 90) ** 2;
        ctx.globalAlpha = .076 * power * fade;
        ctx.drawImage(mist, j - 19, ripple - 9, 41, 29);
        ctx.globalAlpha = .27 * fade * power * (.67 + .33 * Math.sin(j * a));
        ctx.drawImage(mist, j - 7, ripple - 3, 18, 6);
      }
      ctx.restore();
    }
    return t => {
      ctx.save();
      ctx.clip(sea);
      for (const patch of patches) swell(t, patch);
      ctx.restore();
      breaker(t + .32, 144, 361, .93);
      breaker(t + 2.87, 240, 409, .69);
      breaker(t + 1.64, 142, 476, .54);

      // 灯塔的透镜转过视线，扫亮崖前的水雾。
      const cycle = t * .88 + .4;
      const facing = Math.cos(cycle);
      const range = 365 * Math.sin(cycle);
      const light = ctx.createLinearGradient(96, 107, 96 + range, 126);
      light.addColorStop(0, '#fff7de');
      light.addColorStop(.34, '#c0e2f650');
      light.addColorStop(1, '#c0e2f600');
      ctx.fillStyle = light;
      for (let i = 1; i <= 9; i++) {
        ctx.globalAlpha = .013 * (1 + facing * .57);
        ctx.beginPath();
        ctx.moveTo(96, 107);
        ctx.lineTo(96 + range, 120 - 6 * i);
        ctx.lineTo(96 + range, 120 + 6 * i);
        ctx.fill();
      }
      ctx.globalAlpha = .19 + .67 * Math.max(0, facing) ** 12;
      ctx.drawImage(mist, 74, 84, 45, 45);
    };

  }
}
