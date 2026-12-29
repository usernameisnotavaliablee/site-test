# 个人站字体

`source/` 保存原始字体，`web/` 放页面使用的 WOFF2 子集。A 系列的内部名称是 Anthropic Serif Web Text，页面选用 A-full。Macintosh Skeletal Filled 用于连笔字样。两个子集仅含 `h`、`z`、`y`，无需在网页中加载完整字体。

在仓库根目录安装 `fonttools[woff]` 后可重新生成子集。

```sh
pyftsubset fonts/source/A-full.ttf --text=hzy --flavor=woff2 --output-file=fonts/web/a.woff2
pyftsubset fonts/source/MacintoshSkeletalFilled.otf --text=hzy --flavor=woff2 --output-file=fonts/web/skeletal.woff2
```

`probe/extract_glyph.py` 单独读取 `source/MacintoshSkeletalVariable.otf` 的多个字重来计算中心线。运行网站无需执行该脚本。

## 博客字体子集

`web/anthropic-serif-regular.woff2` 与 `web/anthropic-serif-bold.woff2` 分别由 `source/A-full.ttf` 和 `source/A-bold.ttf` 经过 `python3 scripts/build_blog.py` 自动按需子集化生成，覆盖整站全部生成 HTML 的可见字符与动态界面文案。可使用 `python3 scripts/build_blog.py --skip-fonts` 跳过字体重新生成。

## 字符终端

第二幕优先使用本机 Consolas，缺少时使用随站提供的 Cascadia Mono 网页子集。原始许可见 [cascadia-mono-OFL.txt](web/cascadia-mono-OFL.txt)。
