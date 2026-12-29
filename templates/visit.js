(() => {
  const root = document.documentElement;
  const q = new URLSearchParams(location.search);
  const editions = ['tide', 'bloom', 'umbra', 'flux'];
  const read = key => { try { return localStorage.getItem(key); } catch { return null; } };
  const selection = q.get('edition') || read('hzy_edition');
  const edition = editions.includes(selection) ? selection : 'tide';
  root.dataset.edition = edition;
  const inspect = ['at', 't', 'th', 'gl'].some(key => q.has(key));
  const forced = inspect || q.get('play') === '1' || /^[1-4]$/.test(q.get('stage'));
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // 锚点和浏览器返回尊重阅读位置，回访只播放签名的末笔。
  if (location.hash || (!forced && performance.getEntriesByType('navigation')[0]?.type === 'back_forward')) return;
  if (forced || !read('hzy_seen_' + edition)) root.dataset.intro = 'full';
  else if (!reduced) root.dataset.intro = 'short';
  if (inspect) root.classList.add('inspect');
  // 脚本加载失败也能看正文。
  window.introGuard = setTimeout(() => { delete root.dataset.intro; }, 4000);
})();
