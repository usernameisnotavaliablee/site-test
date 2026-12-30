'use strict';

(() => {
  const THEME_KEY = 'hzy_blog_theme';
  const VIEW_KEY = 'hzy_blog_view';
  const root = document.documentElement;
  const searchUrl = root.dataset.searchUrl || '../search.json';

  // file: 预览时，目录链接也要能直接打开对应的静态 HTML。
  if (location.protocol === 'file:') {
    document.querySelectorAll('a[href^="."]').forEach(link => {
      const url = new URL(link.href);
      if (url.pathname.endsWith('/')) { url.pathname += 'index.html'; link.href = url.href; }
    });
  }

  // ---- 主题切换（浅色 / 深色） ----
  const themeBtn = document.querySelector('[data-theme-toggle]');
  const sunIcon = '<svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.3M12 19.2v2.3M4.9 4.9l1.6 1.6M17.5 17.5l1.6 1.6M2.5 12h2.3M19.2 12h2.3M4.9 19.1l1.6-1.6M17.5 6.5l1.6-1.6"/></svg>';
  const moonIcon = '<svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20.2 14.5A8.5 8.5 0 0 1 9.5 3.8a8.5 8.5 0 1 0 10.7 10.7Z"/></svg>';

  const syncThemeBtn = () => {
    if (!themeBtn) return;
    const isDark = root.dataset.theme === 'dark';
    themeBtn.innerHTML = isDark ? sunIcon : moonIcon;
    themeBtn.setAttribute('aria-label', isDark ? '切换为浅色主题' : '切换为深色主题');
    themeBtn.setAttribute('aria-keyshortcuts', 'T');
  };

  const toggleTheme = () => {
    const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
    const applyNextTheme = () => {
      root.dataset.theme = next;
      try { localStorage.setItem(THEME_KEY, next); } catch (_) {}
      syncThemeBtn();
    };
    if (typeof document.startViewTransition === 'function' && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const vt = document.startViewTransition(() => {
        root.classList.add('is-theme-switching');
        applyNextTheme();
        void root.offsetHeight;
      });
      vt.updateCallbackDone.then(() => {
        requestAnimationFrame(() => root.classList.remove('is-theme-switching'));
      }).catch(() => {
        root.classList.remove('is-theme-switching');
      });
    } else {
      root.classList.add('is-theme-switching');
      applyNextTheme();
      void root.offsetHeight;
      requestAnimationFrame(() => root.classList.remove('is-theme-switching'));
    }
  };

  if (themeBtn) {
    syncThemeBtn();
    themeBtn.addEventListener('click', toggleTheme);
  }

  const safeDecode = str => {
    try { return decodeURIComponent(str); } catch (_) { return ''; }
  };

  const isTypingTarget = target => {
    if (!target) return false;
    const tag = target.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
  };

  // ---- 入场动画清理：避免显隐切换后重播 fadeUp ----
  document.querySelectorAll('.reveal').forEach(el => {
    const clearReveal = () => {
      el.classList.remove('reveal', 'reveal-delay-1', 'reveal-delay-2', 'reveal-delay-3');
    };
    const timer = setTimeout(clearReveal, 700);
    el.addEventListener('animationend', e => {
      if (e.target !== el) return;
      clearTimeout(timer);
      clearReveal();
    }, { once: true });
  });

  // ---- 列表页：分类筛选与视图切换 ----
  const collection = document.querySelector('[data-post-collection]');
  if (collection) {
    const pills = Array.from(document.querySelectorAll('[data-filter-channel]'));
    const items = Array.from(collection.querySelectorAll('[data-channel]'));
    const featured = document.querySelector('[data-featured-section]');
    const visibleCountEl = document.querySelector('[data-visible-count]');
    const emptyEl = document.querySelector('[data-empty-state]');
    const viewBtns = Array.from(document.querySelectorAll('[data-view-btn]'));

    // 外层不移动，避免浮动卡片改变指针的坐标基准。
    if (featured) {
      const card = featured.querySelector('.featured-card');
      const canFollow = matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');
      let frame = 0;
      let x = 0;
      let y = 0;
      const reset = () => {
        cancelAnimationFrame(frame);
        frame = 0;
        card.style.removeProperty('--follow-x');
        card.style.removeProperty('--follow-y');
      };
      featured.addEventListener('pointermove', event => {
        if (!canFollow.matches || event.pointerType === 'touch' || card.classList.contains('is-dragging')) return;
        x = event.clientX;
        y = event.clientY;
        if (frame) return;
        frame = requestAnimationFrame(() => {
          frame = 0;
          const bounds = featured.getBoundingClientRect();
          if (!bounds.width || !bounds.height) return;
          const localX = Math.max(-1, Math.min(1, 2 * (x - bounds.left) / bounds.width - 1));
          const localY = Math.max(-1, Math.min(1, 2 * (y - bounds.top) / bounds.height - 1));
          card.style.setProperty('--follow-x', (localX * 1.1).toFixed(2) + 'px');
          card.style.setProperty('--follow-y', (localY * 0.55).toFixed(2) + 'px');
        });
      });
      featured.addEventListener('pointerleave', reset);
      featured.addEventListener('pointercancel', reset);
      canFollow.addEventListener('change', reset);
    }

    const applyView = view => {
      const safeView = view === 'grid' ? 'grid' : 'list';
      collection.dataset.view = safeView;
      viewBtns.forEach(btn => {
        const active = btn.dataset.viewBtn === safeView;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
    };

    try {
      const savedView = localStorage.getItem(VIEW_KEY);
      if (savedView === 'grid' || savedView === 'list') applyView(savedView);
    } catch (_) {}

    viewBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        const v = btn.dataset.viewBtn;
        applyView(v);
        try { localStorage.setItem(VIEW_KEY, v); } catch (_) {}
      });
    });

    const heading = document.querySelector('[data-journal-title]');

    const applyFilter = (channel, updateHash = false) => {
      const target = channel || 'all';

      let count = 0;
      pills.forEach(pill => {
        const active = pill.dataset.filterChannel === target;
        if (active && heading) heading.textContent = target === 'all' ? '文章' : pill.firstChild.textContent.trim();
        pill.classList.toggle('is-active', active);
        pill.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
      items.forEach(item => {
        const match = target === 'all' || item.dataset.channel === target;
        item.hidden = !match;
        if (match) count += 1;
      });
      if (featured) {
        featured.hidden = target !== 'all';
      }
      if (visibleCountEl) {
        visibleCountEl.textContent = `${count} 篇`;
      }
      if (emptyEl) {
        emptyEl.hidden = count > 0;
      }
      if (updateHash) {
        const nextHash = target === 'all' ? '' : `#${encodeURIComponent(target)}`;
        history.replaceState(null, '', nextHash || location.pathname + location.search);
      }
      if (updateHash) window.scrollTo({ top: 0, behavior: 'instant' });
    };

    pills.forEach(pill => pill.addEventListener('click', () => applyFilter(pill.dataset.filterChannel, true)));
    const validChannels = new Set(pills.map(p => p.dataset.filterChannel));
    function readChannel() {
      const key = safeDecode(location.hash.slice(1));
      applyFilter(validChannels.has(key) ? key : 'all');
    }
    readChannel();
    window.addEventListener('hashchange', readChannel);
  }

  // ---- 动态海报：离开视口自动暂停 ----
  const posterHosts = Array.from(document.querySelectorAll('[data-poster-host]'));
  if (posterHosts.length > 0 && 'IntersectionObserver' in window) {
    const posterObserver = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        entry.target.classList.toggle('is-offscreen', !entry.isIntersecting);
      });
    }, { threshold: 0.05 });
    posterHosts.forEach(host => posterObserver.observe(host));
  }

  // ---- 全局快捷键：t 切换主题 ----
  document.addEventListener('keydown', e => {
    if (e.isComposing || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
    if (isTypingTarget(e.target)) return;
    const activeModal = document.querySelector('[data-search-backdrop].is-open');
    if (activeModal) return;
    if (e.key.toLowerCase() === 't' && themeBtn) {
      toggleTheme();
    }
  });

  // ---- 文章页：统一 rAF 滚动调度器（阅读进度条与目录高亮） ----
  const siteHeader = document.querySelector('.site-header');
  const progressBar = document.querySelector('[data-reading-progress]');
  const articleEl = document.querySelector('[data-article-body]');
  const tocLinks = Array.from(document.querySelectorAll('.toc-list a[href^="#"]'));
  const headings = tocLinks.length > 0
    ? Array.from(document.querySelectorAll('.prose h2[id], .prose h3[id]'))
    : [];
  const mobileToc = document.querySelector('.mobile-toc');
  if ((progressBar && articleEl) || headings.length > 0) {
    let articleTop = 0;
    let articleHeight = 0;
    let docScrollHeight = 0;
    let headerHeight = 64;
    let headingOffsets = [];
    let activeTocId = null;
    let scrollTicking = false;

    // 几何量以文档坐标（px）与顶栏视口高度（px）缓存，滚动帧内避免触发布局回流
    const measureLayout = () => {
      const y = window.scrollY;
      headerHeight = siteHeader ? siteHeader.offsetHeight : 64;
      if (articleEl) {
        articleTop = articleEl.getBoundingClientRect().top + y;
        articleHeight = articleEl.offsetHeight;
      }
      docScrollHeight = document.documentElement.scrollHeight;
      if (headings.length > 0) {
        headingOffsets = headings.map(h => h.getBoundingClientRect().top + y);
      }
    };

    const setActiveToc = id => {
      if (id === activeTocId) return;
      activeTocId = id;
      tocLinks.forEach(link => {
        const active = link.getAttribute('href') === `#${id}`;
        link.classList.toggle('is-active', active);
        if (active) link.setAttribute('aria-current', 'location');
        else link.removeAttribute('aria-current');
      });
    };

    const updateProgress = (y, vh) => {
      if (!progressBar || !articleEl) return;
      const total = Math.max(1, articleHeight - vh * 0.65);
      const passed = Math.min(total, Math.max(0, y - articleTop + headerHeight + 16));
      progressBar.style.transform = `scaleX(${(passed / total).toFixed(4)})`;
    };

    const syncTocByScroll = (y = window.scrollY, vh = window.innerHeight) => {
      if (headings.length === 0) return;
      const nearBottom = vh + y >= docScrollHeight - 24;
      if (nearBottom) {
        setActiveToc(headings[headings.length - 1].id);
        return;
      }
      const threshold = y + headerHeight + 66;
      let current = headings[0];
      for (let i = 0; i < headings.length; i += 1) {
        if (headingOffsets[i] <= threshold) current = headings[i];
        else break;
      }
      setActiveToc(current.id);
    };

    const flushScroll = () => {
      scrollTicking = false;
      const y = window.scrollY;
      const vh = window.innerHeight;
      updateProgress(y, vh);
      syncTocByScroll(y, vh);
    };

    const onScroll = () => {
      if (scrollTicking) return;
      scrollTicking = true;
      requestAnimationFrame(flushScroll);
    };

    const refreshLayout = () => {
      measureLayout();
      const y = window.scrollY;
      const vh = window.innerHeight;
      updateProgress(y, vh);
      syncTocByScroll(y, vh);
    };

    if (mobileToc) {
      mobileToc.addEventListener('toggle', refreshLayout);
    }

    if (siteHeader && 'ResizeObserver' in window) {
      const headerObserver = new ResizeObserver(refreshLayout);
      headerObserver.observe(siteHeader);
    }

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', refreshLayout, { passive: true });
    window.addEventListener('load', refreshLayout, { once: true });
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(refreshLayout);
    }

    measureLayout();
    if (headings.length > 0) setActiveToc(headings[0].id);
    updateProgress(window.scrollY, window.innerHeight);
    syncTocByScroll(window.scrollY, window.innerHeight);
  }

  // ---- 文章页：移动端折叠目录点击后自动收起 ----
  document.querySelectorAll('.mobile-toc a[href^="#"]').forEach(link => {
    link.addEventListener('click', e => {
      const href = link.getAttribute('href');
      if (!href) return;
      e.preventDefault();
      const details = link.closest('details');
      if (details) details.open = false;
      const rawId = href.slice(1);
      const target = document.getElementById(rawId) || document.getElementById(safeDecode(rawId));
      if (target) {
        const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
        target.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' });
        history.replaceState(null, '', href);
      }
    });
  });

  // ---- 剪贴板复制 helper ----
  const writeClipboard = async text => {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return;
    }
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.setAttribute('aria-hidden', 'true');
    ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0;pointer-events:none;';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    if (!ok) throw new Error('copy failed');
  };

  // ---- 代码块一键复制 ----
  document.querySelectorAll('.code-copy-btn').forEach(btn => {
    const origin = btn.textContent;
    let timer = null;
    btn.addEventListener('click', async () => {
      const code = btn.closest('.code-block')?.querySelector('pre code');
      if (!code) return;
      clearTimeout(timer);
      try {
        await writeClipboard(code.textContent || '');
        btn.textContent = '已复制';
      } catch (_) {
        btn.textContent = '复制失败';
      }
      timer = setTimeout(() => { btn.textContent = origin; }, 1600);
    });
  });

  // 脚注只在引用处展示，不跳转到文末。
  const fnRefs = document.querySelectorAll('.fn-ref');
  let closeFnPop = () => {};
  if (fnRefs.length) {
    let active = null;
    let hideTimer;
    let openScrollY = 0;
    const cancelHide = () => clearTimeout(hideTimer);
    const hideSoon = () => {
      cancelHide();
      hideTimer = setTimeout(closeFnPop, 160);
    };
    closeFnPop = () => {
      cancelHide();
      if (!active) return;
      active.pop.hidden = true;
      active.ref.setAttribute('aria-expanded', 'false');
      active = null;
    };

    function show(ref, pop) {
      cancelHide();
      if (active?.ref === ref) return;
      closeFnPop();
      const anchor = ref.getBoundingClientRect();
      const topBound = (siteHeader?.getBoundingClientRect().bottom || 0) + 10;
      const roomAbove = anchor.top - topBound - 8;
      const roomBelow = innerHeight - anchor.bottom - 20;
      pop.style.maxHeight = Math.max(60, roomAbove, roomBelow) + 'px';
      pop.hidden = false;
      const { width, height } = pop.getBoundingClientRect();
      const left = anchor.left + (anchor.width - width) / 2;
      const above = roomAbove >= height || roomAbove > roomBelow;
      const top = above ? anchor.top - height - 8 : anchor.bottom + 8;
      pop.style.left = Math.max(12, Math.min(left, root.clientWidth - width - 12)) + 'px';
      pop.style.top = Math.max(topBound, top) + 'px';
      pop.scrollTop = 0;
      ref.setAttribute('aria-expanded', 'true');
      active = { ref, pop };
      openScrollY = scrollY;
    }

    fnRefs.forEach(ref => {
      const pop = document.getElementById(ref.getAttribute('aria-describedby'));
      if (!pop) return;
      ref.addEventListener('pointerenter', event => {
        if (event.pointerType === 'mouse') show(ref, pop);
      });
      ref.addEventListener('pointerleave', event => {
        if (event.pointerType === 'mouse' && active?.ref === ref) hideSoon();
      });
      ref.addEventListener('focus', () => {
        if (ref.matches(':focus-visible')) show(ref, pop);
      });
      ref.addEventListener('blur', () => {
        if (active?.ref === ref) hideSoon();
      });
      ref.addEventListener('click', () => {
        if (active?.ref === ref) closeFnPop();
        else show(ref, pop);
      });
    });
    document.querySelectorAll('.fn-popover').forEach(pop => {
      pop.addEventListener('pointerenter', cancelHide);
      pop.addEventListener('pointerleave', event => {
        if (event.pointerType === 'mouse') hideSoon();
      });
      pop.addEventListener('focusin', cancelHide);
      pop.addEventListener('focusout', hideSoon);
    });
    document.addEventListener('pointerdown', event => {
      if (active && !active.pop.contains(event.target) && !active.ref.contains(event.target)) closeFnPop();
    });
    window.addEventListener('scroll', () => {
      if (active && Math.abs(scrollY - openScrollY) > 12) closeFnPop();
    }, { passive: true });
    window.addEventListener('resize', closeFnPop);
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape') closeFnPop();
    });
  }

  // 署名在首次滚到页脚时写一次。完整路径是无 JS 和减少动态效果时的静态帧。
  const signature = document.querySelector('.footer-signature');
  if (signature && 'IntersectionObserver' in window) {
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const strokes = [...signature.querySelectorAll('path')];
    if (!reduced.matches && strokes.length) {
      const seconds = 6;
      let total = 0;
      const spans = strokes.map(path => {
        const start = total;
        const length = path.getTotalLength();
        total += length;
        path.style.visibility = 'hidden';
        path.style.strokeDasharray = length + ' ' + (length + 1);
        return { path, start, length };
      });
      const last = spans[Number(signature.dataset.lastStroke)].start;
      // 前六个字母连续加速到自然速度；末字母的速度曲线积分为 1/2。
      const speed = (last / (1 - 0.4 / 3) + 2 * (total - last)) / seconds;
      const tailDuration = 2 * (total - last) / speed;
      const tailStart = seconds - tailDuration;
      let index = 0;
      let progress = 0;
      let frame = 0;
      let previous = null;
      let credit = 0.5;
      let inView = false;

      const paint = distance => {
        while (index < spans.length) {
          const { path, start, length } = spans[index];
          path.style.visibility = 'visible';
          if (distance < start + length) {
            path.style.strokeDashoffset = Math.max(0, length - (distance - start));
            break;
          }
          path.style.strokeDashoffset = '0';
          index++;
        }
      };

      const finish = () => {
        cancelAnimationFrame(frame);
        observer.disconnect();
        reduced.removeEventListener('change', finish);
        document.removeEventListener('visibilitychange', sync);
        for (const path of strokes) path.style.cssText = '';
      };

      function tick(now) {
        if (previous !== null) progress += (now - previous) / 1000;
        previous = now;
        if (progress >= seconds) return finish();
        if (progress < tailStart) {
          const u = progress / tailStart;
          paint(speed * tailStart * (0.6 * u + 0.4 * u * u * (1 - u / 3)));
        } else {
          // 用屏幕自己的 rAF 作最高帧率。1 - smoothstep 同时控制弧长速度与绘制频率。
          const u = (progress - tailStart) / tailDuration;
          credit += 1 - u * u * (3 - 2 * u);
          if (credit >= 1) {
            credit -= 1;
            paint(last + (total - last) * (2 * u - 2 * u ** 3 + u ** 4));
          }
        }
        frame = requestAnimationFrame(tick);
      }

      function sync() {
        cancelAnimationFrame(frame);
        previous = null;
        if (inView && !document.hidden) frame = requestAnimationFrame(tick);
      }
      const observer = new IntersectionObserver(([entry]) => {
        inView = entry.intersectionRatio >= 0.35;
        sync();
      }, { threshold: 0.35 });
      observer.observe(signature);
      document.addEventListener('visibilitychange', sync);
      reduced.addEventListener('change', finish);
    }
  }

  // ---- 全站本地检索弹窗（⌘K / Ctrl+K / /） ----
  const searchOpenBtn = document.querySelector('[data-search-open]');
  const backdrop = document.querySelector('[data-search-backdrop]');
  if (backdrop) {
    const input = backdrop.querySelector('[data-search-input]');
    const resultsEl = backdrop.querySelector('[data-search-results]');
    const closeBtn = backdrop.querySelector('[data-search-close]');
    let indexData = null;
    let loadingPromise = null;
    let selectedIdx = 0;
    let currentMatches = [];
    let lastFocused = null;

    const escapeHtml = str => String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

    const highlightText = (text, query) => {
      const safe = escapeHtml(text);
      if (!query) return safe;
      const escapedQ = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      return safe.replace(new RegExp(`(${escapedQ})`, 'ig'), '<mark>$1</mark>');
    };

    const resolvePostUrl = rawUrl => {
      const cleaned = rawUrl.replace(/^\/+/, '');
      try {
        const target = new URL(cleaned, new URL(searchUrl, location.href));
        if (target.protocol === 'file:' && target.pathname.endsWith('/')) target.pathname += 'index.html';
        return target.href;
      } catch (_) {
        return cleaned;
      }
    };

    const loadIndex = () => {
      if (indexData) return Promise.resolve(indexData);
      if (!loadingPromise) {
        const embedded = document.getElementById('offline-search');
        const local = () => JSON.parse(embedded.textContent);
        loadingPromise = (embedded && location.protocol === 'file:'
          ? Promise.resolve().then(local)
          : fetch(searchUrl).then(res => {
              if (!res.ok) throw new Error('index fetch failed');
              return res.json();
            }).catch(local))
          .then(data => {
            indexData = Array.isArray(data)
              ? data.map(item => ({
                ...item,
                _hay: `${item.title} ${item.summary} ${item.channel_label} ${(item.tags || []).join(' ')} ${item.excerpt || ''}`.toLowerCase()
              }))
              : [];
            return indexData;
          })
          .catch(() => {
            loadingPromise = null;
            return null;
          });
      }
      return loadingPromise;
    };

    const pickSnippet = (item, query) => {
      const summary = item.summary || '';
      const excerpt = item.excerpt || '';
      if (!query) return summary || excerpt;
      const lowerQ = query.toLowerCase();
      if (summary.toLowerCase().includes(lowerQ)) return summary;
      const pos = excerpt.toLowerCase().indexOf(lowerQ);
      if (pos === -1) return summary || excerpt;
      const start = Math.max(0, pos - 28);
      const end = Math.min(excerpt.length, pos + query.length + 52);
      return `${start > 0 ? '…' : ''}${excerpt.slice(start, end)}${end < excerpt.length ? '…' : ''}`;
    };

    const renderResults = (query, failed = false) => {
      const q = query.trim();
      const lower = q.toLowerCase();
      if (failed) {
        currentMatches = [];
        resultsEl.innerHTML = '<div class="search-empty">索引载入失败，请稍后重试</div>';
        return;
      }
      const list = indexData || [];
      currentMatches = (!lower
        ? list
        : list.filter(item => item._hay.includes(lower))).slice(0, 30);
      selectedIdx = 0;
      if (currentMatches.length === 0) {
        resultsEl.innerHTML = `<div class="search-empty">${q ? '无匹配结果' : '暂无可检索文章'}</div>`;
        return;
      }
      resultsEl.innerHTML = currentMatches.map((item, idx) => {
        const snippet = pickSnippet(item, q);
        return `<a class="search-result-item${idx === 0 ? ' is-selected' : ''}" href="${escapeHtml(resolvePostUrl(item.url))}" data-search-idx="${idx}">` +
          `<div class="search-result-meta"><span class="search-result-channel">${escapeHtml(item.channel_label || item.channel)}</span><span>${escapeHtml(item.date)}</span></div>` +
          `<div class="search-result-title">${highlightText(item.title, q)}</div>` +
          `<div class="search-result-excerpt">${highlightText(snippet, q)}</div>` +
          `</a>`;
      }).join('');
    };

    const updateSelected = () => {
      const nodes = resultsEl.querySelectorAll('.search-result-item');
      nodes.forEach((node, i) => {
        node.classList.toggle('is-selected', i === selectedIdx);
        if (i === selectedIdx) node.scrollIntoView({ block: 'nearest' });
      });
    };

    let hideSearchTimer = null;
    let searchDebounceTimer = null;
    let pendingSubmit = false;
    const isSearchOpen = () => backdrop.classList.contains('is-open');
    const openSelected = () => {
      const item = currentMatches[selectedIdx];
      if (item) location.href = resolvePostUrl(item.url);
    };

    // 方向键或回车前同步冲刷 80ms 输入防抖，确保命中最新匹配列表
    const flushSearchDebounce = () => {
      if (searchDebounceTimer === null) return;
      clearTimeout(searchDebounceTimer);
      searchDebounceTimer = null;
      if (indexData !== null) {
        renderResults(input.value);
      }
    };

    const scheduleRender = value => {
      clearTimeout(searchDebounceTimer);
      searchDebounceTimer = null;
      if (indexData === null) return;
      if (!value.trim()) {
        renderResults('');
        return;
      }
      searchDebounceTimer = setTimeout(() => {
        searchDebounceTimer = null;
        renderResults(value);
      }, 80);
    };

    const openSearch = () => {
      closeFnPop();
      clearTimeout(hideSearchTimer);
      lastFocused = document.activeElement;
      backdrop.hidden = false;
      void backdrop.offsetWidth;
      backdrop.classList.add('is-open');
      input.focus();
      document.body.style.overflow = 'hidden';
      if (!indexData) {
        resultsEl.innerHTML = '<div class="search-empty">正在载入索引…</div>';
      }
      loadIndex().then(data => {
        if (!isSearchOpen()) return;
        renderResults(input.value, data === null);
        if (pendingSubmit) {
          pendingSubmit = false;
          openSelected();
        }
      });
    };

    const closeSearch = () => {
      pendingSubmit = false;
      clearTimeout(searchDebounceTimer);
      searchDebounceTimer = null;
      backdrop.classList.remove('is-open');
      document.body.style.overflow = '';
      clearTimeout(hideSearchTimer);
      hideSearchTimer = setTimeout(() => {
        if (!isSearchOpen()) backdrop.hidden = true;
      }, 180);
      if (lastFocused && lastFocused !== document.body && typeof lastFocused.focus === 'function') {
        lastFocused.focus();
      } else {
        input.blur();
      }
    };

    const getFocusableInModal = () => Array.from(
      backdrop.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])')
    ).filter(el => el.offsetParent !== null);

    if (searchOpenBtn) searchOpenBtn.addEventListener('click', openSearch);
    if (closeBtn) closeBtn.addEventListener('click', closeSearch);
    backdrop.addEventListener('click', e => {
      if (e.target === backdrop) closeSearch();
    });
    resultsEl.addEventListener('pointermove', e => {
      const itemEl = e.target.closest('.search-result-item');
      if (!itemEl || !resultsEl.contains(itemEl)) return;
      const idx = Number(itemEl.dataset.searchIdx);
      if (!Number.isInteger(idx) || idx < 0 || idx >= currentMatches.length || idx === selectedIdx) return;
      const prev = resultsEl.querySelector('.search-result-item.is-selected');
      if (prev) prev.classList.remove('is-selected');
      itemEl.classList.add('is-selected');
      selectedIdx = idx;
    });
    // 索引到达前按回车只提交一次。继续编辑或移开焦点即撤销这次提交。
    input.addEventListener('blur', () => { pendingSubmit = false; });
    input.addEventListener('compositionstart', () => { pendingSubmit = false; });
    input.addEventListener('input', e => {
      pendingSubmit = false;
      if (e.isComposing) return;
      scheduleRender(input.value);
    });
    input.addEventListener('compositionend', () => {
      clearTimeout(searchDebounceTimer);
      searchDebounceTimer = null;
      if (indexData !== null) renderResults(input.value);
    });
    input.addEventListener('keydown', e => {
      if (e.isComposing) return;
      if (e.key === 'ArrowDown') {
        flushSearchDebounce();
        e.preventDefault();
        if (currentMatches.length > 0) {
          selectedIdx = (selectedIdx + 1) % currentMatches.length;
          updateSelected();
        }
      } else if (e.key === 'ArrowUp') {
        flushSearchDebounce();
        e.preventDefault();
        if (currentMatches.length > 0) {
          selectedIdx = (selectedIdx - 1 + currentMatches.length) % currentMatches.length;
          updateSelected();
        }
      } else if (e.key === 'Enter') {
        e.preventDefault();
        flushSearchDebounce();
        if (indexData === null) pendingSubmit = true;
        else openSelected();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        closeSearch();
      }
    });

    document.addEventListener('keydown', e => {
      if (e.isComposing) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (isSearchOpen()) closeSearch();
        else openSearch();
        return;
      }
      if (isSearchOpen()) {
        if (e.key === 'Escape') {
          e.preventDefault();
          closeSearch();
          return;
        }
        if (e.key === 'Tab') {
          const focusables = getFocusableInModal();
          if (focusables.length === 0) return;
          const first = focusables[0];
          const last = focusables[focusables.length - 1];
          if (e.shiftKey && document.activeElement === first) {
            e.preventDefault();
            last.focus();
          } else if (!e.shiftKey && document.activeElement === last) {
            e.preventDefault();
            first.focus();
          }
        }
        return;
      }
      if (isTypingTarget(e.target) || e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      if (e.key === '/') {
        e.preventDefault();
        openSearch();
      }
    });
  }
})();
