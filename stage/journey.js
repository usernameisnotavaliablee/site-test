'use strict';

(() => {
  const root = document.documentElement;
  const $ = selector => document.querySelector(selector);
  const edition = root.dataset.edition;
  const params = new URLSearchParams(location.search);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const bar = $('#bar'), folio = $('#folio'), nav = $('#bar nav');
  const mark = $('#signature'), autograph = mark.querySelector('path');
  const intro = root.dataset.intro;
  const stage = $('#stage');
  const titles = {
    tide: ['纸船与海鸥', '守望'], bloom: ['花序', '风中秋英'],
    umbra: ['指间日蚀', '落日之后'], flux: ['五线信号', '夜行']
  };
  const tails = {
    "flux": "C13021 -843 12832 260 10820 475 L4840 991 L10182 390 L13010 573",
    "umbra": "C12902 -1300 12998 1000 9040 712 C2600 340 3000 -90 4900 592 S9550 1221 12910 360",
    "bloom": "C12900 -1070 13500 1080 9900 660 C2420 -261 2750 1450 5580 890 S13100 250 12821 1032",
    "tide": "C13000 -1390 13300 790 10500 749 C8300 715 4530 117 3700 890 C3400 1230 7750 500 13000 771"
  };
  const baseD = autograph.getAttribute('d');
  const signatureLength = intro ? autograph.getTotalLength() : 0;
  if (intro) autograph.setAttribute('d', baseD + tails[edition]);
  const replay = $('[data-replay]');
  replay.href = './index.html?edition=' + edition + '&play=1';
  $('[data-edition-link="' + edition + '"]').setAttribute('aria-current', 'true');
  if (!intro) {
    clearTimeout(window.introGuard);
    $('#journey').remove();
    return;
  }

  const clamp = v => Math.max(0, Math.min(1, v));
  const ease = v => v * v * (3 - 2 * v);
  const fade = (v, a, b) => ease(clamp((v - a) / (b - a)));
  const tailLength = 1 - signatureLength / autograph.getTotalLength();
  const scenes = [...stage.querySelectorAll('.scene')];
  const [opening, terminal, paper, film] = scenes;
  const journey = $('#journey');
  const dark = film.querySelector('.film');
  const shell = terminal.querySelector('.window');
  const plate = paper.querySelector('.plate');
  const word = plate.querySelector('.type');
  const events = new AbortController();
  const options = { signal: events.signal };
  let alive = true, glass, ascii, showPrint, video, visibleVideo = false;
  let paint = 0, pending = 0, span, target, middle, ratio;
  bar.inert = folio.inert = true;
  // 触控、滚轮或键盘都能打断短签名。正文直接链接不经过此路径。
  function finish(extra = 0, focus = false, save = true) {
    if (!alive) return;
    alive = false;
    events.abort();
    cancelAnimationFrame(paint);
    cancelAnimationFrame(pending);
    if (glass) {
      glass(false);
      delete window.__hero;
    }
    if (showPrint) showPrint(false);
    if (video) {
      video.pause();
      video.removeAttribute('src');
      video.load();
    }
    const realVisit = !root.classList.contains('inspect') && !params.has('stage');
    if (save && realVisit) {
      try {
        localStorage.setItem('hzy_seen_' + edition, '1');
        localStorage.setItem('hzy_edition', edition);
      } catch {}
    }
    // 只去掉一次性的重播参数，刷新按正常回访处理。
    if (params.has('play') || params.has('stage')) {
      params.delete('play');
      params.delete('stage');
      try { history.replaceState(null, '', location.pathname + (params.size ? '?' + params : '')); } catch {}
    }
    delete root.dataset.intro;
    bar.inert = folio.inert = false;
    for (const el of [bar, mark, nav, folio, autograph]) el.removeAttribute('style');
    autograph.setAttribute('d', baseD);
    autograph.setAttribute('stroke-dashoffset', '0');
    scrollTo({ top: Math.max(0, extra), behavior: 'instant' });
    if (focus) $('#works').focus({ preventScroll: true });
    // 全屏绘图层占用的像素缓存随开场释放，重播时重新建立。
    for (const canvas of stage.querySelectorAll('canvas')) canvas.width = canvas.height = 1;
    journey.remove();
  }

  // 使用停靠槽的坐标计算位移，避免逐帧测量正在缩放的字。
  function measure() {
    target = mark.parentElement.getBoundingClientRect();
    const height = stage.clientHeight || innerHeight;
    const width = document.documentElement.clientWidth;
    middle = [width / 2 - target.x - target.width / 2, height / 2 - target.y - target.height / 2];
    ratio = Math.min(width * .73, height * 2, 1100) / target.width;
    span = Math.max(1, journey.offsetHeight - stage.offsetHeight);
  }
  function dock(u, offset, paperMix) {
    const k = 1 - u;
    mark.style.transform = 'translate(' + (middle[0] * k) + 'px,' + (middle[1] * k) + 'px)' +
      ' scale(' + (1 + (ratio - 1) * k) + ') rotate(' + (-5 * k) + 'deg) skewX(' + (-10 * k) + 'deg)';
    mark.style.color = 'color-mix(in srgb, var(--ink-primary) ' + (paperMix * 100) + '%, #fff9ed)';
    const wide = Math.min(104, Math.max(33, 32000 / innerWidth));
    autograph.style.strokeWidth = String((wide * ratio * k + 148 * u) / (ratio * k + u));
    // 缩成页眉标志时让回锋随尺寸收短，避免五枚下伸部叠成黑线。
    autograph.style.strokeDashoffset = String(Math.max(offset, tailLength * fade(u, .54, 1)));
    nav.style.opacity = String(fade(u, .90, 1) * paperMix);
  }
  const skip = event => {
    if (event) event.preventDefault();
    finish(0, true);
  };
  journey.querySelectorAll('[href="#works"]').forEach(a => a.addEventListener('click', skip, options));
  addEventListener('keydown', e => { if (e.key === 'Escape') skip(e); }, options);
  reduced.addEventListener('change', () => finish(), options);
  addEventListener('hashchange', () => {
    if (!location.hash) return;
    finish();
    document.getElementById(location.hash.slice(1))?.scrollIntoView();
  }, options);
  measure();
  if (intro === 'short') {
    clearTimeout(window.introGuard);
    let start;
    function frame(now) {
      if (!alive) return;
      start ??= now;
      const t = clamp((now - start) / 1000);
      if (t === 1) return finish();
      const u = fade(t, .39, .945);
      dock(u, tailLength * (1 - fade(t, -.025, .52)), 1);
      folio.style.opacity = fade(t, .825, 1);
      folio.style.visibility = 'visible';
      paint = requestAnimationFrame(frame);
    }
    dock(0, tailLength, 1);
    paint = requestAnimationFrame(frame);
    addEventListener('resize', measure, options);
    addEventListener('scroll', () => finish(scrollY), { passive: true, ...options });
    addEventListener('pointerdown', () => finish(), options);
    addEventListener('keydown', () => finish(), options);
    return;
  }

  const stops = [0, .27, .53, .79, 1];
  const go = (i, instant = false) => {
    scrollTo({ top: Math.ceil(span * stops[i]), behavior: instant || reduced.matches ? 'instant' : 'smooth' });
  };
  $('#next').addEventListener('click', () => go(1), options);
  paper.setAttribute('aria-label', titles[edition][0]);
  film.setAttribute('aria-label', titles[edition][1] + '，手写签名');
  let current = -1;
  addEventListener('keydown', e => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.repeat) return;
    if (['ArrowDown', 'ArrowRight', 'PageDown', 'ArrowUp', 'ArrowLeft', 'PageUp'].includes(e.key)) {
      e.preventDefault();
      const direction = ['ArrowDown', 'ArrowRight', 'PageDown'].includes(e.key) ? 1 : -1;
      go(Math.min(4, Math.max(0, current + direction)));
    }
  }, options);

  const loading = new Set();
  function load(name, callback) {
    if (loading.has(name)) return;
    loading.add(name);
    const script = document.createElement('script');
    script.src = './stage/' + name + '.js?v=' + root.dataset.version;
    script.onload = () => {
      script.remove();
      if (!alive) return;
      try { callback(); update(); }
      catch (e) { console.error(e); finish(0, false, false); }
    };
    script.onerror = () => {
      script.remove();
      if (alive) finish(0, false, false);
    };
    document.head.append(script);
  }

  let blend = 0, terminalVisible = false;
  function paintTerminal(now) {
    paint = 0;
    if (!alive || !terminalVisible || !ascii || document.hidden) return;
    ascii.draw(now, blend);
    if (!reduced.matches && !ascii.paused) paint = requestAnimationFrame(paintTerminal);
  }
  function wakeTerminal() {
    if (!paint && terminalVisible && ascii) paint = requestAnimationFrame(paintTerminal);
  }
  addEventListener('keydown', wakeTerminal, options);
  function prepareFilm() {
    if (video || reduced.matches || navigator.connection?.saveData) return;
    video = document.createElement('video');
    video.setAttribute('aria-hidden', 'true');
    video.muted = true;
    video.playsInline = true;
    video.loop = true;
    video.preload = 'metadata';
    video.src = './stage/' + edition + '/film.mp4';
    video.addEventListener('playing', () => video.classList.add('playing'), options);
    video.addEventListener('error', () => video.classList.remove('playing'), options);
    dark.append(video);
  }
  function syncFilm() {
    if (!video) return;
    if (visibleVideo && !document.hidden) video.play().catch(() => {});
    else video.pause();
  }
  document.addEventListener('visibilitychange', () => { wakeTerminal(); syncFilm(); }, options);
  addEventListener('pointerdown', syncFilm, options);
  function layer(node, opacity, active) {
    node.style.visibility = opacity > 0 ? 'visible' : 'hidden';
    node.style.opacity = String(opacity);
    node.inert = !active;
  }
  function update() {
    pending = 0;
    if (!alive) return;
    const raw = Math.max(scrollY, 0) / span;
    if (raw >= .988) return finish(scrollY - span, journey.contains(document.activeElement));
    current = [.14, .4, .66, .94].filter(v => raw >= v).length;
    if (reduced.matches && current === 4) return finish();
    const s = reduced.matches ? stops[current] : raw;
    const a = fade(s, .02, .228), b = fade(s, .32, .485);
    const c = fade(s, .57, .744), u = fade(s, .797, .938);
    // 先将正文铺在影片背面，再溶掉影片。缓慢滚动停在两幕之间也保留完整图像。
    const paperMix = fade(s, .892, .988);
    blend = fade(s, .055, .245);
    if (a < 1) load('glass', () => { glass = makeGlass(events.signal); });
    if (s > .004 && s < .56) load('terminal', () => {
      ascii = makeTerminal($('#code'), reduced.matches, events.signal);
      const family = getComputedStyle(terminal).fontFamily;
      Promise.allSettled([400, 700].map(w => document.fonts.load(w + ' 100px ' + family, 'hzy'))).then(() => {
        if (!alive) return;
        ascii.resize();
        wakeTerminal();
      });
    });
    if (s >= .19 && s < .76) load(edition + '/print', () => {
      showPrint = makePrint(paper, reduced.matches, events.signal);
    });
    if (s >= .48 && s < .985) prepareFilm();
    layer(opening, 1 - a, current === 0);
    layer(terminal, a * (1 - b), current === 1);
    layer(paper, b * (1 - c), current === 2);
    layer(film, c * (1 - paperMix), current === 3);
    layer(bar, fade(s, .615, .73), false);
    layer(folio, s >= .89 ? 1 : 0, false);
    // 作品首屏在签名缩小期间固定，停靠后回到自然文档流。
    folio.style.transform = s > .83 ? 'translateY(' + (scrollY - span) + 'px)' : '';
    stage.style.background = s > .81 ? 'transparent' : '#09090c';
    if (glass) glass(a < 1);
    opening.style.transform = 'scale(' + (1 + .105 * a) + ')';
    shell.style.transform = 'translateY(' + ((1 - a) * 12) + '%) scale(' + (.8 + .2 * a - .07 * b) + ')';
    shell.style.filter = b > 0 && b < 1 ? 'blur(' + 8 * b + 'px)' : '';
    const blur = 9 * (1 - b + c);
    plate.style.filter = blur > 0 && blur < 9 ? 'blur(' + blur + 'px)' : '';
    word.style.letterSpacing = (s - .53) * .34 + 'em';
    if (showPrint) showPrint(b > 0 && c < 1);
    dark.style.transform = 'scale(' + (1 + (1 - fade(s, .58, .815)) * .15) + ')';
    const show = c > 0 && paperMix < 1;
    if (visibleVideo !== show) { visibleVideo = show; syncFilm(); }
    terminalVisible = a > 0 && b < 1;
    if (terminalVisible) wakeTerminal();
    if (c > 0) dock(u, 1 - fade(s, .60, .767), paperMix);
  }
  function schedule() {
    if (!pending) pending = requestAnimationFrame(update);
  }
  addEventListener('scroll', schedule, { passive: true, ...options });
  addEventListener('resize', () => { measure(); schedule(); }, options);
  if (/^[1-4]$/.test(params.get('stage'))) go(Number(params.get('stage')) - 1, true);
  update();
  clearTimeout(window.introGuard);
})();
