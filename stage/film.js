'use strict';

// 作品卡片和减少动态效果模式只读首帧。到达第三幕后才请求视频。
function makeFilm(frame, reduced) {
  if (reduced) return () => {};

  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.loop = true;
  video.preload = 'metadata';
  video.setAttribute('aria-hidden', 'true');
  frame.append(video);

  let visible = false;
  function play() {
    if (!visible || document.hidden || !video.paused) return;
    video.play().catch(error => {
      // 某些设备的省电设置要求用户先触碰页面。
      if (error.name === 'NotAllowedError') {
        window.addEventListener('pointerdown', play, { once: true });
      }
    });
  }
  function sync() {
    if (visible && !document.hidden) play();
    else video.pause();
  }
  video.addEventListener('playing', () => video.classList.add('playing'));
  video.addEventListener('error', () => video.classList.remove('playing'));
  document.addEventListener('visibilitychange', sync);
  return (onScreen, approaching) => {
    if ((approaching || onScreen) && !video.src) video.src = 'stage/film.mp4';
    if (visible === onScreen) return;
    visible = onScreen;
    sync();
  };
}
