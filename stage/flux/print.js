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
    const scale = Math.max(w / width, h / height);
    // 竖屏对准栖鸟，超宽屏保留上缘供飞羽展开。
    const dx = clamp(w / scale * 0.44 - 575, w / scale - width, 0);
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
  sheet.src = 'stage/flux/print.webp';
  return show;

  function prepare() {
    // 以原画里的悬线为准。鸟展开翅膀时，补出羽毛下原本看不见的五段线。
    const wires = [
      [11, 47, 79, 110, 138, 161, 173, 172, 167, 159, 149, 136, 121, 106, 88, 66, 52, 39],
      [45, 77, 106, 134, 159, 178, 187, 189, 187, 181, 173, 162, 148, 130, 110, 94, 80, 66],
      [80, 111, 138, 163, 184, 198, 207, 210, 208, 204, 197, 188, 177, 158, 138, 121, 107, 92],
      [116, 145, 170, 194, 210, 222, 228, 231, 230, 227, 221, 214, 206, 192, 171, 155, 138, 123],
      [152, 179, 201, 221, 236, 246, 252, 254, 254, 250, 245, 239, 230, 221, 213, 192, 172, 155]
    ];
    function wire(u, i) {
      const a = wires[i];
      const f = clamp(u * .01, 0, 16.999);
      const j = Math.floor(f);
      const p = f - j;
      const slope = k => ((a[k + 1] ?? a[k]) - (a[k - 1] ?? a[k])) / (k === 0 || k === 17 ? 1 : 2);
      return a[j] + (a[j + 1] - a[j]) * p * p * (3 - 2 * p)
        + p * (1 - p) * ((1 - p) * slope(j) - p * slope(j + 1));
    }
    base.drawImage(sheet, 28, 413, 660, 300, 0, 0, 660, 300);
    base.strokeStyle = '#1a1715';
    wires.forEach((_, i) => {
      base.lineWidth = i === 0 ? 2.5 : 2.1;
      base.beginPath();
      for (let k = 0; k <= 660; k += 3) {
        base.lineTo(k, wire(k, i) + .22 * Math.sin(1.3 * k + i) + .1 * Math.sin(k * .3));
      }
      base.stroke();
    });

    function fragment(path, u, v, w, h) {
      const mask = pigment(w, h);
      mask.translate(-u, -v);
      mask.clip(new Path2D(path));
      mask.drawImage(sheet, 0, 0);
      return () => ctx.drawImage(mask.canvas, u, v);
    }
    const head = fragment('M569 108 Q579 105 581 98 C591 78 616 79 624 92 L634 94 623 98 Q616 111 617 120 L593 130Z', 566, 77, 72, 60);
    const breast = fragment('M597 104 Q637 113 601 154 Q585 173 565 172Z', 564, 100, 66, 78);
    const folded = fragment('M603 112 Q586 105 552 129 L467 205 505 180 473 211 Q526 190 574 155 Q615 125 603 112', 461, 104, 150, 112);
    const shoulder = fragment('M607 116 Q601 105 580 117 L559 135 Q603 139 607 116', 551, 103, 61, 39);
    const feet = fragment('M559 167 L588 163 597 175 593 183 580 184 578 175 563 180Z', 554, 161, 47, 27);

    function outline(d, fill, edge, width = 1) {
      const path = new Path2D(d);
      if (fill) {
        ctx.fillStyle = fill;
        ctx.fill(path);
      }
      if (edge) {
        ctx.strokeStyle = edge;
        ctx.lineWidth = width;
        ctx.stroke(path);
      }
    }
    const black = '#0f0d0b';
    const paper = '#eddcbd';
    function tail(angle) {
      ctx.save();
      ctx.translate(555, 163);
      ctx.rotate(angle);
      outline('M16 0 Q-25 37 -92 128 L-42 38 -115 118 Q-65 46 -13 0Z', black);
      outline('M-7 13 Q-33 40 -53 73 M-19 9 L-52 47 M-13 25 L-26 39', null, '#bcad92', 1.25);
      ctx.restore();
    }

    // 单枚飞羽的局部 x 轴由羽根指向羽尖，羽轴和羽片共用同一条弯曲中线。
    function feather(u, v, endX, endY, span, curve, index) {
      const length = Math.hypot(endX - u, endY - v);
      ctx.save();
      ctx.translate(u, v);
      ctx.rotate(Math.atan2(endY - v, endX - u));
      ctx.beginPath();
      ctx.moveTo(0, -span);
      ctx.quadraticCurveTo(length * .77, curve - span, length, 0);
      ctx.bezierCurveTo(length * .81, curve + .88 * span, length * .42, curve + span, 0, span);
      ctx.fillStyle = index % 3 ? black : '#1b1814';
      ctx.fill();
      ctx.strokeStyle = black;
      ctx.lineWidth = .85;
      ctx.stroke();
      ctx.strokeStyle = '#f9eacaab';
      ctx.lineWidth = index % 2 ? 1.3 : 1;
      ctx.beginPath();
      ctx.moveTo(length * .13, span * .58);
      ctx.quadraticCurveTo(length * .45, curve + span * .6, length * .86, curve * .31);
      ctx.stroke();
      ctx.restore();
    }

    // 侧视投影。肘、腕控制翼面，初级飞羽围绕腕部展开，次级飞羽沿尺骨排列。
    const fan = [
      [-112, -93], [-129, -85], [-140, -72], [-147, -58], [-146, -44],
      [-140, -31], [-132, -18], [-119, -7], [-102, -1], [-86, 6], [-71, 9], [-58, 13]
    ];
    function wing(spread, tips, far) {
      ctx.save();
      ctx.translate(far ? 584 : 593, far ? 120 : 123);
      if (far) ctx.transform(.64, 0, -.88 * spread, 1.02, 0, 0);
      const ex = -24 - 8 * spread, ey = 13 - 19 * spread;
      const wx = -48 - 3 * spread, wy = 26 - 83 * spread;
      const shafts = fan.map(([u, v], i) => {
        const q = i / (fan.length - 1);
        const foldedX = -124 + 82 * q;
        const foldedY = 79 - 58 * q;
        const lag = .74 + .26 * q;
        const phase = tips * (1 - lag) + spread * lag;
        const reach = Math.sin(Math.PI * phase);
        const x = foldedX + (u - foldedX) * phase - 18 * reach;
        const y = foldedY + (v - foldedY) * phase;
        return [wx + (ex - wx) * q, wy + (ey - wy) * q, x, y, phase];
      });
      for (let i = shafts.length - 1; i >= 0; i--) {
        const [sx, sy, u, v] = shafts[i];
        feather(sx, sy, u, v, 2.8 + 7.8 * spread, -1 - 9 * spread - 16 * (spread - tips), i);
      }
      // 在外层羽片上刻羽轴，收翅时藏回覆羽下方。
      if (spread > .13) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, (spread - .13) * 2.3);
        ctx.strokeStyle = far ? '#bead8f' : paper;
        shafts.forEach(([sx, sy, u, v, a], i) => {
          const dx = u - sx, dy = v - sy;
          const p = .71 + .13 * Math.sin(i * 2.13);
          ctx.beginPath();
          ctx.moveTo(sx + .25 * dx, sy + .25 * dy);
          ctx.quadraticCurveTo(sx + .62 * dx, sy + .62 * dy + 5 * a, sx + p * dx, sy + p * dy + 2.8 * a);
          ctx.lineWidth = i % 2 ? 1.1 : 1.5;
          ctx.stroke();
        });
        ctx.restore();
      }
      // 覆羽遮住飞羽根部，收拢时原画的羽纹回到体侧。
      ctx.beginPath();
      ctx.moveTo(7, 6);
      ctx.quadraticCurveTo(22, -23, wx, wy - 6);
      ctx.lineTo(wx - 12, wy + 14);
      ctx.quadraticCurveTo(ex - 16, ey + 21, 7, 6);
      ctx.fillStyle = black;
      ctx.fill();
      for (let i = 0; i < 5; i++) {
        const p = i / 5;
        feather(-7, -3, wx - 27 + p * 44, wy + 15 + (ey - wy) * p, 5, 3, i);
      }
      ctx.rotate(spread * 1.09);
      ctx.translate(-593, -123);
      if (spread > .06) shoulder();
      const cover = far ? 0 : clamp(1 - spread * 8, 0, 1);
      if (cover) {
        ctx.globalAlpha = cover;
        folded();
      }
      ctx.restore();
    }

    // 一次短促的两拍。羽尖较腕部滞后 45 毫秒，第二拍幅度较小。
    function flap(s) {
      const beat = p => p > 0 && p < 1 ? Math.sin(p * Math.PI) ** 2 : 0;
      return beat(s / .48) + .78 * beat((s - .42) / .46);
    }
    function bird(t, note, impulse) {
      const s = reduced ? -1 : (t - Math.max(0, strike) + (strike < 0 ? 4.1 : 0)) % 5.4;
      const spread = flap(s);
      const tips = flap(s - .045);
      const lift = -4.6 * spread + 1.7 * flap(s - .22);
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      feet();
      ctx.save();
      ctx.translate(576, 168);
      ctx.rotate(.035 * Math.sin(t * 3) + .063 * spread);
      ctx.scale(1, 1 - lift / 48);
      ctx.translate(-576, -168);
      tail(.034 * Math.sin(t * 2.2) + .23 * flap(s - .126) - .08 * spread);
      if (spread > 0) wing(spread, tips, true);
      outline('M527 188 Q541 122 580 103 Q614 100 610 128 Q606 154 567 174Z', black);
      breast();
      outline('M538 173 Q571 163 589 142 M535 179 Q560 173 581 157 M548 157 L571 139 M547 164 Q564 157 577 138 M556 145 L569 132', null, '#a89475', 1.1);
      ctx.save();
      ctx.translate(593, 119);
      ctx.rotate(-.19 * note + .087 * Math.sin(1.6 * t) + .11 * y - .22 * impulse + .07 * spread);
      ctx.translate(-593, -119);
      head();
      ctx.restore();
      wing(spread, tips, false);
      ctx.restore();
    }
    return (t, impulse) => {
      const beat = (t % 3.4) / 3.4;
      const note = Math.exp(-beat * 8) * Math.sin(beat * tau * 4);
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
          const v = wire(u, row);
          const scale = 1 - j / 14;
          const side = scale * (row === 2 ? 13 : 10);
          ctx.fillStyle = j === 0 ? '#171a11' : '#ceed04';
          ctx.fillRect(u, v - side / 2, side, side);
        }
      }
      bird(t, note, impulse);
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
