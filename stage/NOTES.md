# 日蚀版 · 纸上排版

第三幕将终端里的 `hzyyyyy` 排成纸上的铅字，五个 `y` 的下伸部落在同一条基线上。滚动改变字距，指针和触摸改变插画动作。纸面章节标记为「02 Eclipse」，配文为「用指尖遮住太阳。」

半调剪贴的手指捏着黑色月片，绕手腕转动。铅字落在太阳下缘。竖屏里将画面移到指尖，文字下移。

## 画面与资源

- 用 `/?stage=3` 直达。字样取自 `fonts/web/a.woff2`。字样、章号、标题和配文均用标准字重 400。位置、字号和基线由 `edition.css` 与 `site.css` 控制。
- `print.webp` 是 1672 × 941 的生成插画。Canvas 以原画坐标绘制，最高按 3840 像素宽度输出。1920 × 1080 视口、设备像素比 2 可导出 3840 × 2160 网页成图。开启减少动态效果可固定首帧。
- 第一幕沿用提交 `9d16a79` 的玻璃着色器、笔宽与时间线。背景采用高斯模糊，标准差为画面宽高的 34.5%。不支持 WebGL2 时，使用 `light.webp` 与 SVG。
- 终端的标题、字形采样和字符流共用 Consolas，缺少该字体时加载随站点提供的 Cascadia Mono。

## 第四幕

云层的透光率随厚度变化，遮住太阳后山谷也会变暗。用 `/?stage=4` 直达。右下角的曝光参数为版式示例。

- [场景源码和渲染方法](../tools/darkroom/README.md) 随分支保存。网页播放预先渲染的 `film.mp4`。签名、滚动缩放和停靠仍由网页控制。
- `film.js` 到第三幕才准备视频，进入第四幕时静音循环播放。离开画面或切换标签页时暂停。开启减少动态效果时只显示首帧 `film.webp`，不请求视频。
- 海报、缩略图和视频共用 `edition.css` 中的 `--film-focus` 取景位置。

## 无字插画生成提示词

Generate ONE full-bleed horizontal landscape illustration plate in 16:9, 4K UHD 3840×2160 pixels, maximum available fidelity and resolution, for the humanist design chapter of a personal interactive portfolio. Illustration layer only. The outer edges of the image are the artwork itself. Flat front-on high-resolution scan, never a mockup, NO words or letters whatsoever, no typography, no logo, no watermark, no frame or borders, no captions or characters, no numbers, no 3D rendering, no stock graphics. Decisive handmade marks and authentic irregular imprint. An eclipse is being made by hand. A sparse, self-assured, radically off-centre 1960s experimental book cover. VERY LARGE imperfect circle of saturated vermilion orange ink screenprinted onto creamy warm buff fibrous paper in upper RIGHT, centered around x=77%, y=23%, cropped decisively by the TOP of the sheet. Lower right edge of that disc is interrupted by a highly tactile oversized side silhouette of a real cut-out charcoal-black right hand reaching in FROM THE FAR RIGHT, pinching a small round black cut-paper moon with thumb and index finger as if placing it in front of that red sun. Hand is a flat ink-black halftone photographic cutout, grain and white highlights reveal skin, two elegant fingertips and gesture very clear. Small black disc exists INSIDE orange disc, as if setting up an eclipse. Gesture and sun occupy only the top right third. One faint curved line of 5 tiny graphite alignment marks on an arc around the sun. Vast quiet warm natural uncoated paper field lower half and entire left half. Deliberately leave y=46%-88% entirely open for later typography to nearly graze the disc. Decisive abstract scale, a handmade paper-theatre of light and shadow, no other objects. Strong bright vermilion, matte sooty black and cream only. No black background, no borders, no gradients. Art for a personal typography portfolio.
