# hzyyyyy

静态个人站，包含四套滚动开场、作品、相册和 Markdown 博客。页面、脚本、字体和媒体可从子目录提供，无需服务器端应用。

完整站在 [`codex/complete-site`](https://github.com/usernameisnotavaliablee/site-test/tree/codex/complete-site)。已有多个工作树时，用 `git worktree list` 找到这个分支的目录。以下命令都在该目录的根部执行。四个 `design/*` 分支保留插画原型与影片渲染源码。

## 本地预览

仓库已包含生成页。只看现有页面时，直接启动本地服务即可。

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

| 要改的内容 | 编辑位置 |
| --- | --- |
| 首页、关于、站内导航 | `templates/home.html`、`templates/about.html`、`templates/folio.html` |
| 作品与相册 | `scripts/portfolio.py` 中的 `WORKS`、`SERIES`，以及 `templates/work.html`、`templates/work/`、`templates/photos.html`。作品样图和短片在 `assets/work/` |
| 四幕开场 | `templates/intro.html`、`templates/visit.js`、`stage/journey.js`、`stage/glass.js`、`stage/terminal.js` 和 `stage/` 下的四个版本目录 |
| 页面样式 | `assets/folio.css`、`assets/ink.css`、`stage/intro.css`、`stage/scenes.css` 和 `blog/blog.css` |
| 文章、封面与题图 | `content/*.md`、`content/posters/`、`templates/illustrations/` |
| 博客模板和交互 | `templates/blog-index.html`、`templates/blog-post.html`、`blog/blog.js`、`blog/glass-writing.js` |
| 作品交互、手绘动画、置顶封面圆珠 | `assets/folio.js`、`assets/ink.js`、`assets/cover-glass.js` |

新增文章时沿用已有 Markdown 文件头。`draft: true` 暂不输出，`featured: true` 置顶，`title_break` 指定标题下一行起始的文字。照片使用去掉 EXIF 和 XMP 的 WebP 多尺寸副本，放在 `assets/photos/`。

### 构建与检查

完整构建需要支持 Brotli 的 `pyftsubset`，安装方法见[字体说明](fonts/README.md)。构建会清理 `blog/` 下已移除的文章目录以及 `blog/posters/` 中失效的 SVG，手工材料请放在源文件目录。

```sh
python3 scripts/build_blog.py
python3 scripts/check_site.py
```

构建脚本同时生成首页、作品、相册、关于页和博客。各页面的 `index.html`、`blog/posters/*.svg`、`search.json` 和博客字体子集由脚本写入。请修改上表中的源文件，再核对生成结果。

临时预览可用 `python3 scripts/build_blog.py --skip-fonts` 沿用现有字体，这个选项仍会重写页面。只做验证时，单独运行 `python3 scripts/check_site.py` 即可。它只用 Python 标准库，不改动站点文件。

## 许可

本仓库中本人有权授权的原创内容采用 [MITNC-1.0](LICENSE)。适用范围和第三方材料说明见 [许可范围](LICENSE-SCOPE.md)。Cascadia Mono 子集保留[原许可](fonts/web/cascadia-mono-OFL.txt)。
