'use strict';

(() => {
  // 站内锚点与子目录也支持直接打开本地文件。
  if (location.protocol === 'file:') {
    for (const a of document.querySelectorAll('a[href^="."]')) {
      const target = new URL(a.href);
      if (target.pathname.endsWith('/')) {
        target.pathname += 'index.html';
        a.href = target.href;
      }
    }
  }
  const profile = document.querySelector('.profile-link');
  if (profile) {
    // 先显示本地公开资料。首次预览时匿名刷新统计，离线或限流时继续用快照。
    let requested = false;
    async function refreshProfile() {
      if (requested || location.protocol === 'file:') return;
      requested = true;
      try {
        const response = await fetch('https://api.github.com/users' + profile.pathname, {
          credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(4500)
        });
        if (!response.ok) return;
        const user = await response.json();
        if (user.html_url !== profile.href) return;
        profile.querySelector('[data-repos]').textContent = user.public_repos;
        profile.querySelector('[data-followers]').textContent = user.followers;
        profile.querySelector('.profile-bio').textContent = user.bio || '';
      } catch { /* 保留本地资料。 */ }
    }
    profile.addEventListener('pointerenter', event => {
      if (event.pointerType === 'touch') return;
      profile.classList.remove('dismissed');
      refreshProfile();
    });
    profile.addEventListener('focus', () => {
      profile.classList.remove('dismissed');
      if (profile.matches(':focus-visible')) refreshProfile();
    });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && profile.matches(':hover, :focus')) profile.classList.add('dismissed');
    });
  }

  const roomPlan = document.querySelector('[data-rooms]');
  if (roomPlan) {
    const periods = [
      [[101,104,108], [203,206], [301,302,303,305]],
      [[102,106], [201,204,207], []],
      [[107], [202,203,208], [302,303,306]],
      [[], [204], [301,302,306,308]],
      [[102,103,105,108], [201,204,206], [304,307]]
    ];
    const buttons = [...roomPlan.querySelectorAll('[data-period]')];
    buttons.forEach((button, i) => button.addEventListener('click', () => {
      buttons.forEach(b => b.setAttribute('aria-pressed', b === button ? 'true' : 'false'));
      roomPlan.querySelectorAll('.floor-list > div > div').forEach((row, n) => {
        row.replaceChildren(...periods[i][n].map(number => {
          const chip = document.createElement('span');
          chip.textContent = number;
          return chip;
        }));
        if (!row.childElementCount) row.textContent = '暂无空教室';
      });
    }));
  }

  const sample = document.querySelector('.output picture');
  if (sample) {
    const chooseImage = () => {
      const dark = document.documentElement.dataset.theme === 'dark';
      sample.querySelector('source').media = dark ? 'all' : 'not all';
      sample.parentElement.href = dark ? '../../assets/work/map-dark.png' : '../../assets/work/map-light.png';
    };
    chooseImage();
    new MutationObserver(chooseImage).observe(document.documentElement, { attributeFilter: ['data-theme'] });
  }

  const viewer = document.querySelector('dialog.viewer');
  if (!viewer?.showModal) return;
  const controls = viewer.querySelector('.viewer-caption');
  const target = viewer.querySelector('img');
  const photos = [...document.querySelectorAll('a.photo')];
  let current = -1, opener, created = false, x, y;
  function show(photo) {
    current = photos.indexOf(photo);
    if (current < 0) return;
    const image = photo.querySelector('img');
    target.alt = image.alt;
    target.src = photo.href;
    const group = [...photo.closest('.album').querySelectorAll('a.photo')];
    const album = photo.closest('.album').querySelector('h2').textContent;
    controls.textContent = album + '　/　' + photo.dataset.caption + '　' + (group.indexOf(photo)+1) + ' / ' + group.length;
    if (!viewer.open) {
      opener = photo;
      viewer.showModal();
      document.documentElement.classList.add('viewing');
    }
  }
  function readHash() {
    const photo = photos.find(p => '#' + p.id === location.hash);
    if (photo) show(photo);
    else if (viewer.open) {
      viewer.close();
      document.documentElement.classList.remove('viewing');
      target.removeAttribute('src');
      created = false;
      opener?.focus({ preventScroll: true });
    }
  }
  function step(delta) {
    const group = [...photos[current].closest('.album').querySelectorAll('a.photo')];
    const at = group.indexOf(photos[current]);
    const next = group[(at + delta + group.length) % group.length];
    history.replaceState(history.state, '', '#' + next.id);
    show(next);
  }
  function dismiss() {
    if (created) history.back();
    else {
      const album = photos[current].closest('.album');
      history.replaceState(null, '', '#' + album.id);
      readHash();
      album.scrollIntoView({behavior:'instant'});
    }
  }
  photos.forEach(photo => photo.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    history.pushState({lightbox: true}, '', '#' + photo.id);
    created = true;
    show(photo);
  }));
  viewer.addEventListener('cancel', e => { e.preventDefault(); dismiss(); });
  viewer.querySelector('.viewer-close').addEventListener('click', dismiss);
  viewer.querySelectorAll('[data-step]').forEach(b => b.addEventListener('click', () => step(Number(b.dataset.step))));
  viewer.addEventListener('click', e => { if (e.target === viewer || e.target.classList.contains('viewer-inner')) dismiss(); });
  viewer.addEventListener('keydown', e => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      step(e.key === 'ArrowLeft' ? -1 : 1);
    }
  });
  viewer.addEventListener('touchstart', e => {
    if (e.touches.length !== 1) { x = null; return; }
    x = e.touches[0].clientX;
    y = e.touches[0].clientY;
  }, {passive:true});
  viewer.addEventListener('touchend', e => {
    if (x == null || e.touches.length) return;
    const dx = e.changedTouches[0].clientX - x;
    const dy = e.changedTouches[0].clientY - y;
    if (Math.abs(dx) > Math.max(44, Math.abs(dy) * 1.5)) step(dx < 0 ? 1 : -1);
    x = null;
  });
  addEventListener('popstate', readHash);
  addEventListener('hashchange', readHash);
  readHash();
})();
