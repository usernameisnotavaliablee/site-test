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
    // 竖屏取景中心在小花和花苞之间。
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
  sheet.src = 'stage/bloom/print.webp';
  return show;

  function prepare() {
    // 用未印刷纸面作白点，按各色通道的油墨浓度分离原画。保留花瓣的半透明叶脉。
    const bouquet = 710;
    const layers = new Map();
    function petal(u, v, w, h, path, px, py) {
      const key = [u, v, w, h].join();
      if (!layers.has(key)) {
        const tile = pigment(w, h);
        const ink = base.getImageData(bouquet + u, v, w, h);
        const d = ink.data;
        for (let i = 0; i < d.length; i += 4) {
          const stain = Math.max((221 - d[i + 1]) / 194, (206 - d[i + 2]) / 178);
          const red = (d[i] - d[i + 1] - 28) / 91;
          const a = clamp(Math.max(stain, red * .49) - .019, 0, 1);
          d[i + 3] = a * 255;
          if (!a) continue;
          d[i] = 248 + (d[i] - 248) / a;
          d[i + 1] = 221 + (d[i + 1] - 221) / a;
          d[i + 2] = 206 + (d[i + 2] - 206) / a;
        }
        tile.putImageData(ink, 0, 0);
        layers.set(key, tile.canvas);
      }
      const layer = pigment(w, h);
      layer.translate(-u, -v);
      layer.clip(new Path2D(path));
      layer.drawImage(layers.get(key), u, v);
      return (angle = 0, wide = 1, length = 1) => {
        ctx.save();
        ctx.rotate(angle);
        ctx.scale(wide, length);
        ctx.drawImage(layer.canvas, u - px, v - py);
        ctx.restore();
      };
    }

    // 每片花瓣的局部原点在花托。画外的右半朵由另一侧的完整花瓣补齐。
    const crown = path => petal(512, 0, 393, 442, path, 867, 365);
    const sail = crown('M868 368 C810 324 651 213 587 183 L548 60 692 0 774 11 801 163Z');
    const fan = crown('M868 365 C814 349 813 362 699 357 L540 330 514 178 Q607 146 778 267Z');
    const low = crown('M866 365 Q794 331 684 360 L722 440 830 425Z');
    const heart = crown('M864 368 L750 285 822 323 804 233 858 305 887 233 888 340 900 366 854 381Z');
    const half = path => petal(407, 442, 425, 346, path, 705, 686);
    const tall = half('M707 690 L655 555 701 458 782 446 828 489 819 582 769 633Z');
    const upright = half('M707 688 Q630 661 528 563 L522 460 644 461 Q688 478 708 579Z');
    const side = half('M706 688 L648 657 Q590 628 555 590 L502 552 408 612 461 716 Q611 726 706 688Z');
    const skirt = half('M710 685 Q603 712 461 722 L515 784 Q591 776 710 685Z');
    const calyx = half('M704 696 L601 612 663 649 672 552 704 638 761 573 811 636 766 691 728 694 701 691 654 757 596 739Z');
    const small = path => petal(31, 603, 386, 254, path, 268, 799);
    const tinyLeft = small('M270 802 L119 743 35 742 37 849 201 855Z');
    const tinyRight = small('M265 799 L269 688 381 597 408 635 395 729Z');
    const seeds = small('M267 803 L226 808 136 736 298 643 327 677 314 725 271 774 334 769 280 800 230 852Z');
    const bud = petal(351, 746, 150, 150, 'M464 830 L445 899 349 879 353 764 469 748 499 770 465 821Z', 464, 825);
    const pale = petal(-710, 12, 213, 126, 'M-710 12h213v126h-213Z', -704, 121);
    const carmine = petal(-610, 90, 243, 160, 'M-610 224 L-461 91 -367 91 -367 250 -610 250Z', -599, 236);
    layers.clear();

    // 沿纸纤维方向接续空白区域，原图上的茎和花不再留在底层。
    base.drawImage(sheet, 0, 271, 790, 302, 0, 0, 790, 302);
    base.drawImage(sheet, 0, 283, 780, 307, 0, 634, 780, 307);
    for (const row of [0, 471]) {
      base.drawImage(sheet, 352, 36, 872, 471, 800, row, 872, 471);
    }
    base.drawImage(sheet, 379, 120, 42, 301, 773, 640, 42, 301);
    const wind = (t, u) => {
      const phase = t + u * .00081;
      return .72 * Math.sin(1.22 * phase) + .36 * Math.sin(2.34 * phase + .76)
        + .13 * Math.sin(4.67 * phase + 1.21) + .46 * x;
    };

    // 以三次贝塞尔曲线为静止形状。逐段旋转切向量，保持各段弧长，根部固定。
    function stem(curve, radius, sway, t, impulse, anchored) {
      const [a, b, c, d] = curve;
      const at = (p, i) => (1 - p) ** 3 * a[i] + 3 * p * (1 - p) ** 2 * b[i]
        + 3 * p * p * (1 - p) * c[i] + p ** 3 * d[i];
      const line = new Path2D();
      let u = a[0], v = a[1], angle = 0;
      line.moveTo(u, v);
      const root = wind(t, a[0]);
      const tip = wind(t - .47, d[0]);
      for (let j = 1; j <= 36; j++) {
        const p = j / 36;
        const du = at(p, 0) - at(p - 1 / 36, 0);
        const dv = at(p, 1) - at(p - 1 / 36, 1);
        angle = sway * p * (root * (1 - p) + tip * p + 1.32 * impulse);
        u += du * Math.cos(angle) - dv * Math.sin(angle);
        v += du * Math.sin(angle) + dv * Math.cos(angle);
        // 两端均伸出画面的长茎在中央受风，切断处不会进入视野。
        if (anchored) {
          u = at(p, 0);
          v = at(p, 1) + Math.sin(p * Math.PI) * 175 * angle;
        }
        line.lineTo(u, v);
      }
      const dye = ctx.createLinearGradient(...a, ...d);
      dye.addColorStop(0, '#8a3844b8');
      dye.addColorStop(.48, '#712136c7');
      dye.addColorStop(1, '#540f22d9');
      ctx.strokeStyle = dye;
      ctx.lineWidth = radius;
      ctx.stroke(line);
      ctx.save();
      ctx.setLineDash([3.2, 6.8, 1.6, 13.5, 8.7, 3.4, 1.3, 6.6]);
      ctx.lineWidth = radius * .86;
      ctx.strokeStyle = '#fbd4b834';
      ctx.stroke(line);
      ctx.setLineDash([]);
      ctx.translate(-.21 * radius, 0);
      ctx.strokeStyle = '#f3aa8caa';
      ctx.lineWidth = .18 * radius;
      ctx.stroke(line);
      ctx.restore();
      return { u, v, angle, flutter: wind(t - .69, d[0]) + impulse + .18 * Math.sin(6 * t + d[1]) };
    }

    function flower(node, open) {
      ctx.save();
      ctx.translate(node.u, node.v);
      ctx.rotate(node.angle * .82);
      // 花头略微俯仰，外层花瓣在阵风之后张合。
      ctx.scale(1, Math.cos(.29 + .17 * node.flutter));
      open(node.flutter);
      ctx.restore();
    }
    return (t, impulse) => {
      ctx.save();
      ctx.translate(bouquet, 0);
      ctx.lineCap = 'round';
      const stalk = (curve, size, bend, anchored) => stem(curve, size, bend, t, impulse, anchored);
      const narrow = clamp((890 - (right - left)) / 470, 0, 1);
      ctx.translate(150 * narrow, 941);
      const scale = 1 - .29 * narrow;
      ctx.scale(scale, scale);
      ctx.translate(-150 * narrow, -941);
      stalk([[-751, 958], [-504, 673], [-404, 949], [-60, 969]], 3.6, -.28, true);
      stalk([[289, 964], [-53, 869], [-226, 521], [-591, 963]], 3.2, .32, true);
      stalk([[-420, 970], [-100, 876], [-89, 789], [505, 981]], 4.5, .19, true);
      stalk([[719, 964], [792, 836], [920, 840], [1179, 668]], 4.2, -.21, true);
      stalk([[702, 962], [789, 924], [888, 930], [1133, 635]], 4.1, .28, true);
      const pod = stalk([[698, 963], [592, 815], [494, 845], [464, 825]], 4.7, .23);
      const little = stalk([[509, 978], [388, 907], [304, 865], [268, 799]], 4.6, .23);
      const mid = stalk([[731, 966], [780, 812], [739, 734], [705, 686]], 5.2, .22);
      const high = stalk([[697, 956], [738, 698 - 80 * narrow], [947, 591 - 304 * narrow], [867, 365 - 424 * narrow]], 6.2, .19 - .066 * narrow);
      flower(pod, f => bud(.09 * f));
      flower(little, f => {
        tinyLeft(.083 * f);
        tinyRight(-.096 * f);
        seeds(.023 * f);
      });
      flower(mid, f => {
        skirt(.117 * f);
        tall(-.06 * f);
        upright(.01 + .031 * f);
        side(-.029 + .072 * f);
        calyx(.024 * f);
      });
      flower(high, f => {
        low(.04 + .083 * f);
        sail(-.01 + .054 * f);
        sail(.55 - .044 * f, .88, 1.03);
        fan(.055 * f, -1, .97);
        low(.13 - .095 * f, -1.1, 1.1);
        fan(-.01 - .046 * f);
        heart(.018 * f);
        heart(-.02 * f, -.93, .86);
      });

      // 花粉从花托附近向上飘散。
      ctx.fillStyle = '#863b3a';
      for (let i = 0; i < 49; i++) {
        const p = (t * .18 + i * .618) % 1;
        const head = [little, mid, high][i % 3];
        const dx = -p * (180 + i * 9) + 46 * (wind(t, i * 9) + impulse) * p;
        const dy = -p * (130 + (i * 41) % 480) + 13 * Math.sin(7 * p + i);
        ctx.globalAlpha = Math.sin(Math.PI * p) * .48;
        ctx.beginPath();
        ctx.arc(head.u + dx, head.v + dy, .9 + i % 3, 0, tau);
        ctx.fill();
      }
      ctx.restore();
      const draft = wind(t, 250) + 1.45 * impulse;
      ctx.save();
      ctx.translate(Math.max(5, left + 10) + 20 * draft, 125 + 25 * Math.sin(.86 * t));
      ctx.scale(1 - .51 * narrow, 1 - .51 * narrow);
      pale(.1 * draft);
      ctx.translate(121 + 28 * draft, 109 + 19 * Math.sin(t + 1));
      carmine(.13 * wind(t - .5, 150));
      ctx.restore();
      // 离枝的花瓣随气流翻面，翻到侧面时只剩一线。
      for (let i = 0; i < 7; i++) {
        const p = (t * (.069 + (i % 3) * .012) + i * .47) % 1;
        const depth = Math.sin(2 * tau * p + i);
        const u = right - (right - left) * ((i * .3819) % .56 + p * .53);
        const v = p * 1330 - 198;
        const size = (.31 + .09 * depth) * (i % 3 ? .79 : 1.31) * (1 - .31 * narrow);
        ctx.save();
        ctx.translate(u + 57 * draft + 54 * Math.cos(t * 1.64 + i), v + depth * 21 + 25 * y);
        ctx.globalAlpha = .63 + .24 * depth;
        const draw = i % 2 ? pale : carmine;
        draw(.87 * Math.cos(t + i) + i + impulse, size, size * Math.cos(2.22 * t + i));
        ctx.restore();
      }
    };
  }
}
