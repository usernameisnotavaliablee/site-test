'use strict';

// 博客置顶图。静态 SVG 已经画好一颗珠子，首次接触时才还原纸上的线稿。
(() => {
  const svg = document.querySelector('.featured-cover #pf-root');
  const orb = svg?.querySelector('#pf-psf-orb-clip circle');
  if (!orb) return;
  const card = svg.closest('a');
  const layers = [svg.querySelector('#pf-sphere'), svg.querySelector('#pf-surface')];
  const [warm, cool, ink, thick] = svg.querySelectorAll('.psf-live-stroke');
  const sketch = svg.querySelector('#pf-zone-sdf-field > path:last-child');
  const field = svg.querySelectorAll('defs > path[id^="pf-psf-iso-p"], #pf-zone-sdf-field > path[class^="psf-iso-"]');
  const ox = orb.cx.baseVal.value, oy = orb.cy.baseVal.value, r = orb.r.baseVal.value;
  const { width, height } = svg.viewBox.baseVal;
  const square = r * r;
  let cx = ox, cy = oy, original, pointer, pending = 0, dragged = false;

  // 热区单独覆盖圆面。卡片其余部分照常点按、选择或滚动。
  const grip = document.createElement('span');
  grip.dataset.bead = '';
  grip.setAttribute('aria-hidden', 'true');
  grip.style.width = 200 * r / width + '%';
  grip.style.height = 200 * r / height + '%';
  svg.parentNode.append(grip);
  card.classList.add('has-bead');
  card.setAttribute('aria-description', '玻璃珠可拖动，也可以按方向键移动，Home 复位，回车阅读文章。');

  function place() {
    grip.style.left = 100 * (cx - r) / width + '%';
    grip.style.top = 100 * (cy - r) / height + '%';
    for (const node of layers) {
      node.setAttribute('transform', 'translate(' + cx + ' ' + cy + ') rotate(-9) scale(' + r + ')');
    }
    orb.setAttribute('cx', cx);
    orb.setAttribute('cy', cy);
  }
  place();

  // q 为半径归一化后的距离平方。沿用原海报的球面曲率，边界处位移与色散都归零。
  const bend = q => .81 * (1 - q) ** 1.72;
  function flatten(x, y) {
    const dx = x - ox, dy = y - oy;
    const q = (dx * dx + dy * dy) / square;
    if (q >= 1) return [x, y];
    // 原图里的点已经被放大，反求未折射的半径。始终从这份底稿绘制，拖动不累计变形。
    let lo = 0, hi = 1;
    for (let i = 0; i < 16; i++) {
      const k = (lo + hi) / 2;
      if (k * (1 + bend(q * k * k)) > 1) hi = k;
      else lo = k;
    }
    return [ox + dx * lo, oy + dy * lo];
  }

  function readOriginal() {
    const lines = Array.from(field, node => {
      // 等距线由 M、Q、Z 组成，保留原曲线，仅移动落在圆珠下方的控制点。
      const parts = node.getAttribute('d').split(/(-?[\d.]+,-?[\d.]+)/g);
      const points = [];
      for (let i = 1; i < parts.length; i += 2) {
        const [x, y] = flatten(...parts[i].split(',').map(Number));
        points.push({ i, x, y, flat: pair(x, y) });
      }
      return { node, parts, points };
    });
    // 这幅海报的笔迹只有绝对 M 和 C。逐段采样，避免为每个点从头遍历整条路径。
    const values = ink.getAttribute('d').match(/-?[\d.]+/g).map(Number);
    const points = [flatten(values[0], values[1])];
    for (let i = 0; i + 7 < values.length; i += 6) {
      const [x0, y0, x1, y1, x2, y2, x3, y3] = values.slice(i, i + 8);
      const length = Math.hypot(x1 - x0, y1 - y0) + Math.hypot(x2 - x1, y2 - y1) + Math.hypot(x3 - x2, y3 - y2);
      const count = Math.ceil(length / 1.5);
      for (let j = 1; j <= count; j++) {
        const t = j / count, u = 1 - t;
        const a = u ** 3, b = 3 * u * u * t, c = 3 * u * t * t, d = t ** 3;
        points.push(flatten(a * x0 + b * x1 + c * x2 + d * x3, a * y0 + b * y1 + c * y2 + d * y3));
      }
    }
    const paths = [...field, ink, sketch, thick, warm, cool].map(node => [node, node.getAttribute('d')]);
    return { lines, points, paths };
  }

  function prepare() {
    original ??= readOriginal();
  }
  grip.addEventListener('pointerenter', prepare, { once: true });
  card.addEventListener('focus', prepare, { once: true });

  function pair(x, y) {
    return Math.round(x * 100) / 100 + ',' + Math.round(y * 100) / 100;
  }

  function paint() {
    pending = 0;
    prepare();
    place();
    if (cx === ox && cy === oy) {
      for (const [node, path] of original.paths) node.setAttribute('d', path);
      return;
    }
    for (const { node, parts, points } of original.lines) {
      for (const { i, x, y, flat } of points) {
        const dx = x - cx, dy = y - cy, q = (dx * dx + dy * dy) / square;
        if (q >= 1) parts[i] = flat;
        else {
          const k = bend(q);
          parts[i] = pair(x + k * dx, y + k * dy);
        }
      }
      node.setAttribute('d', parts.join(''));
    }
    const middle = [], red = [], blue = [];
    for (const [x, y] of original.points) {
      const dx = x - cx, dy = y - cy, q = (dx * dx + dy * dy) / square;
      if (q >= 1) {
        const p = pair(x, y);
        middle.push(p);
        red.push(p);
        blue.push(p);
      } else {
        const u = bend(q), split = .071 * 5.38 * q * (1 - q);
        middle.push(pair(x + dx * u, y + dy * u));
        red.push(pair(x + dx * (u + split), y + dy * (u + split)));
        blue.push(pair(x + dx * (u - split), y + dy * (u - split)));
      }
    }
    const d = 'M' + middle.join('L');
    for (const path of [ink, thick, sketch]) path.setAttribute('d', d);
    warm.setAttribute('d', 'M' + red.join('L'));
    cool.setAttribute('d', 'M' + blue.join('L'));
  }

  function move(x, y) {
    // 以 800 × 500 画稿为准，给上下标尺各留 32 个单位。
    const nextX = Math.max(r + 12, Math.min(width - r - 12, x));
    const nextY = Math.max(r + 32, Math.min(height - r - 32, y));
    if (nextX === cx && nextY === cy) return;
    cx = nextX;
    cy = nextY;
    if (!pending) pending = requestAnimationFrame(paint);
  }

  // 在任意书写进度抓起时都能看清折射，松开后从完整字样接回原循环。
  function showInk() {
    for (const stroke of [ink, thick, warm, cool]) {
      for (const animation of stroke.getAnimations()) {
        // 第 66% 到 84% 是完整笔迹的停留段。
        animation.currentTime = animation.effect.getTiming().duration * .675;
      }
    }
  }

  function point(event) {
    return new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.getScreenCTM().inverse());
  }
  grip.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0 || pointer) return;
    const p = point(event);
    pointer = { id: event.pointerId, left: event.clientX, top: event.clientY, dx: p.x - cx, dy: p.y - cy };
    dragged = false;
    grip.setPointerCapture(event.pointerId);
  });
  card.addEventListener('dragstart', event => {
    if (pointer) event.preventDefault();
  });
  grip.addEventListener('pointermove', event => {
    if (event.pointerId !== pointer?.id) return;
    if (!dragged) {
      if (Math.hypot(event.clientX - pointer.left, event.clientY - pointer.top) < 4) return;
      dragged = true;
      card.classList.add('is-dragging');
      showInk();
    }
    const p = point(event);
    move(p.x - pointer.dx, p.y - pointer.dy);
  });
  function release(event) {
    if (!pointer || (event.type !== 'blur' && event.pointerId !== pointer.id)) return;
    if (grip.hasPointerCapture(pointer.id)) grip.releasePointerCapture(pointer.id);
    pointer = null;
    card.classList.remove('is-dragging');
  }
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) grip.addEventListener(name, release);
  window.addEventListener('blur', release);
  // 只拦截本次拖动合成的 click，保留单击与键盘访问原链接。
  card.addEventListener('pointerdown', () => { if (!pointer) dragged = false; }, true);
  card.addEventListener('click', event => {
    if (dragged && event.detail) event.preventDefault();
    dragged = false;
  }, true);
  card.addEventListener('keydown', event => {
    if (event.altKey || event.metaKey || event.ctrlKey || pointer) return;
    const delta = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    if (event.key === 'Home') move(ox, oy);
    else if (delta) move(cx + 16 * delta[0], cy + 16 * delta[1]);
    else return;
    event.preventDefault();
    showInk();
  });
})();
