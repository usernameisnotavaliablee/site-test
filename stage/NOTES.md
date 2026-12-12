# 潮汐版 · 纸上排版

第三幕将终端里的 `hzyyyyy` 排成纸上的铅字，五个 `y` 的下伸部落在同一条基线上。滚动改变字距，指针和触摸改变插画动作。纸面章节标记为「01 High water」，配文为「潮水在第五笔回头。」

群青色木刻浪线托起折纸船。纸船随水线移动，五圈涟漪在下伸笔画下方散开。面向窄屏时，保留船身和上方飞鸟。

## 画面与资源

- 用 `/?stage=3` 直达。字样取自 `fonts/web/a.woff2`。字样、章号、标题和配文均用标准字重 400。位置、字号和基线由 `edition.css` 与 `site.css` 控制。
- `print.webp` 是 1672 × 941 的生成插画。Canvas 以原画坐标绘制，最高按 3840 像素宽度输出。1920 × 1080 视口、设备像素比 2 可导出 3840 × 2160 网页成图。开启减少动态效果可固定首帧。
- 第一幕沿用提交 `9d16a79` 的玻璃着色器、笔宽与时间线。背景采用高斯模糊，标准差为画面宽高的 34.5%。不支持 WebGL2 时，使用 `light.webp` 与 SVG。
- 终端的标题、字形采样和字符流共用 Consolas，缺少该字体时加载随站点提供的 Cascadia Mono。

## 第四幕

涌浪在浅水处变陡，撞上礁石，沿岩壁退回海面。用 `/?stage=4` 直达。右下角的曝光参数为版式示例。

- [场景源码和渲染方法](../tools/darkroom/README.md) 随分支保存。网页播放预先渲染的 `film.mp4`。签名、滚动缩放和停靠仍由网页控制。
- `film.js` 到第三幕才准备视频，进入第四幕时静音循环播放。离开画面或切换标签页时暂停。开启减少动态效果时只显示首帧 `film.webp`，不请求视频。
- 海报、缩略图和视频共用 `edition.css` 中的 `--film-focus` 取景位置。

## 无字插画生成提示词

Generate ONE full-bleed horizontal landscape illustration plate in 16:9, 4K UHD 3840×2160 pixels, maximum available fidelity and resolution, for the humanist design chapter of a personal interactive portfolio. Illustration layer only. The outer edges of the image are the artwork itself. Flat front-on high-resolution scan, never a mockup, NO words or letters whatsoever, no typography, no logo, no watermark, no frame or borders, no captions or characters, no numbers, no 3D rendering, no stock graphics. Decisive handmade marks and authentic irregular imprint. The sea is a line of handwriting. A single very small vermilion origami paper boat, two visible folded facets and a crooked prow, just right of center at x=69%, y=74%, floats on an extraordinarily beautiful ultramarine sea of dry-brushed cobalt printer's ink crossing the entire BOTTOM QUARTER of the sheet. Think sophisticated, poetic Japanese woodcut and a modernist artist's book. The sharp lead edge of the sea is made of FIVE long gestural lines like pen strokes, cresting and looping back in a large lively curved flourish on the far left edge, like an enormous signature drawn by the tiny folded boat. Skin of the waves made from gorgeous highly detailed parallel gouged lines, white broken linework, dry brayer scuffs and pools of cobalt, blank rice paper slits in rushing deep ink. Strong silhouette. One or two tiny gestural distant gulls very high in the sky above the boat. Take a radical low horizon. Let the wave peak JUST graze the left edge of the later typesetting. Everywhere else above y=65%, especially across the middle, a vast, quiet expanse of warm off-white parchment, tactile with visible paper pulp and a few imperfections. Boat small but distinctly readable. Restrained composition, human scale. Nothing else. Palette strictly deep ultramarine blue, ivory and a single dab of red. NO landscape scenery, no clouds, no sun.
