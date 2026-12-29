'use strict';

(() => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const fine = matchMedia('(hover: hover) and (pointer: fine)');
  const clamp = v => Math.min(1, Math.max(0, v));
  const step = (v, a, b) => {
    const x = clamp((v - a) / (b - a));
    return x * x * (3 - 2 * x);
  };
  const bump = (v, a, b, c, d) => step(v, a, b) - step(v, c, d);
  const turn = (x, y, a) => 'rotate(' + a + ' ' + x + ' ' + y + ')';
  const move = (x, y) => 'translate(' + x + ' ' + y + ')';
  const pivot = (x, y, w, h) => move(x, y) + ' scale(' + w + ' ' + h + ') ' + move(-x, -y);

  // 原稿保留完整的静止构图。每条线用自己的支点和时间，文字和卡片不参与。
  function prepare(svg) {
    const parts = Object.fromEntries([...svg.querySelectorAll('[data-part]')].map(el => [el.dataset.part, el]));
    const attr = (k, name, value) => parts[k].setAttribute(name, value);
    const shape = (k, d) => attr(k, 'd', d);
    const pose = (k, value) => attr(k, 'transform', value);
    const line = (k, n) => {
      attr(k, 'stroke-dasharray', '1 1');
      attr(k, 'stroke-dashoffset', 1 - clamp(n));
    };
    const art = {
      sill(t) {
        const watch = bump(t, .04, .23, .58, .89);
        const blink = bump(t, .08, .127, .15, .202);
        const reach = bump(t, .15, .35, .38, .67);
        const push = bump(t, .27, .49, .5, .9);
        const rock = push * Math.sin((t - .24) * 14);
        const x = 10 * reach, y = -2 * reach;
        pose('face', turn(86, 77, watch * 5));
        pose('gaze', pivot(100, 63, 1, 1 - .86 * blink));
        shape('leg', 'M96 73C104 76 109 86 118 89Q' + (129 + x/2) + ' 94 ' + (139+x) + ' ' + (94+y) +
          'c7 0 9 7 3 9C129 105 107 100 97 95Q86 91 80 84');
        pose('toes', move(x,y));
        pose('tail', turn(34, 78, -12 * bump(t, .16, .43, .5, .92)));
        pose('boat', move(6 * push, -2 * rock) + turn(173, 105, 8 * rock));
        pose('wave', move(3.2 * rock, 1.6 * push));
        const ripple = bump(t, .38, .63, .67, .96);
        pose('wavelet', move(4 * ripple, 2 * ripple) + pivot(164,119,1 + ripple * .42,1 - ripple * .6));
      },
      files(t) {
        const f = bump(t, 0, .32, .57, .95);
        const g = bump(t, .12, .45, .58, 1);
        pose('folio-back', move(3*f,-5*f) + turn(90,68,9*f));
        pose('folio-top', move(-4*g,-9*g) + turn(50,82,-7*g));
        shape('lip','M19 115Q29 85 ' + (35+5*f) + ' ' + (69+5*f) + 'Q72 ' + (66+5*f) + ' 132 ' + (64+4*f) + 'L119 112Q63 117 19 115Z');
        pose('bars', move(2*f, 3*f));
        for (let i = 0; i < 3; i++) {
          const k = i * .083;
          line('bar' + (i+1), 1 - (.72 + .11*i) * bump(t, k, .21+k, .26+k, .62+k));
        }
      },
      books(t) {
        const pull = bump(t, .02, .29, .44, .75);
        const swing = bump(t, .21, .43, .5, .9);
        pose('book', move(-pull, -17*pull) + turn(76, 118, -2*pull));
        pose('ribbon', turn(75, 40, swing * 11 - 4 * bump(t,.59,.7,.72,.9)));
        pose('lean', turn(119,117, -4.1*swing));
        pose('volume-two', turn(52,116, -1.5 * bump(t,.07,.24,.54,.78)));
        pose('volume-one', turn(27,116, -1.8 * bump(t,.15,.3,.61,.95)));
      },
      door(t) {
        const press = bump(t, .03,.18,.34,.56);
        const shut = bump(t, .13,.49,.55,.97);
        // 铰链始终留在门框右边。用透视重画门边，门把与窗框不随开合变粗。
        const x = 65 - 46 * shut;
        const knob = x + 9;
        shape('panel-edge', 'M108 26L' + (x+1) + ' ' + (15+11*shut) + 'Q' + (x-2) + ' 76 ' + x + ' ' + (127-10*shut) + 'L109 117Z');
        shape('panel-glass', 'M97 39L' + (x+12) + ' ' + (36+3*shut) + 'L' + (x+12) + ' ' + (62+shut) + 'L98 63ZM101 110L100 83');
        shape('handle', 'M' + knob + ' 77l' + (12+5*shut) + ' ' + (5*press-1));
        pose('lock', move(-46*shut,0));
      },
      dusk(t) {
        const sun = bump(t, 0,.49,.54,1);
        pose('sun', move(-10*sun,49*sun));
        for (let i=1; i<=3; i++) {
          const d = .055*i;
          const shade = bump(t, d,.46+d,.5+d,.8+d);
          pose('ref'+i, move((i%2 ? -6 : 5) * shade,0) + pivot(82,100,1 - (.56+i*.1)*shade, 1));
        }
      },
      paper(t) {
        const fold = bump(t, .04,.42,.47,.89);
        const edge = 'M71 41Q' + (81 - 42*fold) + ' ' + (22-8*fold) + ' ' + (93-58*fold) + ' ' +
          (16+5*fold) + 'L' + (95-56*fold) + ' ' + (84+4*fold) + 'Q' + (82-27*fold) + ' 91 71 111';
        shape('page', edge + 'Z');
        shape('edge', edge);
        for(let i=0; i<3; i++) line('line'+(i+1), 1 - bump(t, .07*i, .14+.07*i, .25+.10*i, .59+.12*i));
      },
      winter(t) {
        const sweep = bump(t, .08, .48, .52, .96);
        const lift = bump(t,.09,.27,.34,.58);
        pose('leaf', move(4*sweep,-8*lift+15*sweep) + turn(105,34, 25*sweep-16*lift));
        ['a','b','c'].forEach((k,i) => {
          const u = t - .105*i;
          const d = bump(u,0,.27,.33,.77);
          const flow = Math.sin(u*9-i*.58) * d;
          const x = [38,55,75][i], y = 58 - 2*i;
          const y1 = y - [31,41,23][i] - (7+i)*d;
          shape('steam-'+k,'M'+x+' '+y+'C'+(x+6+i*2)+' '+(y-8)+' '+(x-10+11*flow)+' '+(y-12-9*d)+' '+(x+9*flow)+' '+(y-19-10*d)+'Q'+(x+6+10*flow)+' '+(y1+6)+' '+(x+13*flow)+' '+y1);
          attr('steam-'+k, 'opacity', 1 - .55 * d);
        });
      },
      film(t) {
        const travel = step(t, .04,.39) + step(t, .49,.92);
        // 齿孔和画面共用卷轴，片门只显示经过筒口的部分。
        pose('spool', pivot(35, 26, Math.cos(travel * 2*Math.PI),1));
        pose('frames', 'matrix(1 -.19 0 1 ' + (-38 * travel) + ' ' + (15 + 38 * travel * .19) + ')');
      }
    };
    return art[svg.dataset.sketch];
  }

  const items = new Map();
  const observer = 'IntersectionObserver' in window ? new IntersectionObserver(entries => {
    for (const entry of entries) items.get(entry.target)?.(entry.isIntersecting);
  }, {threshold: .12}) : null;

  document.querySelectorAll('svg[data-sketch]').forEach(svg => {
    const draw = prepare(svg);
    if (!draw) return;
    const owner = svg.closest('[data-illustration], a, button') || svg.parentElement;
    const single = owner.hasAttribute('data-illustration');
    const resting = !single && svg.dataset.sketch === 'sill';
    let ready = false, visible = !observer, hover = false, focus = false;
    let frame = 0, start = null, elapsed = 0, slot = -1, playing = false, finished = false;
    const time = single ? 6000 : resting ? 2500 : 1000;
    const label = owner.dataset.illustration;
    function buttonLabel() {
      if (single) owner.setAttribute('aria-label', (playing ? '暂停' : finished ? '重播' : '继续') + label);
    }
    function tick(now) {
      frame = 0;
      if (!playing || document.hidden || !visible) return;
      start ??= now - elapsed;
      elapsed = now - start;
      const t = Math.min(1, elapsed/time);
      const u = single ? (t < .67 ? t : t - (t-.67)**2/.66)/.835 : t;
      const cell = Math.floor(u * (single ? 72 : resting ? 30 : 12));
      if (slot !== cell || t === 1) {
        draw(t === 1 ? 0 : cell / (single ? 72 : resting ? 30 : 12));
        slot = cell;
      }
      if (t === 1) {
        start = null;
        elapsed = 0;
        playing = !single && !resting && (hover || focus) && !reduced.matches;
        finished = !playing;
        if (!playing) { buttonLabel(); return; }
      }
      frame = requestAnimationFrame(tick);
    }
    function sync() {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      start = null;
      if (visible && playing && !document.hidden) frame = requestAnimationFrame(tick);
      buttonLabel();
    }
    function enter() {
      if (playing || reduced.matches || !visible) return;
      playing = true;
      finished = false;
      sync();
    }
    function show(on) {
      visible = on;
      if (on && !ready) {
        ready = true;
        if ((single || resting || hover || focus) && !reduced.matches) enter();
        if (reduced.matches) finished = true;
      }
      if (!on && !single) {
        playing = false;
        elapsed = 0;
        draw(0);
      }
      sync();
    }
    draw(0);
    if (single) {
      owner.disabled = false;
      owner.addEventListener('click', () => {
        finished = false;
        playing = !playing;
        sync();
      });
    } else {
      owner.addEventListener('pointerenter', e => {
        if (!fine.matches || e.pointerType === 'touch') return;
        hover = true;
        enter();
      });
      owner.addEventListener('pointerleave', () => { hover = false; });
      owner.addEventListener('focus', () => {
        focus = owner.matches(':focus-visible');
        if (focus) enter();
      });
      owner.addEventListener('blur', () => { focus = false; });
    }
    reduced.addEventListener('change', () => {
      if (reduced.matches) { playing = false; finished = true; elapsed = 0; draw(0); sync(); }
    });
    document.addEventListener('visibilitychange', sync);
    items.set(svg, show);
    if (observer) observer.observe(svg);
    else show(true);
  });
})();
