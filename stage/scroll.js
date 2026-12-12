'use strict';

(() => {
  const $ = selector => document.querySelector(selector);
  const journey = $('#journey'), stage = $('#stage');
  const scenes = [...stage.querySelectorAll('section')];
  const [opening, terminal, print, film] = scenes;
  const bar = $('#bar'), works = $('#works'), home = $('#home'), signature = $('#signature');
  const ascii = makeTerminal($('#code'), REDUCED);
  const clamp = v => Math.min(1, Math.max(0, v));
  const fade = (v, a, b) => sm(clamp((v - a) / (b - a)));
  const stops = [0, .27, .53, .79, 1];
  const distance = () => journey.offsetHeight - stage.offsetHeight;
  const go = (index, instant = false) => {
    scrollTo({ top: distance() * stops[index], behavior: instant || REDUCED ? 'instant' : 'smooth' });
  };
  $('#next').onclick = () => go(1);
  home.onclick = () => go(0);
  $('#replay').onclick = () => { restartGlass(); go(0, true); };
  $('.skip').onclick = e => { e.preventDefault(); go(4, true); };
  $('nav a').onclick = e => { e.preventDefault(); go(4); };
  for (const button of works.querySelectorAll('button[data-frame]')) {
    button.onclick = () => go(+button.dataset.frame);
  }
  if (location.hash === '#works') go(4, true);
  else if (/^[1-4]$/.test(Q.get('stage'))) go(Number(Q.get('stage')) - 1, true);
  matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', () => location.reload());

  // 一条连续签名，收笔从最后的 y 回绕前四个下伸部。
  signature.setAttribute('viewBox', DATA.box.join(' '));
  const autograph = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  const tail = 'C13000 -1390 13300 790 10500 749 C8300 715 4530 117 3700 890 C3400 1230 7750 500 13000 771';
  autograph.setAttribute('d', DATA.paths.map((path, i) => i ? path.replace(/^M/, 'L') : path).join(' ') + tail);
  autograph.setAttribute('pathLength', '1');
  autograph.setAttribute('stroke-dasharray', '1 1');
  signature.append(autograph);
  const plate = $('.plate');
  $('.proof').append(plate.cloneNode(true));
  const showPrint = makePrint(print, REDUCED);
  const showFilm = makeFilm(film.querySelector('.film'), REDUCED);

  const image = $('.ascii canvas');
  function cover() {
    ascii.draw(performance.now(), 1, true);
    const source = $('#code');
    // 裁掉窄屏终端上下的空白，保留字符所在的画面。
    const h = Math.min(source.height, Math.round(source.width * .60));
    image.width = source.width;
    image.height = h;
    image.getContext('2d').drawImage(source, 0, -(source.height - h) * .48);
  }
  let initialized = false;
  const family = getComputedStyle(terminal).fontFamily;
  Promise.allSettled([
    document.fonts.load('400 100px ' + family, 'hzy'),
    document.fonts.load('700 100px ' + family, 'hzy'),
    document.fonts.load('400 100px A', 'hzy')
  ]).then(() => {
    ascii.resize();
    cover();
    initialized = true;
    update();
  });

  function layer(node, opacity, active) {
    node.style.visibility = opacity > 0 ? 'visible' : 'hidden';
    node.style.opacity = opacity;
    node.inert = !active;
  }
  let blend = 0;
  let animation = 0;
  function tick(now) {
    animation = 0;
    if (document.hidden || terminal.style.visibility !== 'visible' || !initialized) return;
    ascii.draw(now, blend);
    if (!REDUCED && !ascii.paused) animation = requestAnimationFrame(tick);
  }
  function wake() {
    if (!animation) animation = requestAnimationFrame(tick);
  }
  function update() {
    const p = clamp(scrollY / distance());
    // 四段连续滚动，减少动态效果时每段保留一幅静帧。
    const current = [ .15, .40, .66, .93 ].filter(v => p >= v).length;
    const s = REDUCED ? stops[current] : p;
    // 提前让作品页填满顶部，避免签名停靠时露出拼接边界。
    works.style.transform = s > .85 && s < 1 ? `translateY(${(s - 1) * distance()}px)` : '';
    const a = fade(s, .035, .235), b = fade(s, .32, .48);
    const c = fade(s, .575, .745), dock = fade(s, .825, 1);
    blend = fade(s, .07, .245);
    layer(opening, 1 - a, current === 0);
    layer(terminal, a * (1 - b), current === 1);
    layer(print, b * (1 - c), current === 2);
    print.querySelector('footer').style.opacity = 1 - fade(s, .575, .635);
    stage.style.background = s > .8 ? 'var(--page, var(--paper))' : '';
    layer(film, c * (1 - dock), current === 3);
    layer(bar, fade(s, .63, .725), s >= .999);
    layer(works, fade(s, .86, 1), s >= .999);
    setGlassActive(a < 1);
    $('#next').style.opacity = 1 - fade(s, .015, .08);
    opening.style.transform = 'scale(' + (1 + .14 * a) + ')';
    const shell = $('.window');
    shell.style.transform = `translateY(${(1-a)*14}%) scale(${.8 + .2*a - .09*b})`;
    shell.style.filter = b > 0 && b < 1 ? 'blur(' + 10 * b + 'px)' : '';
    const blur = 11 * (1 - b + c);
    plate.style.filter = blur > 0 && blur < 11 ? 'blur(' + blur + 'px)' : '';
    $('.type').style.letterSpacing = ((s - .53) * .36) + 'em';
    showPrint(b > 0 && c < 1);
    showFilm(c > 0 && dock < 1, b > 0);
    $('.exif').style.opacity = .85 * (1 - dock) * fade(s, .67, .73);
    $('#darkroom .film').style.transform = 'scale(' + (1 + (1 - fade(s, .58, .825)) * .17) + ')';
    $('nav').style.opacity = dock;
    if (c > 0) {
      const rect = home.getBoundingClientRect();
      const deltaX = innerWidth / 2 - rect.left - rect.width / 2;
      const deltaY = stage.clientHeight / 2 - rect.top - rect.height / 2;
      const scale = Math.min(innerWidth * .72, stage.clientHeight * 2, 1080) / rect.width;
      const u = 1 - dock;
      signature.style.transform = `translate(${deltaX * u}px,${deltaY * u}px) scale(${1 + (scale - 1) * u}) rotate(${-5 * u}deg) skewX(${-10 * u}deg)`;
      signature.style.color = `color-mix(in srgb, var(--brand, var(--ink)) ${dock * 100}%, #fff9ed)`;
      autograph.setAttribute('stroke-width', Math.min(96, Math.max(33, 32000 / innerWidth)) * u + dock * 146);
      autograph.style.strokeDashoffset = 1 - fade(s, .60, .77);
    }
    if (a > 0 && b < 1) wake();
  }

  addEventListener('scroll', update, { passive: true });
  addEventListener('resize', () => {
    ascii.resize();
    if (initialized) cover();
    update();
  });
  addEventListener('keydown', wake);
  document.addEventListener('visibilitychange', wake);
  update();

})();
