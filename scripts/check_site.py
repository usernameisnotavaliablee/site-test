#!/usr/bin/env python3
"""只读校验构建产物，支持部署在任意子目录。"""

import json
import re
import sys
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urlsplit
from xml.etree import ElementTree

ROOT = Path(__file__).resolve().parents[1]
GALLERY = ROOT / "assets/photos"
ASSETS = ("stage", "assets", "blog")
ERRORS = []


def check(ok, message):
    if not ok:
        ERRORS.append(message)


class Document(HTMLParser):
    def __init__(self, path):
        super().__init__()
        self.path = path
        self.ids = set()
        self.links = []
        self.headings = []
        self.controls = []
        source = path.read_text(encoding="utf-8")
        check(not re.search(r"\{\{[A-Z_]+\}\}", source), f"{path} 有未填入的模板标记")
        check(not re.search(r"file:///|/Users/|127\.0\.0\.1", source), f"{path} 含本机地址")
        self.feed(source)
        self.close()
        check(len(self.headings) == 1, f"{path} 的 h1 数量异常")

    def handle_starttag(self, tag, attrs):
        attr = dict(attrs)
        if tag == "h1":
            self.headings.append(self.getpos())
        if tag == "img":
            check("alt" in attr, f"{self.path} 图片缺少替代文本")
        if "id" in attr:
            check(attr["id"] not in self.ids, f"{self.path} 重复 id {attr['id']}")
            self.ids.add(attr["id"])
        for k in ("aria-controls", "aria-labelledby", "aria-describedby"):
            self.controls.extend(attr.get(k, "").split())
        for k in ("href", "src", "poster", "data-search-url"):
            if attr.get(k):
                self.links.append(attr[k])
        for part in attr.get("srcset", "").split(","):
            if part.strip():
                self.links.append(part.split()[0])
        for k in ("clip-path", "mask", "filter", "fill", "stroke"):
            self.links.extend(re.findall(r"url\((#[^)]+)\)", attr.get(k, "")))


def validate_url(base, raw, docs):
    parts = urlsplit(raw)
    if parts.scheme in ("https", "http", "mailto", "data"):
        return
    check(not parts.scheme and not raw.startswith("/"), f"{base} 绝对地址 {raw}")
    dest = (base.parent / unquote(parts.path)).resolve() if parts.path else base
    if dest.is_dir():
        dest /= "index.html"
    if not dest.is_relative_to(ROOT) or not dest.is_file():
        ERRORS.append(f"{base} 的资源或链接不存在 {raw}")
        return
    if parts.fragment and dest in docs:
        check(unquote(parts.fragment) in docs[dest].ids, f"{base} 的锚点不存在 {raw}")


def main():
    pages = [ROOT / "index.html", ROOT / "about/index.html", ROOT / "photos/index.html"]
    pages.extend(sorted((ROOT / "blog").rglob("index.html")))
    pages.extend(sorted((ROOT / "work").rglob("index.html")))
    docs = {p: Document(p) for p in pages}
    for path, doc in docs.items():
        for link in doc.links:
            validate_url(path, link, docs)
        for ref in doc.controls:
            check(ref in doc.ids, f"{path} 找不到关联控件 {ref}")
    for subdir in ASSETS:
        for css in (ROOT / subdir).rglob("*.css"):
            for match in re.findall(r"url\(([^)]+)\)", css.read_text(encoding="utf-8")):
                validate_url(css, match.strip("'\""), docs)
    for edition in ("tide", "bloom", "umbra", "flux"):
        for name in ("print.js", "print.webp", "film.mp4", "film.webp", "small.webp"):
            asset = ROOT / "stage" / edition / name
            check(asset.is_file() and asset.stat().st_size > 0, f"{asset} 缺失或为空")
    for svg_dir in ("templates/illustrations", "blog/posters"):
        for svg in (ROOT / svg_dir).glob("*.svg"):
            ElementTree.parse(svg)
    for webp in GALLERY.glob("*.webp"):
        data = webp.read_bytes()
        check(data[:4] == b"RIFF" and data[8:12] == b"WEBP", f"{webp} 格式异常")
        offset = 12
        while offset + 8 <= len(data):
            chunk = data[offset:offset + 4]
            check(chunk not in (b"EXIF", b"XMP "), f"{webp} 仍有照片元数据")
            size = int.from_bytes(data[offset + 4:offset + 8], "little")
            offset += 8 + size + size % 2
    index = json.loads((ROOT / "search.json").read_text(encoding="utf-8"))
    records = set()
    for row in index:
        check(row["slug"] not in records, f"重复文章 {row['slug']}")
        records.add(row["slug"])
        validate_url(ROOT / "index.html", row["url"], docs)
    count = sum(len(d.links) for d in docs.values())
    if ERRORS:
        print("\n".join(ERRORS), file=sys.stderr)
        return 1
    print(f"通过 · {len(docs)} 个页面，{count} 个链接及资源引用，{len(index)} 篇文章，{len(list(GALLERY.glob('*.webp')))} 个无 EXIF / XMP 的照片文件")
    return 0


if __name__ == "__main__":
    sys.exit(main())
