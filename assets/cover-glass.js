'use strict';

// 博客置顶图。SVG 保留原画和书写时序，玻璃珠对其下的纸面逐通道取色。
(() => {
  const svg = document.querySelector('.featured-cover #pf-root');
  const orb = svg?.querySelector('#pf-psf-orb-clip circle');
  if (!orb) return;
  const card = svg.closest('a');
  const layers = [svg.querySelector('#pf-sphere'), svg.querySelector('#pf-surface')];
  const [warm, cool, ink, thick] = svg.querySelectorAll('.psf-live-stroke');
  const sketch = svg.querySelector('#pf-zone-sdf-field > path:last-child');
  const fieldSelector = 'defs > path[id^="pf-psf-iso-p"], #pf-zone-sdf-field > path[class^="psf-iso-"]';
  const ox = orb.cx.baseVal.value, oy = orb.cy.baseVal.value, r = orb.r.baseVal.value;
  const { width, height } = svg.viewBox.baseVal;
  const host = svg.parentElement;
  const S = 3, D = r * 2 * S, R = D / 2;
  let cx = ox, cy = oy, pointer, pending = 0, dragged = false;
  const lens = document.createElement('canvas');
  const source = document.createElement('canvas');
  lens.width = source.width = lens.height = source.height = D;
  const ctx = lens.getContext('2d');
  const sample = source.getContext('2d', { willReadFrequently: true });
  if (!ctx || !sample) return;
  let frame, indices, weights;
  let paper, pen, lastX, lastY, lastDash, lastAlpha;

  // 海报以 800 × 500 为坐标系。反查原图的径向位移，中心放大 1.81 倍，珠缘回到原位置。
  function inverse(q, steps = 23) {
    let lo = 0, hi = 1;
    for (let i = 0; i < steps; i++) {
      const k = (lo + hi) / 2;
      if (k * (1 + .81 * (1 - q * k * k) ** 1.72) > 1) hi = k;
      else lo = k;
    }
    return (lo + hi) / 2;
  }

  function flatten(x, y) {
    const dx = x - ox, dy = y - oy;
    const q = (dx * dx + dy * dy) / (r * r);
    if (q >= 1) return [x, y];
    const k = inverse(q, 16);
    return [ox + dx * k, oy + dy * k];
  }

  function pair(x, y) {
    return Math.round(x * 100) / 100 + ',' + Math.round(y * 100) / 100;
  }

  // 无脚本海报已画入折射。只还原一次底稿，后续每帧从同一份原图取样。
  function unbend(d) {
    return d.replace(/(-?[\d.]+),(-?[\d.]+)/g, (_, x, y) => pair(...flatten(+x, +y)));
  }

  function inkPath() {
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
    const d = 'M' + points.map(p => pair(...p)).join('L');
    const arc = [0];
    for (let i = 1; i < points.length; i++) {
      const [x, y] = points[i], [px, py] = points[i - 1];
      arc.push(arc[i - 1] + Math.hypot(x - px, y - py));
    }
    return { d, points, arc, length: arc[arc.length - 1], full: new Path2D(d) };
  }

  // 直接按弧长截取笔迹，避免 WebKit 缩放画布时虚线偏移与 SVG 的进度不一致。
  function drawInk(dash) {
    if (dash >= 1000) return;
    if (dash <= 0) return sample.stroke(pen.full);
    const { points, arc, length } = pen;
    const end = length * (1 - dash / 1000);
    sample.beginPath();
    sample.moveTo(...points[0]);
    for (let i = 1; i < points.length; i++) {
      const [x, y] = points[i];
      if (arc[i] > end) {
        const [px, py] = points[i - 1];
        const t = (end - arc[i - 1]) / (arc[i] - arc[i - 1]);
        sample.lineTo(px + t * (x - px), py + t * (y - py));
        break;
      }
      sample.lineTo(x, y);
    }
    sample.stroke();
  }

  // 直接从整张 SVG 建立底图，保留十字网格、纸纹、色块、标尺和小字。
  async function preparePaper(path) {
    const copy = svg.cloneNode(true);
    for (const node of copy.querySelectorAll('#pf-sphere, #pf-surface, #pf-psf-stroke-layer')) node.remove();
    for (const node of copy.querySelectorAll(fieldSelector)) node.setAttribute('d', unbend(node.getAttribute('d')));
    copy.querySelector('#pf-zone-sdf-field > path:last-child').setAttribute('d', path);
    copy.querySelector('style').textContent += '\n* { animation: none !important; }';
    copy.setAttribute('width', width * S);
    copy.setAttribute('height', height * S);
    const image = new Image();
    image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(copy));
    await image.decode();
    const sheet = document.createElement('canvas');
    sheet.width = width * S;
    sheet.height = height * S;
    sheet.getContext('2d', { willReadFrequently: true }).drawImage(image, 0, 0);
    // 先检查跨源读取限制，失败时保留原有 SVG。
    sample.drawImage(sheet, 0, 0);
    sample.getImageData(0, 0, 1, 1);
    return sheet;
  }

  // 预存对照页同一张取样表。中心和边界处三个通道重合。
  function prepareLens() {
    frame = ctx.createImageData(D, D);
    indices = new Uint32Array(D * D * 3);
    weights = new Uint8Array(D * D * 6);
    const n = 8192;
    const table = Float32Array.from({ length: n + 1 }, (_, i) => inverse(i / n));
    // 预先算出三个通道的左上像素与双线性权重，拖动时只换底图。
    for (let y = 0, p = 0; y < D; y++) {
      for (let x = 0; x < D; x++, p++) {
        const u = x + .5 - R, v = y + .5 - R;
        const q = (u * u + v * v) / (R * R);
        if (q >= 1) continue;
        frame.data[p * 4 + 3] = 255;
        const k = table[Math.round(q * n)], offset = .072 * q * (1 - q);
        for (let c = 0; c < 3; c++) {
          const scale = k + (1 - c) * offset;
          const sx = Math.min(D - 1, Math.max(0, R - .5 + u * scale));
          const sy = Math.min(D - 1, Math.max(0, R - .5 + v * scale));
          const i = Math.min(D - 2, Math.floor(sx)), j = Math.min(D - 2, Math.floor(sy));
          const a = p * 3 + c;
          indices[a] = (j * D + i) * 4 + c;
          weights[2 * a] = Math.round((sx - i) * 255);
          weights[2 * a + 1] = Math.round((sy - j) * 255);
        }
      }
    }
  }

  function refract() {
    const pixels = sample.getImageData(0, 0, D, D).data;
    const out = frame.data;
    for (let dst = 0, src = 0; dst < out.length; dst += 4, src += 3) {
      if (!out[dst + 3]) continue;
      for (let c = 0; c < 3; c++) {
        const a = indices[src + c], b = a + D * 4;
        const fx = weights[2 * (src + c)], fy = weights[2 * (src + c) + 1];
        const top = pixels[a] * (255 - fx) + pixels[a + 4] * fx;
        const bottom = pixels[b] * (255 - fx) + pixels[b + 4] * fx;
        out[dst + c] = (top * (255 - fy) + bottom * fy) / (255 * 255);
      }
    }
    ctx.putImageData(frame, 0, 0);
  }

  function inkChanged(dash, alpha) {
    if (alpha !== lastAlpha) return true;
    if (!alpha || dash === lastDash) return false;
    // 本帧新增一段笔画。如果末端到珠缘的距离大于这段弧长，整段都在珠外。
    const tip = ink.getPointAtLength((1 - dash / 1000) * pen.length);
    const advance = Math.abs(dash - lastDash) * pen.length / 1000;
    return Math.hypot(tip.x - cx, tip.y - cy) <= r + 3 + advance;
  }

  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  function schedule() {
    if (!pending && paper && !document.hidden && !host.classList.contains('is-offscreen')) {
      pending = requestAnimationFrame(paint);
    }
  }

  function paint() {
    pending = 0;
    const style = getComputedStyle(ink);
    const dash = parseFloat(style.strokeDashoffset), alpha = +style.opacity;
    if (cx !== lastX || cy !== lastY || inkChanged(dash, alpha)) {
      const left = Math.round(cx * S) - R, top = Math.round(cy * S) - R;
      sample.setTransform(1, 0, 0, 1, 0, 0);
      sample.globalAlpha = 1;
      sample.drawImage(paper, left, top, D, D, 0, 0, D, D);
      // 与珠外共用 CSS 动画的实际进度，暂停和恢复时也从相同弧长书写。
      sample.setTransform(S, 0, 0, S, -left, -top);
      sample.globalAlpha = alpha;
      drawInk(dash);
      refract();
      if (cx !== lastX || cy !== lastY) place();
      lastX = cx; lastY = cy;
    }
    lastDash = dash; lastAlpha = alpha;
    if (!reduced.matches && !card.classList.contains('is-dragging')) schedule();
  }

  // 热区单独覆盖圆面。卡片其余部分照常点按、选择或滚动。
  const grip = document.createElement('span');
  grip.dataset.bead = '';
  grip.setAttribute('aria-hidden', 'true');
  grip.style.width = 200 * r / width + '%';
  grip.style.height = 200 * r / height + '%';

  function place() {
    grip.style.left = 100 * (cx - r) / width + '%';
    grip.style.top = 100 * (cy - r) / height + '%';
    for (const node of layers) {
      node.setAttribute('transform', 'translate(' + cx + ' ' + cy + ') rotate(-9) scale(' + r + ')');
    }
    lens.style.left = grip.style.left;
    lens.style.top = grip.style.top;
  }

  async function init() {
    pen = inkPath();
    try {
      paper = await preparePaper(pen.d);
    } catch {
      // 浏览器限制 Canvas 读取时，保留原生 SVG 和文章链接。
      return;
    }
    prepareLens();
    for (const node of svg.querySelectorAll(fieldSelector)) node.setAttribute('d', unbend(node.getAttribute('d')));
    for (const node of [warm, cool, thick]) node.remove();
    for (const node of [ink, sketch]) node.setAttribute('d', pen.d);
    sample.lineWidth = +ink.getAttribute('stroke-width');
    sample.strokeStyle = ink.getAttribute('stroke');
    sample.lineJoin = sample.lineCap = 'round';

    // 折射后的圆面位于纸张和原有 SVG 高光之间。拖动热区仍然只覆盖圆内。
    const light = svg.cloneNode(false);
    light.removeAttribute('id');
    light.classList.add('bead-light');
    light.append(...layers);
    lens.className = 'bead-lens';
    lens.setAttribute('aria-hidden', 'true');
    lens.style.width = grip.style.width;
    lens.style.height = grip.style.height;
    host.append(lens, light, grip);
    card.classList.add('has-bead');
    card.setAttribute('aria-description', '玻璃珠可拖动，也可以按方向键移动，Home 复位，回车阅读文章。');
    paint();
    new MutationObserver(schedule).observe(host, { attributes: true, attributeFilter: ['class'] });
    document.addEventListener('visibilitychange', schedule);
    reduced.addEventListener('change', schedule);
  }

  // 列表或筛选隐藏封面时无需生成位图。
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      observer.disconnect();
      init();
    }, { rootMargin: '240px' });
    observer.observe(host);
  } else {
    init();
  }

  function move(x, y) {
    // 以 800 × 500 画稿为准，给上下标尺各留 32 个单位。
    const nextX = Math.max(r + 12, Math.min(width - r - 12, x));
    const nextY = Math.max(r + 32, Math.min(height - r - 32, y));
    if (nextX === cx && nextY === cy) return;
    cx = nextX;
    cy = nextY;
    schedule();
  }

  // 在任意书写进度抓起时都能看清折射，松开后从完整字样接回原循环。
  function showInk() {
    for (const animation of ink.getAnimations()) {
      animation.currentTime = animation.effect.getTiming().duration * .675;
    }
    schedule();
  }

  function point(event) {
    return new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.getScreenCTM().inverse());
  }
  grip.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0 || pointer) return;
    const p = point(event);
    pointer = { id: event.pointerId, left: event.clientX, top: event.clientY, x: cx, y: cy, dx: p.x - cx, dy: p.y - cy };
    dragged = false;
    grip.setPointerCapture(event.pointerId);
  });
  card.addEventListener('dragstart', event => {
    if (pointer) event.preventDefault();
  });
  grip.addEventListener('pointermove', event => {
    if (event.pointerId !== pointer?.id) return;
    if (!dragged) {
      const dx = event.clientX - pointer.left, dy = event.clientY - pointer.top;
      // 浏览器接管纵滚前也会发出 pointermove。触屏先横拖，抓住后可沿任意方向移动。
      if (event.pointerType === 'touch') {
        if (Math.abs(dx) < 8 || Math.abs(dx) <= Math.abs(dy)) return;
      } else if (Math.hypot(dx, dy) < 4) return;
      dragged = true;
      card.classList.add('is-dragging');
      showInk();
    }
    const p = point(event);
    move(p.x - pointer.dx, p.y - pointer.dy);
  });
  function release(event) {
    if (!pointer || (event.type !== 'blur' && event.pointerId !== pointer.id)) return;
    if (dragged && event.type === 'pointercancel') move(pointer.x, pointer.y);
    if (grip.hasPointerCapture(pointer.id)) grip.releasePointerCapture(pointer.id);
    pointer = null;
    card.classList.remove('is-dragging');
    schedule();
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
    if (!paper || event.altKey || event.metaKey || event.ctrlKey || pointer) return;
    const delta = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    if (event.key === 'Home') move(ox, oy);
    else if (delta) move(cx + 16 * delta[0], cy + 16 * delta[1]);
    else return;
    event.preventDefault();
    showInk();
  });
})();
