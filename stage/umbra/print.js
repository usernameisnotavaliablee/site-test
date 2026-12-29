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
  let drawMotion;

  function size() {
    const ratio = Math.min(3, devicePixelRatio || 1, 3840 / art.clientWidth);
    const w = surface.width = Math.round(art.clientWidth * ratio);
    const h = surface.height = Math.round(art.clientHeight * ratio);
    const scale = Math.max(w / width, Math.min(h / height, w / 606));
    // 竖屏至少容纳原画的 606 像素，张开时能看到指节。
    const dx = clamp(w / scale * .416 - 1232, w / scale - width, 0);
    ctx.setTransform(scale, 0, 0, scale, dx * scale, 0);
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
    // 竖屏保留手掌，空白纸面从插画下缘向下延伸。
    const paperHeight = surface.height / ctx.getTransform().a;
    for (let v = height - 1; v < paperHeight; v += 263) {
      ctx.drawImage(base.canvas, 0, 677, width, 264, 0, v, width, 264);
    }
    ctx.save();
    drawMotion(time);
    ctx.restore();
    if (!reduced) raf = requestAnimationFrame(render);
  }

  function show(value) {
    if (active === value) return;
    active = value;
    if (active) { time = 0; strike = -10; }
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
    section.addEventListener('click', () => { strike = time; });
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
  sheet.src = 'stage/umbra/print.webp';
  return show;

  function prepare() {
    // 局部原点在纸面 (932, 0)。原画是捏合姿势，角度以该姿势为零，单位为弧度。
    const origin = 932;
    const ink = pigment(740, 631);
    const pixels = base.getImageData(origin, 0, 740, 631);
    const data = pixels.data;
    for (let i = 0; i < data.length; i += 4) {
      // 去掉裁片边缘的朱砂，留下指腹细小的网点。
      const red = data[i] - data[i + 1];
      if (red > 52) {
        data[i + 3] = 255 * clamp((115 - red) / 63, 0, 1);
        data[i] -= red * .6;
      }
    }
    ink.putImageData(pixels, 0, 0);
    const shade = pigment(740, 631);
    for (let i = 0; i < data.length; i += 4) {
      for (let j = i; j < i + 3; j++) data[j] = data[j] * .71 + 3;
    }
    shade.putImageData(pixels, 0, 0);
    function cut(path, u, v, w, h, source = ink) {
      const part = pigment(w, h);
      part.translate(-u, -v);
      part.clip(new Path2D(path));
      part.drawImage(source.canvas, 0, 0);
      if (u + w > 740) {
        part.translate(1480, 0);
        part.scale(-1, 1);
        part.drawImage(source.canvas, 0, 0);
      }
      return () => ctx.drawImage(part.canvas, u, v);
    }
    // 食指的近节、中节、末节共用关节周围的皮肤，弯曲时重叠。
    const proximal = cut('M502 97 Q511 47 558 30 L810 123 810 321 659 311 Q639 237 595 202 L507 138Z', 500, 28, 310, 294);
    const middle = cut('M382 120 L418 78 543 45 C579 66 577 118 535 151 Q479 173 423 162 Q390 162 382 120', 380, 42, 200, 130);
    const tip = cut('M290 133 L411 86 Q442 108 434 161 Q396 182 348 185 Q316 186 298 167 Q286 150 290 133', 284, 85, 155, 105);
    const palm = cut('M570 48 L810 146 810 658 Q654 588 583 523 Q548 476 527 436 L520 293 Q491 245 533 140Z', 500, 45, 310, 616);
    const thenar = cut('M503 382 Q587 380 617 349 Q638 316 657 283 L810 180 810 552 641 549 Q586 531 522 475Z', 502, 175, 308, 380);
    const thumb = cut('M405 327 Q442 318 552 362 Q605 370 650 326 L634 478 599 514 Q521 461 412 439 Q402 409 405 327', 388, 310, 265, 208);
    const nail = cut('M292 347 Q320 313 361 316 Q405 309 444 327 C467 371 453 412 426 443 L281 396Z', 280, 307, 183, 136);

    const knuckle = cut('M510 97 Q520 53 550 42 Q561 36 581 48 L689 102 697 235 Q647 233 581 188 Q519 151 510 97', 507, 35, 193, 202, shade);
    const folded = cut('M522 154 C502 175 483 230 490 253 L555 384 671 384 697 281 C659 237 671 201 522 154', 484, 151, 216, 236);
    const second = cut('M382 120 L418 78 Q503 54 528 53 C560 57 573 110 535 151 Q479 173 423 162 Q390 162 382 120', 380, 42, 200, 130, shade);
    const last = cut('M290 133 L411 86 Q442 108 434 161 Q396 182 348 185 Q316 186 298 167 Q286 150 290 133', 280, 85, 164, 105, shade);

    // 空出的纸纹和日轮下缘取自同一张纸的另一侧，保留粗糙的印边。
    base.save();
    base.beginPath();
    base.rect(1134, 0, 540, 635);
    base.clip();
    base.drawImage(sheet, 114, 180, 540, 635, 1134, 0, 540, 635);
    base.beginPath();
    base.rect(1134, 0, 500, 504);
    base.clip();
    base.translate(2390, 0);
    base.scale(-1, 1);
    base.drawImage(sheet, 0, 0);
    base.restore();
    base.drawImage(sheet, 15, 500, 170, 96, 1365, 452, 170, 96);
    base.save();
    base.beginPath();
    base.moveTo(1134, 0);
    base.lineTo(1672, 0);
    base.lineTo(1672, 235);
    base.lineTo(1508, 314);
    base.lineTo(1415, 426);
    base.lineTo(1134, 419);
    base.clip();
    base.drawImage(sheet, 792, 0, 336, 254, 1134, 0, 336, 254);
    base.drawImage(sheet, 863, 125, 268, 193, 1134, 254, 268, 193);
    base.drawImage(sheet, 837, 0, 290, 216, 1402, 254, 290, 216);
    base.drawImage(sheet, 920, 111, 210, 254, 1470, 0, 210, 254);
    base.restore();
    const moon = pigment(174, 174);
    moon.translate(87, 87);
    moon.beginPath();
    moon.arc(0, 0, 85.5, 0, tau);
    moon.clip();
    moon.drawImage(sheet, -origin - 300, -257);
    // 补上被指腹遮住的两小段月缘。
    moon.drawImage(sheet, 1178, 264, 111, 34, -42, 55, 111, 34);
    moon.drawImage(sheet, 1180, 205, 112, 27, -39, -87, 112, 27);

    function turn(u, v, angle) {
      ctx.translate(u, v);
      ctx.rotate(angle);
      ctx.translate(-u, -v);
    }
    // 背面三指从掌指关节逐节屈曲。投影长度在指向观察者时缩短。
    function curl(u, v, scale, flex) {
      ctx.save();
      ctx.translate(u, v);
      ctx.scale(scale, scale);
      ctx.rotate(-.24 - .81 * flex);
      ctx.translate(-658, -179);
      ctx.save();
      ctx.translate(543, 95);
      ctx.rotate(.28 - .99 * flex);
      ctx.scale(1 - .26 * flex, 1);
      ctx.translate(-543, -95);
      second();
      turn(413, 126, -.11 - .92 * flex);
      last();
      ctx.restore();
      knuckle();
      ctx.restore();
    }
    const ease = v => {
      const a = clamp(v, 0, 1);
      return a * a * (3 - 2 * a);
    };
    return t => {
      const s = reduced ? 4 : (t - Math.max(strike, 0)) % 8.6;
      const bend = (start, end, release) =>
        ease((s - start) / (end - start)) - ease((s - release) / 2.1);
      const close = bend(1.1, 3.45, 5.84);
      const thumbFlex = bend(1.37, 3.62, 5.66);
      const lift = bend(3.52, 4.82, 5.1);
      const appear = bend(.32, 2.36, 6.12);
      const reach = 1 - bend(.4, 3.46, 5.92);
      ctx.translate(origin + 45 * reach - 8 * lift + 5 * x, 12 * reach - 9 * lift);
      turn(733, 402, .028 * reach + .036 * lift - .018 * y);
      palm();
      // 小指先合、食指最后触月。各指骨随掌心移动。
      ctx.save();
      const edge = 354 * bend(1.68, 2.58, 5.77);
      ctx.beginPath();
      ctx.moveTo(137 + edge, 120);
      ctx.lineTo(137 + edge, 252);
      ctx.lineTo(196 + edge, 382);
      ctx.lineTo(730, 426);
      ctx.lineTo(730, 50);
      ctx.closePath();
      ctx.clip();
      curl(705, 316, .72, bend(.20, 2.1, 6.42));
      curl(683, 270, .87, bend(.38, 2.38, 6.25));
      curl(665, 215, .98, bend(.61, 2.56, 6.1));
      ctx.restore();
      ctx.globalAlpha = bend(1.75, 2.6, 6.02);
      folded();
      ctx.globalAlpha = 1;
      thenar();
      if (appear > 0) {
        ctx.save();
        ctx.translate(300 - 45 * reach, 257 - 12 * reach + 24 * (1 - appear));
        ctx.globalAlpha = ease(appear * 1.6);
        const radius = 87 * Math.sqrt(appear);
        ctx.drawImage(moon.canvas, -radius, -radius, 2 * radius, 2 * radius);
        ctx.restore();
      }
      ctx.save();
      turn(640, 390, -.27 * (1 - thumbFlex));
      thumb();
      turn(431, 383, -.24 * (1 - bend(1.69, 3.52, 5.81)));
      nail();
      ctx.restore();
      ctx.save();
      turn(667, 195, .09 * (1 - close));
      proximal();
      turn(545, 96, .20 * (1 - bend(1.32, 3.55, 5.71)));
      middle();
      turn(411, 127, .15 * (1 - bend(1.82, 3.41, 5.54)));
      tip();
      ctx.restore();
    };
  }
}
