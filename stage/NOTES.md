# 极光版 · 纸上排版

第三幕将终端里的 `hzyyyyy` 排成纸上的铅字，五个 `y` 的下伸部落在同一条基线上。滚动改变字距，指针和触摸改变插画动作。纸面章节标记为「04 Signal」，配文为「把鸟鸣排成一行。」

鸟喙的声波化作五行脉冲，沿版画中的电线向右移动。纸带小孔依次透光。竖屏以鸟为取景中心。

## 画面与资源

- 用 `/?stage=3` 直达。字样取自 `fonts/web/a.woff2`。字样、章号、标题和配文均用标准字重 400。位置、字号和基线由 `edition.css` 与 `site.css` 控制。
- `print.webp` 是 1672 × 941 的生成插画。Canvas 以原画坐标绘制，最高按 3840 像素宽度输出。1920 × 1080 视口、设备像素比 2 可导出 3840 × 2160 网页成图。开启减少动态效果可固定首帧。
- 第一幕沿用提交 `9d16a79` 的玻璃着色器、笔宽与时间线。背景采用高斯模糊，标准差为画面宽高的 34.5%。不支持 WebGL2 时，使用 `light.webp` 与 SVG。
- 终端的标题、字形采样和字符流共用 Consolas，缺少该字体时加载随站点提供的 Cascadia Mono。

## 第四幕

列车经过多个街区，近处的钢梁掠过窗前，远塔缓慢后移。用 `/?stage=4` 直达。右下角的曝光参数为版式示例。

- [场景源码和渲染方法](../tools/darkroom/README.md) 随分支保存。网页播放预先渲染的 `film.mp4`。签名、滚动缩放和停靠仍由网页控制。
- `film.js` 到第三幕才准备视频，进入第四幕时静音循环播放。离开画面或切换标签页时暂停。开启减少动态效果时只显示首帧 `film.webp`，不请求视频。
- 海报、缩略图和视频共用 `edition.css` 中的 `--film-focus` 取景位置。

## 无字插画生成提示词

Generate ONE full-bleed horizontal landscape illustration plate in 16:9, 4K UHD 3840×2160 pixels, maximum available fidelity and resolution, for the humanist design chapter of a personal interactive portfolio. Illustration layer only. The outer edges of the image are the artwork itself. Flat front-on high-resolution scan, never a mockup, NO words or letters whatsoever, no typography, no logo, no watermark, no frame or borders, no captions or characters, no numbers, no 3D rendering, no stock graphics. Decisive handmade marks and authentic irregular imprint. Five fine black telegraph lines become a music stave and a digital signal. A bold minimal 20th-century experimental print. Sweeping diagonally from the upper left across the UPPER QUARTER, FIVE very long slightly irregular ink wires gently bow down under the weight of ONE small black swift perched in profile with a forked tail, near x=34% y=20%. Tangible black hand-carved linocut bird, dry graphite feather details scraped through the ink. As the lines reach the top right they break up into many uneven black square pulses like a dot matrix glitch, with one brilliant chartreuse yellow-green strip of misregistered transparent ink underneath that glitch. Pale cool warm-greyish ivory toothy paper. In the extreme BOTTOM RIGHT corner a strong diagonal cropped fragment of a chartreuse perforated paper punch tape with rows of punched black holes echoes the signal, like a photostat collage positioned casually on paper, not a frame. Very spare graphic tension across the page. The wires are thin with no posts and are confined to the upper quarter. All of the central part y=32% through y=72% MUST remain warm ivory lightly grainy paper only, enormous unmarked negative space, a hand-set name will be added there later. Tiny broken ink flecks along the wire. Strict black, sparing fluorescent yellow-green, faint graphite, ivory unprinted stock. No other subjects, scenery, pattern, diagrams, or decorations.
