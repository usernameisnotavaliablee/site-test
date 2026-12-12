# 花序版 · 纸上排版

第三幕将终端里的 `hzyyyyy` 排成纸上的铅字，五个 `y` 的下伸部落在同一条基线上。滚动改变字距，指针和触摸改变插画动作。纸面章节标记为「03 Herbarium」，配文为「一阵风，五次落笔。」

植物拓印围住斜体字样。两片原画花瓣提供透印纹理，按深度、风向和角度翻转飘落。竖屏里留住右下花心。

## 画面与资源

- 用 `/?stage=3` 直达。字样取自 `fonts/web/a.woff2`。字样、章号、标题和配文均用标准字重 400。位置、字号和基线由 `edition.css` 与 `site.css` 控制。
- `print.webp` 是 1672 × 941 的生成插画。Canvas 以原画坐标绘制，最高按 3840 像素宽度输出。1920 × 1080 视口、设备像素比 2 可导出 3840 × 2160 网页成图。开启减少动态效果可固定首帧。
- 开场用五个色源做高斯模糊，标准差为画面宽高的 34.5%。`light.webp` 保存静态背景。手机和无 WebGL2 环境通过 SVG 绘制笔画。
- 终端的标题、字形采样和字符流共用 Consolas，缺少该字体时加载随站点提供的 Cascadia Mono。
- 暗房的 `film.webp` 使用生成的摄影风格示意图，画面中的曝光参数为版式示例。用 `/?stage=4` 直达。`film.js` 在原图上按风向计算花瓣的飘落、翻转与远近虚实，让花粉随风移动。离开画面后停止绘制。开启减少动态效果时只显示静帧。

## 无字插画生成提示词

Generate ONE full-bleed horizontal landscape illustration plate in 16:9, 4K UHD 3840×2160 pixels, maximum available fidelity and resolution, for the humanist design chapter of a personal interactive portfolio. Illustration layer only. The outer edges of the image are the artwork itself. Flat front-on high-resolution scan, never a mockup, NO words or letters whatsoever, no typography, no logo, no watermark, no frame or borders, no captions or characters, no numbers, no 3D rendering, no stock graphics. Decisive handmade marks and authentic irregular imprint. A spread of windblown cosmos flowers pressed between the pages of a designer's herbarium. Incredibly nuanced quiet Japanese contemporary art book print. One exquisite irregular botanical monotype in muted plum and carmine rose ink directly on an uncoated warm pale blush ivory sheet, beautiful visible paper fibers. Dramatic macro cut: from the lower RIGHT corner a tangle of elegant wiry stems arching to the right margin carries large, fragile translucent magenta cosmos blooms seen from the side and from the back, a flower nearly as big as the corner itself, its petals streaked with their actual fine veins, powdery pollen and dried ink at edges, sensitively rendered by botanical contact printing, one bloom bleeds past the right edge. Five long slender bending burgundy stems flutter like downstrokes of cursive writing across the lowest quarter. Above at top LEFT only two fallen petals separated from the flower, one lighter and further adrift, imperfect ghost transfer beside one at x=18% y=14%. Dynamic diagonal relationship and a large contemplative pause between. The entire central horizontal third from y=30% to 62% stays quiet, very light, clean paper, no stems or flowers across it. Reserve the middle of the picture for a single word to be typeset later. Keep at least 73 percent pale natural paper. No ground, vase, landscape, handwriting or added decoration. Scientific sensitivity and slight surreal scale.
