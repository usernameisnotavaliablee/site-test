# hzyyyyy

静态个人站，包含四套滚动开场、作品、相册和 Markdown 博客。页面、脚本、字体和媒体可从子目录提供，无需服务器端应用。

## 本地预览

在仓库根目录运行以下命令。

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

打开 [首页](http://127.0.0.1:8000/) 或 [直接看正文](http://127.0.0.1:8000/#works)。直接用文件打开也可阅读、检索和看照片。浏览器可能限制本地文件的 Canvas 像素读取，完整的纸上互动请用 HTTP。

| 入口 | 行为 |
| --- | --- |
| [潮汐](http://127.0.0.1:8000/?edition=tide&play=1) · [花序](http://127.0.0.1:8000/?edition=bloom&play=1) · [日蚀](http://127.0.0.1:8000/?edition=umbra&play=1) · [极光](http://127.0.0.1:8000/?edition=flux&play=1) | 强制从第一幕开始，滚动或方向键换幕，Esc 跳到作品 |
| `?edition=flux&stage=3` | 查看某一幕，取值 1 到 4 |
| `?at=3` · `?t=0.5` · `?t=1&th=50` · `?gl=0` | 定格问号滑行、书写进度、配色或检查降级 |
| [首页名字](http://127.0.0.1:8000/#works) | 悬停或键盘聚焦预览 GitHub 公开资料，Esc 收起，点击或回车在新标签页打开主页。预览时尝试刷新公开统计与简介，离线时显示本地快照 |
| [相册](http://127.0.0.1:8000/photos/) | 点按放大，左右方向键或横滑切换，Esc 或浏览器后退关闭 |
| [博客](http://127.0.0.1:8000/blog/) | 按 / 或 ⌘K 搜索。T 切换主题。文章小图单击暂停、继续或重播 |

每一版分别记录是否完成开场。到达正文或主动跳过后，回访只播放约一秒的签名。中途关页不记为完成。开启减少动态效果后，开场各幕呈现静帧，回访直接进入正文。

博客置顶海报的圆珠可随时拖动，单击卡片进入文章。圆珠沿用原版中心倍率 1.81，按径向位移在纸面上分别采样 RGB，实时叠入当前笔迹。无法读取 Canvas 时保留原有 SVG 封面。文章题图在书写停下后也能拖动。触屏上从圆珠向上或向下滑动可滚动页面，先横拖即可抓住圆珠。键盘聚焦卡片或题图后用方向键移动圆珠，Home 复位。

## 内容维护

- 首页和作品页使用 `templates/folio.html`、`templates/home.html` 与 `templates/work/`。作品顺序、摄影系列与图说集中在 `scripts/portfolio.py`。照片使用去掉 EXIF 和 XMP 的 WebP 多尺寸副本。
- 第一幕的笔迹、节奏和材质在 `stage/glass.js`。各版纸上动作和影片在 `stage/{tide,bloom,umbra,flux}/`。插画原型与第四幕离线渲染源码保存在各自的 `design/*` 分支。
- 在 `content/` 中新增文章，沿用已有 Markdown 文件头。`draft: true` 暂不输出，`featured: true` 置顶，`title_break` 指定标题下一行起始的文字。列表海报放在 `content/posters/`，方形题图放在 `templates/illustrations/`。动效见 `assets/ink.js`、`assets/cover-glass.js` 和 `blog/glass-writing.js`。
- 修改后在仓库根目录重建。生成器同时更新首页最近文章、正文、搜索索引、字体子集和所有静态入口。请勿直接编辑生成的 HTML。构建时会清理已移除文章的输出目录，博客下不存放其他手工目录。

```sh
python3 scripts/build_blog.py
python3 scripts/check_site.py
```

完整构建需要 [字体说明](fonts/README.md) 中的 FontTools 和 Brotli。临时预览可加 `--skip-fonts`。静态校验只用 Python 标准库。

## 许可

本仓库中本人有权授权的原创内容采用 [MITNC-1.0](LICENSE)。适用范围和第三方材料说明见 [许可范围](LICENSE-SCOPE.md)。Cascadia Mono 子集保留[原许可](fonts/web/cascadia-mono-OFL.txt)。
