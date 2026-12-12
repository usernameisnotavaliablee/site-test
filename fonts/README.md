# 个人站字体

`source/` 保存原始字体，`web/` 放页面使用的 WOFF2 子集。A 系列的内部名称是 Anthropic Serif Web Text，页面选用 A-full。保留 Macintosh Skeletal Filled 的连笔字样子集。这两个子集仅含 `h`、`z`、`y`，无需在网页中加载完整字体。

在仓库根目录安装 `fonttools[woff]` 后可重新生成子集。

```sh
pyftsubset fonts/source/A-full.ttf --text=hzy --flavor=woff2 --output-file=fonts/web/a.woff2
pyftsubset fonts/source/MacintoshSkeletalFilled.otf --text=hzy --flavor=woff2 --output-file=fonts/web/skeletal.woff2
```

`probe/extract_glyph.py` 单独读取 `source/MacintoshSkeletalVariable.otf` 的多个字重来计算中心线。运行网站无需执行该脚本。

## 终端字体

第二幕优先使用设备上的 Consolas。标题、`hzyyyyy` 字形采样、字符流和指针文字共用这个字体设置。

没有 Consolas 时，页面加载 [Microsoft Cascadia Mono](https://github.com/microsoft/cascadia-code) 的拉丁字符可变字体，字重范围 200–700。文件 `web/cascadia-mono-latin.woff2` 取自 [@fontsource-variable/cascadia-mono 5.3.1](https://www.npmjs.com/package/@fontsource-variable/cascadia-mono/v/5.3.1)，使用 [SIL Open Font License 1.1](web/cascadia-mono-OFL.txt)。
