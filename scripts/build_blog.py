#!/usr/bin/env python3
"""将 content/*.md 预渲染为 Anthropic 风格的静态博客并按需子集化本地字体。"""

from __future__ import annotations

import argparse
import hashlib
import html
import json
import math
import os
import re
import shutil
import subprocess
import sys
import tempfile
from dataclasses import dataclass, field
from html.parser import HTMLParser
from pathlib import Path
from typing import Dict, List, Optional, Tuple

ROOT = Path(__file__).resolve().parent.parent
CONTENT_DIR = ROOT / "content"
TEMPLATES_DIR = ROOT / "templates"
BLOG_DIR = ROOT / "blog"
POSTERS_DIR = BLOG_DIR / "posters"
FONTS_SOURCE_DIR = ROOT / "fonts" / "source"
FONTS_WEB_DIR = ROOT / "fonts" / "web"

BLOG_TITLE = "hzyyyyy — Blog"
BLOG_DESC = "记录图形渲染、工程拆解、暗房冲洗参数与零散短文。"

CHANNELS: Dict[str, str] = {
    "tech": "工程",
    "writing": "文字",
    "photo": "暗房",
    "notes": "备忘",
}

CHANNEL_COVERS: Dict[str, Tuple[str, ...]] = {
    "tech": ("#d6dee4", "#e6e3da"),
    "writing": ("#e5d5c8", "#cdd8d0"),
    "photo": ("#ccc8bf", "#d6ccc2"),
    "notes": ("#dfd2cf", "#ddd9ce"),
}

CHANNEL_DEFAULT_MOTIF: Dict[str, str] = {
    "tech": "prism",
    "writing": "weave",
    "photo": "horizon",
    "notes": "nodes",
}

DYNAMIC_UI_CHARS = (
    "浅色深色切换为主题搜索文章已复制复制失败无匹配结果暂无可检索文章正在载入索引"
    "列表卡片篇返回文章列表目录展开收起注释上一篇下一篇约分钟更新全部频道筛选"
    "选择打开关闭返回首页该频道暂无文章"
    "置顶拍摄与冲洗参数相邻段落链接跳到正文"
    "按领域浏览图形渲染工程拆解文字归档胶片暗房随笔俳句"
    "显影冲洗调色参数记录备忘浏览全部索引"
    "“”‘’—…·「」『』《》（）、：；？！，。℃±×÷→←↑↓⌘＋－"
)

@dataclass
class Post:
    slug: str
    title: str
    date: str
    updated: str
    channel: str
    summary: str
    illustration: str
    tags: List[str]
    featured: bool
    draft: bool
    cover_motif: str
    cover_bg: str
    cover_image: str
    cover_poster: str
    photo_meta: List[Tuple[str, str]]
    body_md: str
    title_break: str = ""
    body_html: str = ""
    plain_text: str = ""
    toc: List[Tuple[int, str, str]] = field(default_factory=list)
    read_min: int = 1
    cover_svg: str = ""


class VisibleTextExtractor(HTMLParser):
    """提取 HTML 中的可见文本节点，跳过 script、style 和 svg。"""

    _BLOCK_TAGS = frozenset({
        "br", "p", "div", "li", "tr", "th", "td",
        "h1", "h2", "h3", "h4", "h5", "h6",
        "blockquote", "hr", "pre", "figcaption", "section",
    })

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self._skip_depth = 0
        self.parts: List[str] = []

    def handle_starttag(self, tag: str, attrs: list) -> None:
        low = tag.lower()
        if low in ("script", "style", "svg"):
            self._skip_depth += 1
            return
        if self._skip_depth == 0 and low in self._BLOCK_TAGS:
            self.parts.append(" ")

    def handle_startendtag(self, tag: str, attrs: list) -> None:
        low = tag.lower()
        if self._skip_depth == 0 and low in ("br", "hr"):
            self.parts.append(" ")

    def handle_endtag(self, tag: str) -> None:
        low = tag.lower()
        if low in ("script", "style", "svg") and self._skip_depth > 0:
            self._skip_depth -= 1
            return
        if self._skip_depth == 0 and low in self._BLOCK_TAGS:
            self.parts.append(" ")

    def handle_data(self, data: str) -> None:
        if self._skip_depth == 0:
            self.parts.append(data)

    def get_text(self) -> str:
        return "".join(self.parts)


_BOLD_CJK_RANGES: Tuple[Tuple[int, int], ...] = (
    (0x2E80, 0x2EFF),
    (0x3000, 0x303F),
    (0x3400, 0x4DBF),
    (0x4E00, 0x9FFF),
    (0xF900, 0xFAFF),
    (0xFE30, 0xFE4F),
    (0xFF00, 0xFFEF),
)


def _is_bold_cjk_char(ch: str) -> bool:
    cp = ord(ch)
    return any(lo <= cp <= hi for lo, hi in _BOLD_CJK_RANGES)


class BoldTextExtractor(HTMLParser):
    """提取 HTML 中使用粗体衬线字体的文本（strong、b、h2、h3）。"""

    _BOLD_TAGS = frozenset({"strong", "b", "h2", "h3"})
    _SKIP_TAGS = frozenset({"script", "style", "svg", "code", "pre"})

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self._bold_depth = 0
        self._skip_depth = 0
        self.parts: List[str] = []

    def handle_starttag(self, tag: str, attrs: list) -> None:
        low = tag.lower()
        if low in self._SKIP_TAGS:
            self._skip_depth += 1
        elif self._skip_depth == 0 and low in self._BOLD_TAGS:
            self._bold_depth += 1

    def handle_endtag(self, tag: str) -> None:
        low = tag.lower()
        if low in self._SKIP_TAGS and self._skip_depth > 0:
            self._skip_depth -= 1
        elif self._skip_depth == 0 and low in self._BOLD_TAGS and self._bold_depth > 0:
            self._bold_depth -= 1

    def handle_data(self, data: str) -> None:
        if self._bold_depth > 0 and self._skip_depth == 0:
            self.parts.append(data)

    def get_text(self) -> str:
        return "".join(self.parts)


def strip_html(raw: str) -> str:
    parser = VisibleTextExtractor()
    parser.feed(raw)
    text = re.sub(r"\s+", " ", parser.get_text()).strip()
    return text


def esc(value: str) -> str:
    return html.escape(value, quote=True)


def parse_scalar(value: str) -> object:
    s = value.strip()
    if s.lower() == "true":
        return True
    if s.lower() == "false":
        return False
    if s.startswith("[") and s.endswith("]"):
        inner = s[1:-1].strip()
        if not inner:
            return []
        items: List[str] = []
        for match in re.finditer(r'\s*(?:"((?:\\.|[^"])*)"|\'([^\']*)\'|([^,]+))', inner):
            token = match.group(1)
            if token is not None:
                items.append(token.replace('\\"', '"'))
            elif match.group(2) is not None:
                items.append(match.group(2))
            else:
                part = match.group(3).strip()
                if part:
                    items.append(part)
        return items
    if s.startswith('"') and s.endswith('"') and len(s) >= 2:
        return s[1:-1].replace('\\"', '"').replace("\\\\", "\\")
    if s.startswith("'") and s.endswith("'") and len(s) >= 2:
        return s[1:-1]
    return s


def parse_frontmatter(raw: str, fallback_slug: str) -> Tuple[Dict[str, object], str]:
    text = raw.replace("\r\n", "\n").replace("\r", "\n")
    meta: Dict[str, object] = {}
    body = text
    if text.startswith("---\n"):
        end = text.find("\n---\n", 4)
        if end != -1:
            fm_block = text[4:end]
            body = text[end + 5:]
            pending_key: Optional[str] = None
            for line in fm_block.split("\n"):
                stripped = line.strip()
                if not stripped or stripped.startswith("#"):
                    continue
                if stripped.startswith("- ") and pending_key:
                    existing = meta.get(pending_key)
                    if not isinstance(existing, list):
                        meta[pending_key] = []
                    meta[pending_key].append(str(parse_scalar(stripped[2:])))
                    continue
                if ":" in line:
                    key, val = line.split(":", 1)
                    key = key.strip()
                    val = val.strip()
                    if not val:
                        meta[key] = ""
                        pending_key = key
                    else:
                        meta[key] = parse_scalar(val)
                        pending_key = None
    meta.setdefault("slug", fallback_slug)
    return meta, body.strip()


def sanitize_url(url: str) -> str:
    s = url.strip()
    if not s:
        return ""
    lower = s.lower()
    if ":" in s.split("/", 1)[0].split("?", 1)[0].split("#", 1)[0]:
        if not lower.startswith(("http://", "https://", "mailto:")):
            return "#"
    return s


def derive_slug(path: Path) -> str:
    stem = path.stem
    matched = re.match(r"^\d{4}-\d{2}-\d{2}-(.+)$", stem)
    return matched.group(1) if matched else stem


# ---- 语法高亮（单遍正则分词，避免嵌套 span 冲突） ----
LANG_KEYWORDS: Dict[str, Tuple[str, ...]] = {
    "python": (
        "def", "class", "return", "import", "from", "as", "if", "elif", "else",
        "for", "while", "in", "not", "and", "or", "is", "None", "True", "False",
        "with", "try", "except", "finally", "raise", "yield", "lambda", "pass",
        "break", "continue", "async", "await",
    ),
    "js": (
        "const", "let", "var", "function", "return", "if", "else", "for", "while",
        "new", "true", "false", "null", "undefined", "async", "await", "try",
        "catch", "throw", "class", "extends", "import", "export", "from", "of",
        "in", "typeof", "this",
    ),
    "glsl": (
        "const", "uniform", "varying", "attribute", "in", "out", "layout", "void",
        "float", "int", "bool", "vec2", "vec3", "vec4", "mat2", "mat3", "mat4",
        "sampler2D", "if", "else", "for", "while", "return", "true", "false",
        "precision", "highp", "mediump", "lowp",
    ),
    "css": (
        "from", "to", "not", "and", "only", "screen", "media", "keyframes",
        "supports", "var", "calc", "clamp", "min", "max", "rgb", "rgba",
    ),
    "bash": (
        "if", "then", "else", "fi", "for", "do", "done", "in", "export", "cd",
        "echo", "return", "exit", "true", "false", "python3", "node", "git",
    ),
    "json": ("true", "false", "null"),
    "yaml": ("true", "false", "null"),
}


def normalize_lang(lang: str) -> str:
    low = lang.strip().lower()
    aliases = {
        "py": "python",
        "javascript": "js",
        "mjs": "js",
        "ts": "js",
        "typescript": "js",
        "frag": "glsl",
        "vert": "glsl",
        "c": "glsl",
        "cpp": "glsl",
        "sh": "bash",
        "shell": "bash",
        "zsh": "bash",
        "yml": "yaml",
    }
    return aliases.get(low, low)


def highlight_code(code: str, lang: str) -> str:
    norm = normalize_lang(lang)
    keywords = LANG_KEYWORDS.get(norm)
    if not keywords:
        return html.escape(code)

    kw_pat = r"\b(?:" + "|".join(re.escape(k) for k in keywords) + r")\b"
    if norm in ("python", "bash", "yaml"):
        comment_pat = r"#[^\n]*"
    elif norm == "css":
        comment_pat = r"/\*[\s\S]*?\*/"
    else:
        comment_pat = r"//[^\n]*|/\*[\s\S]*?\*/"

    token_re = re.compile(
        rf"(?P<com>{comment_pat})"
        rf"|(?P<str>\"(?:\\.|[^\"\\\n])*\"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`)"
        rf"|(?P<num>\b\d+(?:\.\d+)?(?:e[+-]?\d+)?\b)"
        rf"|(?P<kw>{kw_pat})"
        rf"|(?P<fn>\b[A-Za-z_][A-Za-z0-9_]*(?=\s*\())"
    )

    out: List[str] = []
    pos = 0
    for match in token_re.finditer(code):
        if match.start() > pos:
            out.append(html.escape(code[pos:match.start()]))
        kind = match.lastgroup
        raw_tok = html.escape(match.group(0))
        out.append(f'<span class="tok-{kind}">{raw_tok}</span>')
        pos = match.end()
    if pos < len(code):
        out.append(html.escape(code[pos:]))
    return "".join(out)


def inline_code(code: str) -> str:
    """按标识符、函数调用、常量和数字着色。分词后统一转义。"""
    tokens = re.finditer(r"[a-zA-Z_$][\w$]*|\d+(?:\.\d*)?(?:[eE][+-]?\d+)?", code)
    parts = []
    start = 0
    for token in tokens:
        word = token.group()
        if word[0].isdigit():
            kind = "num"
        elif re.match(r"\s*\(", code[token.end():]):
            kind = "fn"
        elif word.isupper():
            kind = "kw"
        else:
            kind = "id"
        parts.append(html.escape(code[start:token.start()]))
        parts.append(f'<span class="tok-{kind}">{html.escape(word)}</span>')
        start = token.end()
    parts.append(html.escape(code[start:]))
    return '<code class="inline-code">' + "".join(parts) + "</code>"


# ---- Markdown 渲染器 ----
class MarkdownRenderer:
    def __init__(self) -> None:
        self.toc: List[Tuple[int, str, str]] = []
        self._heading_ids: Dict[str, int] = {}
        self._fn_defs: Dict[str, str] = {}
        self._fn_order: List[str] = []
        self._fn_index: Dict[str, int] = {}
        self._code_blocks: List[Tuple[str, str]] = []

    def render(self, md: str) -> str:
        text = md.replace("\r\n", "\n").replace("\r", "\n")
        text = self._extract_fences(text)
        text = self._extract_footnotes(text)
        body_html = self._parse_blocks(text.split("\n"))
        if self._fn_order:
            body_html += "\n" + self._render_footnotes()
        return body_html

    def _extract_fences(self, text: str) -> str:
        lines = text.split("\n")
        out: List[str] = []
        i = 0
        while i < len(lines):
            fence = re.match(r"^```([A-Za-z0-9_+-]*)\s*$", lines[i])
            if fence:
                lang = fence.group(1)
                buf: List[str] = []
                i += 1
                while i < len(lines) and not re.match(r"^```\s*$", lines[i]):
                    buf.append(lines[i])
                    i += 1
                token = f"\x00CODEBLOCK{len(self._code_blocks)}\x00"
                self._code_blocks.append((lang, "\n".join(buf)))
                out.append(token)
            else:
                out.append(lines[i])
            i += 1
        return "\n".join(out)

    def _extract_footnotes(self, text: str) -> str:
        lines = text.split("\n")
        out: List[str] = []
        i = 0
        while i < len(lines):
            matched = re.match(r"^\[\^([^\]]+)\]:\s*(.*)$", lines[i])
            if matched:
                key = matched.group(1).strip()
                parts = [matched.group(2).strip()]
                i += 1
                while i < len(lines) and (lines[i].startswith("  ") or lines[i].startswith("\t")):
                    parts.append(lines[i].strip())
                    i += 1
                self._fn_defs[key] = " ".join(p for p in parts if p)
                continue
            out.append(lines[i])
            i += 1
        return "\n".join(out)

    def _make_heading_id(self, title_text: str, idx: int) -> str:
        ascii_part = re.sub(r"[^a-z0-9]+", "-", title_text.lower()).strip("-")
        base = f"s-{ascii_part}" if ascii_part and len(ascii_part) >= 2 else f"sec-{idx}"
        count = self._heading_ids.get(base, 0) + 1
        self._heading_ids[base] = count
        return base if count == 1 else f"{base}-{count}"

    def _render_code_block(self, lang: str, code: str) -> str:
        label = lang.strip() or "text"
        highlighted = highlight_code(code, lang)
        return (
            f'<div class="code-block">'
            f'<div class="code-head"><span>{esc(label)}</span>'
            f'<button class="code-copy-btn" type="button">复制</button></div>'
            f'<pre tabindex="0"><code class="lang-{esc(normalize_lang(label))}">{highlighted}</code></pre>'
            f'</div>'
        )

    def _render_inline(self, text: str) -> str:
        tokens: List[str] = []

        def stash(rendered: str) -> str:
            idx = len(tokens)
            tokens.append(rendered)
            return f"\x00INL{idx}\x00"

        # 保护行内代码
        work = re.sub(
            r"`([^`]+)`",
            lambda m: stash(inline_code(m.group(1))),
            text,
        )
        # 保护脚注引用
        def replace_fn(m: re.Match[str]) -> str:
            key = m.group(1).strip()
            if key not in self._fn_defs:
                return m.group(0)
            if key not in self._fn_index:
                self._fn_order.append(key)
                self._fn_index[key] = len(self._fn_order)
            num = self._fn_index[key]
            return stash(
                '<sup class="fn-sup">'
                f'<button type="button" class="fn-ref" aria-label="注释 {num}" '
                f'aria-expanded="false" aria-describedby="fn-{num}">[{num}]</button>'
                f'</sup>'
            )

        work = re.sub(r"\[\^([^\]]+)\]", replace_fn, work)

        # 保护图片与链接，避免 URL 中的 & 被二次转义并校验协议
        def replace_img(m: re.Match[str]) -> str:
            alt = esc(m.group(1))
            src = esc(sanitize_url(m.group(2)))
            return stash(f'<img src="{src}" alt="{alt}" loading="lazy">')

        def replace_link(m: re.Match[str]) -> str:
            label = html.escape(m.group(1), quote=False)
            label = re.sub(r"\*\*([^*]+)\*\*", r"<strong>\1</strong>", label)
            label = re.sub(r"(?<!\*)\*([^*\n]+)\*(?!\*)", r"<em>\1</em>", label)
            href = esc(sanitize_url(m.group(2)))
            return stash(f'<a href="{href}">{label}</a>')

        work = re.sub(r"!\[([^\]]*)\]\(([^)\s]+)\)", replace_img, work)
        work = re.sub(r"\[([^\]]+)\]\(([^)\s]+)\)", replace_link, work)

        # 转义剩余普通 HTML
        work = html.escape(work, quote=False)

        # 加粗 / 删除线 / 斜体
        work = re.sub(r"\*\*([^*]+)\*\*", r"<strong>\1</strong>", work)
        work = re.sub(r"~~([^~]+)~~", r"<del>\1</del>", work)
        work = re.sub(r"(?<!\*)\*([^*\n]+)\*(?!\*)", r"<em>\1</em>", work)

        # 还原占位符
        for idx, val in enumerate(tokens):
            work = work.replace(f"\x00INL{idx}\x00", val)
        return work

    def _is_table_sep(self, line: str) -> bool:
        stripped = line.strip()
        if "|" not in stripped:
            return False
        cells = [c.strip() for c in stripped.strip("|").split("|")]
        return bool(cells) and all(re.match(r"^:?-{2,}:?$", c) for c in cells)

    def _split_table_row(self, line: str) -> List[str]:
        return [c.strip() for c in line.strip().strip("|").split("|")]

    def _parse_table(self, header_line: str, sep_line: str, body_lines: List[str]) -> str:
        headers = self._split_table_row(header_line)
        seps = self._split_table_row(sep_line)
        aligns: List[str] = []
        for s in seps:
            if s.startswith(":") and s.endswith(":"):
                aligns.append(' style="text-align:center"')
            elif s.endswith(":"):
                aligns.append(' style="text-align:right"')
            else:
                aligns.append("")
        ths = "".join(
            f"<th scope=\"col\"{aligns[i] if i < len(aligns) else ''}>{self._render_inline(cell)}</th>"
            for i, cell in enumerate(headers)
        )
        rows_html: List[str] = []
        for row_line in body_lines:
            cells = self._split_table_row(row_line)
            tds = "".join(
                f"<td data-label=\"{esc(headers[i])}\"{aligns[i] if i < len(aligns) else ''}>{self._render_inline(cells[i] if i < len(cells) else '')}</td>"
                for i in range(len(headers))
            )
            rows_html.append(f"<tr>{tds}</tr>")
        return (
            '<div class="table-wrap" tabindex="0"><table>'
            f"<thead><tr>{ths}</tr></thead>"
            f"<tbody>{''.join(rows_html)}</tbody>"
            "</table></div>"
        )

    def _parse_blocks(self, lines: List[str]) -> str:
        out: List[str] = []
        i = 0
        n = len(lines)
        while i < n:
            line = lines[i]
            stripped = line.strip()
            if not stripped:
                i += 1
                continue

            # 代码块占位符
            cb = re.match(r"^\x00CODEBLOCK(\d+)\x00$", stripped)
            if cb:
                lang, code = self._code_blocks[int(cb.group(1))]
                out.append(self._render_code_block(lang, code))
                i += 1
                continue

            # 水平线
            if re.match(r"^(?:---+|\*\*\*+)$", stripped):
                out.append("<hr>")
                i += 1
                continue

            # 标题 H2-H4（也兼容 # 降级为 H2）
            hd = re.match(r"^(#{1,4})\s+(.+?)\s*$", stripped)
            if hd:
                level = max(2, len(hd.group(1)))
                raw_title = hd.group(2)
                plain_title = strip_html(self._render_inline(raw_title))
                hid = self._make_heading_id(plain_title, len(self.toc) + 1)
                if level in (2, 3):
                    self.toc.append((level, hid, plain_title))
                inner = self._render_inline(raw_title)
                out.append(f'<h{level} id="{hid}">{inner}</h{level}>')
                i += 1
                continue

            # 独立图片
            img = re.match(r"^!\[([^\]]*)\]\(([^)\s]+)\)\s*$", stripped)
            if img:
                alt = img.group(1).strip()
                src = sanitize_url(img.group(2))
                cap = f"<figcaption>{self._render_inline(alt)}</figcaption>" if alt else ""
                out.append(f'<figure><img src="{esc(src)}" alt="{esc(alt)}" loading="lazy">{cap}</figure>')
                i += 1
                continue

            # GFM 表格
            if "|" in stripped and i + 1 < n and self._is_table_sep(lines[i + 1]):
                header_line = stripped
                sep_line = lines[i + 1].strip()
                i += 2
                rows: List[str] = []
                while i < n and lines[i].strip() and "|" in lines[i]:
                    rows.append(lines[i].strip())
                    i += 1
                out.append(self._parse_table(header_line, sep_line, rows))
                continue

            # 引用块
            if stripped.startswith(">"):
                q_lines: List[str] = []
                while i < n and lines[i].strip().startswith(">"):
                    q_lines.append(re.sub(r"^>\s?", "", lines[i].lstrip()))
                    i += 1
                inner = self._parse_blocks(q_lines)
                out.append(f"<blockquote>{inner}</blockquote>")
                continue

            # 无序或有序列表
            ul_match = re.match(r"^[-*]\s+(.+)$", stripped)
            ol_match = re.match(r"^\d+\.\s+(.+)$", stripped)
            if ul_match or ol_match:
                tag = "ul" if ul_match else "ol"
                pat = r"^[-*]\s+(.+)$" if tag == "ul" else r"^\d+\.\s+(.+)$"
                items_html: List[str] = []
                while i < n:
                    cur = lines[i]
                    cur_s = cur.strip()
                    m = re.match(pat, cur_s)
                    if not m:
                        break
                    item_parts = [m.group(1)]
                    i += 1
                    while i < n and lines[i].strip() and (lines[i].startswith("  ") or lines[i].startswith("\t")):
                        item_parts.append(lines[i].strip())
                        i += 1
                    items_html.append(f"<li>{self._render_inline(' '.join(item_parts))}</li>")
                out.append(f"<{tag}>{''.join(items_html)}</{tag}>")
                continue

            # 段落
            para_lines: List[str] = []
            has_hard_break = False
            while i < n:
                cur = lines[i]
                cur_s = cur.strip()
                if not cur_s:
                    break
                if para_lines:
                    if re.match(r"^\x00CODEBLOCK\d+\x00$", cur_s):
                        break
                    if re.match(r"^(?:---+|\*\*\*+)$", cur_s):
                        break
                    if re.match(r"^(#{1,4}\s+|>|[-*]\s+|\d+\.\s+)", cur_s):
                        break
                    if re.match(r"^!\[([^\]]*)\]\(([^)\s]+)\)\s*$", cur_s):
                        break
                    if "|" in cur_s and i + 1 < n and self._is_table_sep(lines[i + 1]):
                        break
                if cur.endswith("  ") or cur.endswith("\\"):
                    has_hard_break = True
                    para_lines.append(re.sub(r"\\$", "", cur).rstrip())
                    para_lines.append("\n")
                else:
                    para_lines.append(cur_s)
                i += 1

            joined = "".join(
                chunk if chunk == "\n" else (chunk + " ")
                for chunk in para_lines
            ).strip()
            if has_hard_break:
                segs = [self._render_inline(seg.strip()) for seg in joined.split("\n") if seg.strip()]
                out.append(f'<p class="stanza">{"<br>".join(segs)}</p>')
            else:
                out.append(f"<p>{self._render_inline(re.sub(r' +', ' ', joined))}</p>")

        return "\n".join(out)

    def _render_footnotes(self) -> str:
        notes = []
        for num, key in enumerate(self._fn_order, start=1):
            body = self._render_inline(self._fn_defs[key])
            notes.append(f'<div id="fn-{num}" class="fn-popover" role="tooltip" hidden>{body}</div>')
        return "\n".join(notes)


# ---- SVG 作用域隔离与兜底封面生成 ----
def _hash_bytes(slug: str) -> bytes:
    return hashlib.sha256(slug.encode("utf-8")).digest()


def _split_top_level_commas(sel_text: str) -> List[str]:
    parts: List[str] = []
    buf: List[str] = []
    depth = 0
    for ch in sel_text:
        if ch in "([":
            depth += 1
        elif ch in ")]" and depth > 0:
            depth -= 1
        elif ch == "," and depth == 0:
            parts.append("".join(buf).strip())
            buf = []
            continue
        buf.append(ch)
    parts.append("".join(buf).strip())
    return parts


def _scope_css_block(css_text: str, root_id: str, id_map: Dict[str, str], kf_map: Dict[str, str]) -> str:
    """将 SVG 内联 CSS 选择器限定到 #root_id，跳过注释并重写 #id 与 @keyframes 名称。"""
    comments: List[str] = []

    def stash_comment(m: re.Match[str]) -> str:
        idx = len(comments)
        comments.append(m.group(0))
        return f"\x00CSSCOM{idx}\x00"

    work = re.sub(r"/\*[\s\S]*?\*/", stash_comment, css_text)

    # 1. 重写 #id 选择器（按长度降序，避免短名误伤长名）
    for old_id in sorted(id_map, key=len, reverse=True):
        work = re.sub(
            rf"#{re.escape(old_id)}(?![A-Za-z0-9_-])",
            f"#{id_map[old_id]}",
            work,
        )

    # 2. 重写 @keyframes 定义名
    for old_kf in sorted(kf_map, key=len, reverse=True):
        new_kf = kf_map[old_kf]
        work = re.sub(
            rf"(@keyframes\s+){re.escape(old_kf)}(?![A-Za-z0-9_-])",
            rf"\1{new_kf}",
            work,
        )

    # 3. 重写 animation / animation-name 声明中的关键帧名
    def replace_anim_decl(match: re.Match[str]) -> str:
        head, val = match.group(1), match.group(2)
        for old_kf in sorted(kf_map, key=len, reverse=True):
            val = re.sub(
                rf"(?<![A-Za-z0-9_-]){re.escape(old_kf)}(?![A-Za-z0-9_-])",
                kf_map[old_kf],
                val,
            )
        return head + val

    work = re.sub(r"(animation(?:-name)?\s*:\s*)([^;}]+)", replace_anim_decl, work)

    # 4. 逐块为非 @keyframes / 非 @ 规则选择器加上 #root_id 前缀
    def prefix_selectors(sel_text: str) -> str:
        scoped: List[str] = []
        for p in _split_top_level_commas(sel_text):
            if not p:
                continue
            if p.startswith(f"#{root_id}"):
                scoped.append(p)
            elif re.match(r"^svg(?=$|[.#[:])", p):
                scoped.append(f"#{root_id}{p[3:]}")
            else:
                scoped.append(f"#{root_id} {p}")
        return ", ".join(scoped)

    def scope_rules(src: str) -> str:
        out: List[str] = []
        i = 0
        length = len(src)
        while i < length:
            ws_start = i
            while i < length and src[i].isspace():
                i += 1
            if i > ws_start:
                out.append(src[ws_start:i])
            if i >= length:
                break
            brace = src.find("{", i)
            if brace == -1:
                out.append(src[i:])
                break
            prelude = src[i:brace].strip()
            depth = 1
            j = brace + 1
            while j < length and depth > 0:
                if src[j] == "{":
                    depth += 1
                elif src[j] == "}":
                    depth -= 1
                j += 1
            inner = src[brace + 1:j - 1]
            leading_m = re.match(r"^((?:\x00CSSCOM\d+\x00|\s)*)([\s\S]*)$", prelude)
            lead_com, core_prelude = leading_m.group(1), leading_m.group(2).strip()
            at_m = re.match(r"^(@[A-Za-z-]+)(?=$|[\s({])", core_prelude)
            at_name = at_m.group(1).lower() if at_m else ""
            if at_name in (
                "@keyframes",
                "@-webkit-keyframes",
                "@font-face",
                "@property",
                "@counter-style",
                "@page",
            ):
                out.append(f"{lead_com}{core_prelude} {{{inner}}}")
            elif at_name in (
                "@media",
                "@supports",
                "@container",
                "@layer",
                "@scope",
                "@document",
            ):
                out.append(f"{lead_com}{core_prelude} {{{scope_rules(inner)}}}")
            else:
                out.append(f"{lead_com}{prefix_selectors(core_prelude)} {{{inner}}}")
            i = j
        return "".join(out)

    result = scope_rules(work)
    for idx, com in enumerate(comments):
        result = result.replace(f"\x00CSSCOM{idx}\x00", com)
    return result


def scope_svg_ids(svg_text: str, prefix: str) -> str:
    """为内联 SVG 实例赋予唯一根 id、重写全部内部 id/url/href/@keyframes 并限定样式作用域。"""
    clean_prefix = re.sub(r"[^a-zA-Z0-9_-]", "", prefix)
    root_id = f"{clean_prefix}root"

    raw_ids = set(re.findall(r"""\bid=(["'])([^"']+)\1""", svg_text))
    id_names = {item[1] for item in raw_ids}
    id_map = {old_id: f"{clean_prefix}{old_id}" for old_id in id_names}

    kf_names: set[str] = set()
    for m in re.finditer(r"<style[^>]*>([\s\S]*?)</style>", svg_text, re.IGNORECASE):
        css_body = re.sub(r"/\*[\s\S]*?\*/", "", m.group(1))
        kf_names.update(re.findall(r"@keyframes\s+([A-Za-z_][A-Za-z0-9_-]*)", css_body))
    kf_map = {old_kf: f"{clean_prefix}{old_kf}" for old_kf in kf_names}

    styles: List[str] = []

    def stash_style(m: re.Match[str]) -> str:
        open_tag, body, close_tag = m.group(1), m.group(2), m.group(3)
        scoped_css = _scope_css_block(body, root_id, id_map, kf_map)
        idx = len(styles)
        styles.append(f"{open_tag}{scoped_css}{close_tag}")
        return f"\x00SVGSTYLE{idx}\x00"

    work = re.sub(r"(<style[^>]*>)([\s\S]*?)(</style>)", stash_style, svg_text, flags=re.IGNORECASE)

    # 重写 id / url(#...) / href="#..." / xlink:href="#..."（兼容双引号与单引号）
    for old_id in sorted(id_map, key=len, reverse=True):
        new_id = id_map[old_id]
        work = re.sub(
            rf"""(\bid=)(["']){re.escape(old_id)}\2""",
            rf'\1"{new_id}"',
            work,
        )
        work = re.sub(
            rf'url\(\s*([\'"]?)#{re.escape(old_id)}\1\s*\)',
            f"url(#{new_id})",
            work,
        )
        work = re.sub(
            rf"""((?:xlink:)?href=)(["'])#{re.escape(old_id)}\2""",
            rf'\1"#{new_id}"',
            work,
        )

    # 剥离 XML 声明与 HTML/XML 注释，并清理因移除注释留下的纯空白行
    work = re.sub(r"<\?xml[^>]*\?>\s*", "", work)
    work = re.sub(r"<!--[\s\S]*?-->", "", work)
    work = re.sub(r"^[ \t]+$", "", work, flags=re.MULTILINE)
    work = re.sub(r"\n{3,}", "\n\n", work).strip()

    # 装饰封面根 <svg> 统一使用 aria-hidden="true"，避免与 role="img"/aria-labelledby 冲突
    svg_open = re.search(r"<svg\b[^>]*>", work)
    if svg_open:
        tag = svg_open.group(0)
        tag = re.sub(r"""\s+(?:role|aria-label|aria-labelledby|aria-hidden)=(["'])[^"']*\1""", "", tag)
        if re.search(r"""\bid=["']""", tag):
            tag = re.sub(r"""\bid=(["'])[^"']*\1""", f'id="{root_id}"', tag, count=1)
        else:
            tag = tag[:-1] + f' id="{root_id}">'
        if "preserveAspectRatio=" in tag:
            tag = re.sub(r"""\bpreserveAspectRatio=(["'])[^"']*\1""", 'preserveAspectRatio="xMidYMid meet"', tag, count=1)
        else:
            tag = tag[:-1] + ' preserveAspectRatio="xMidYMid meet">'
        tag = tag[:-1] + ' aria-hidden="true">'
        work = work[:svg_open.start()] + tag + work[svg_open.end():]

    for idx, block in enumerate(styles):
        work = work.replace(f"\x00SVGSTYLE{idx}\x00", block)
    return work


def prepare_standalone_svg(svg_text: str) -> str:
    """清理独立 SVG 文件并规范根属性，供 <img> 懒加载使用。"""
    work = re.sub(r"<\?xml[^>]*\?>\s*", "", svg_text)
    work = re.sub(r"<!--[\s\S]*?-->", "", work)
    work = re.sub(r"[ \t]+$", "", work, flags=re.MULTILINE)
    work = re.sub(r"\n{3,}", "\n\n", work).strip()

    svg_open = re.search(r"<svg\b[^>]*>", work)
    if svg_open:
        tag = svg_open.group(0)
        tag = re.sub(r"""\s+(?:role|aria-label|aria-labelledby|aria-hidden)=(["'])[^"']*\1""", "", tag)
        if not re.search(r"""\bxmlns=["']""", tag):
            tag = tag[:-1] + ' xmlns="http://www.w3.org/2000/svg">'
        # 从 viewBox (minX minY W H，SVG 用户坐标系单位) 补齐缺失的固有像素宽高 (px)
        vb_match = re.search(r"""(?<![-\w:])viewBox\s*=\s*(["'])([^"']*)\1""", tag)
        if vb_match:
            vb_parts = [p for p in re.split(r"[\s,]+", vb_match.group(2).strip()) if p]
            if len(vb_parts) == 4:
                _, _, vb_w, vb_h = vb_parts
                if not re.search(r"""(?<![-\w:])width\s*=\s*["']""", tag):
                    tag = tag[:-1] + f' width="{vb_w}">'
                if not re.search(r"""(?<![-\w:])height\s*=\s*["']""", tag):
                    tag = tag[:-1] + f' height="{vb_h}">'
        if "preserveAspectRatio=" in tag:
            tag = re.sub(r"""\bpreserveAspectRatio=(["'])[^"']*\1""", 'preserveAspectRatio="xMidYMid meet"', tag, count=1)
        else:
            tag = tag[:-1] + ' preserveAspectRatio="xMidYMid meet">'
        tag = tag[:-1] + ' aria-hidden="true">'
        work = work[:svg_open.start()] + tag + work[svg_open.end():]
    return work + "\n"


def generate_cover_svg(slug: str, channel: str, motif: str = "", bg_override: str = "") -> str:
    hb = _hash_bytes(slug)
    palette = CHANNEL_COVERS.get(channel, CHANNEL_COVERS["notes"])
    bg = bg_override or palette[hb[0] % len(palette)]
    chosen = motif or CHANNEL_DEFAULT_MOTIF.get(channel, "strata")
    ink = "#141413"
    paper = "#faf9f5"
    accent = "#d97757"
    shift_x = (hb[1] / 255.0 - 0.5) * 44
    shift_y = (hb[2] / 255.0 - 0.5) * 28

    defs = (
        '<defs>'
        '<filter id="fb-grain" x="0%" y="0%" width="100%" height="100%">'
        '<feTurbulence type="fractalNoise" baseFrequency="0.72" numOctaves="2" stitchTiles="stitch"/>'
        '<feColorMatrix type="saturate" values="0"/>'
        '</filter>'
        '<pattern id="fb-dots" width="8" height="8" patternUnits="userSpaceOnUse">'
        f'<circle cx="2" cy="2" r="0.9" fill="{ink}" fill-opacity="0.14"/>'
        '</pattern>'
        '<style>'
        '@keyframes fb-breathe{0%,100%{transform:translateY(0)}50%{transform:translateY(-4px)}}'
        '.fb-float{animation:fb-breathe 6s ease-in-out infinite;transform-origin:400px 250px;}'
        '@media (prefers-reduced-motion: reduce){.fb-float{animation:none;}}'
        '</style>'
        '</defs>'
    )
    shapes: List[str] = [
        f'<rect width="800" height="500" fill="{esc(bg)}"/>',
        '<rect width="800" height="500" filter="url(#fb-grain)" opacity="0.06"/>',
        '<rect x="34" y="34" width="732" height="432" fill="none" stroke="#141413" stroke-opacity="0.16" stroke-width="1"/>',
    ]

    if chosen == "prism":
        cx = 400 + shift_x * 0.6
        cy = 250 + shift_y * 0.5
        shapes.append(f'<circle cx="{cx + 8:.1f}" cy="{cy + 10:.1f}" r="142" fill="url(#fb-dots)"/>')
        shapes.append(f'<circle cx="{cx:.1f}" cy="{cy:.1f}" r="142" fill="{paper}" fill-opacity="0.54" stroke="{ink}" stroke-width="2"/>')
        shapes.append(f'<circle class="fb-float" cx="{cx + 88:.1f}" cy="{cy - 54:.1f}" r="22" fill="{accent}" stroke="{ink}" stroke-width="1.8"/>')
        for idx in range(7):
            y = 148 + idx * 34
            bend = math.sin((idx - 3) * 0.55) * 26
            d = f"M 90 {y:.1f} C {cx - 120:.1f} {y:.1f}, {cx - 70:.1f} {y + bend:.1f}, {cx:.1f} {y + bend:.1f} C {cx + 75:.1f} {y + bend:.1f}, {cx + 125:.1f} {y - bend * 0.55:.1f}, 710 {y - bend * 0.55:.1f}"
            shapes.append(f'<path d="{d}" fill="none" stroke="{ink}" stroke-width="1.75" stroke-linecap="round"/>')
    elif chosen == "weave":
        shapes.append(f'<rect x="{188 + shift_x * 0.5:.1f}" y="92" width="290" height="336" rx="6" fill="url(#fb-dots)"/>')
        shapes.append(f'<rect x="{180 + shift_x * 0.5:.1f}" y="82" width="290" height="336" rx="6" fill="{paper}" fill-opacity="0.76" stroke="{ink}" stroke-width="1.9"/>')
        shapes.append(f'<rect x="{318 + shift_x * 0.3:.1f}" y="124" width="290" height="294" rx="6" fill="none" stroke="{ink}" stroke-width="1.7"/>')
        for idx in range(7):
            y = 148 + idx * 32
            w = 180 if idx % 3 != 2 else 118
            shapes.append(f'<line x1="{222 + shift_x * 0.5:.1f}" y1="{y}" x2="{222 + shift_x * 0.5 + w:.1f}" y2="{y}" stroke="{ink}" stroke-width="1.5" stroke-linecap="round"/>')
        shapes.append(f'<circle class="fb-float" cx="{466 + shift_x * 0.4:.1f}" cy="348" r="14" fill="{accent}" stroke="{ink}" stroke-width="1.8"/>')
    elif chosen == "horizon":
        shapes.append(f'<rect x="124" y="98" width="568" height="324" rx="10" fill="url(#fb-dots)"/>')
        shapes.append(f'<rect x="116" y="88" width="568" height="324" rx="10" fill="{paper}" fill-opacity="0.46" stroke="{ink}" stroke-width="2"/>')
        hy = 278 + shift_y * 0.6
        shapes.append(f'<line x1="116" y1="{hy:.1f}" x2="684" y2="{hy:.1f}" stroke="{ink}" stroke-width="1.9"/>')
        shapes.append(f'<circle class="fb-float" cx="{536 + shift_x * 0.4:.1f}" cy="{hy - 64:.1f}" r="34" fill="{accent}" stroke="{ink}" stroke-width="1.8"/>')
    elif chosen == "nodes":
        pts = [
            (170, 150 + hb[3] % 40),
            (310, 290 - hb[4] % 45),
            (420, 130 + hb[5] % 45),
            (540, 315 - hb[6] % 40),
            (635, 175 + hb[7] % 40),
        ]
        for a, b in ((0, 1), (0, 2), (1, 2), (1, 3), (2, 3), (2, 4), (3, 4)):
            shapes.append(f'<line x1="{pts[a][0]}" y1="{pts[a][1]}" x2="{pts[b][0]}" y2="{pts[b][1]}" stroke="{ink}" stroke-width="1.8"/>')
        for idx, (x, y) in enumerate(pts):
            fill = accent if idx == 2 else paper
            r = 28 if idx == 2 else 22
            cls = ' class="fb-float"' if idx == 2 else ""
            shapes.append(f'<circle{cls} cx="{x}" cy="{y}" r="{r}" fill="{fill}" stroke="{ink}" stroke-width="2"/>')
    elif chosen == "aperture":
        cx = 400 + shift_x * 0.5
        cy = 250 + shift_y * 0.5
        for idx, r in enumerate((176, 134, 96, 62, 32)):
            dx = (idx - 2) * 10
            dy = (idx % 2 - 0.5) * 8
            fill = accent if idx == 4 else (paper if idx == 0 else "none")
            cls = ' class="fb-float"' if idx == 4 else ""
            shapes.append(f'<circle{cls} cx="{cx + dx:.1f}" cy="{cy + dy:.1f}" r="{r}" fill="{fill}" stroke="{ink}" stroke-width="1.9"/>')
    else:
        for idx in range(9):
            y = 92 + idx * 38
            amp = 22 + (idx % 3) * 10
            phase = idx * 0.6 + hb[1] / 50.0
            d = f"M 80 {y} Q 240 {y - amp * math.sin(phase):.1f} 400 {y + amp * 0.35:.1f} T 720 {y}"
            shapes.append(f'<path d="{d}" fill="none" stroke="{ink}" stroke-width="1.8" stroke-linecap="round"/>')
        shapes.append(f'<rect x="{342 + shift_x * 0.4:.1f}" y="182" width="116" height="116" rx="58" fill="{paper}" fill-opacity="0.7" stroke="{ink}" stroke-width="2"/>')
        shapes.append(f'<circle class="fb-float" cx="{400 + shift_x * 0.4:.1f}" cy="240" r="18" fill="{accent}" stroke="{ink}" stroke-width="1.8"/>')

    return (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 500" '
        f'preserveAspectRatio="xMidYMid slice" aria-hidden="true">{defs}{"".join(shapes)}</svg>'
    )


def calc_read_minutes(plain_text: str) -> int:
    cjk_count = len(re.findall(r"[\u4e00-\u9fff]", plain_text))
    ascii_words = len(re.findall(r"[A-Za-z0-9_]+", plain_text))
    minutes = math.ceil((cjk_count / 360.0) + (ascii_words / 220.0))
    return max(1, minutes)


def load_posts() -> List[Post]:
    posts: List[Post] = []
    if not CONTENT_DIR.exists():
        return posts
    for md_path in sorted(CONTENT_DIR.glob("*.md")):
        raw = md_path.read_text(encoding="utf-8")
        meta, body = parse_frontmatter(raw, derive_slug(md_path))
        if bool(meta.get("draft", False)):
            continue
        channel = str(meta.get("channel", "notes")).strip().lower()
        if channel not in CHANNELS:
            channel = "notes"
        slug = str(meta.get("slug", derive_slug(md_path))).strip()
        if not re.fullmatch(r"[a-z0-9-]+", slug):
            raise ValueError(f"非法 slug（仅允许小写字母、数字和连字符）: {slug!r} ({md_path.name})")
        title = str(meta.get("title", slug)).strip()
        date_str = str(meta.get("date", "2026-01-01")).strip()
        updated = str(meta.get("updated", "")).strip()
        summary = str(meta.get("summary", "")).strip()
        illustration = str(meta.get("illustration", "")).strip()
        if illustration and not re.fullmatch(r"[a-z0-9-]+", illustration):
            raise ValueError(f"非法 illustration 名称: {illustration!r} ({md_path.name})")
        raw_tags = meta.get("tags", [])
        tags = [str(t).strip() for t in raw_tags] if isinstance(raw_tags, list) else []
        featured = bool(meta.get("featured", False))
        cover_motif = str(meta.get("cover_motif", "")).strip()
        cover_bg = str(meta.get("cover_bg", "")).strip()
        cover_image = str(meta.get("cover_image", "")).strip()
        cover_poster = str(meta.get("cover_poster", "")).strip()

        photo_meta: List[Tuple[str, str]] = []
        for field_key, label in (("camera", "Camera"), ("lens", "Lens"), ("film", "Film"), ("process", "Process")):
            val = str(meta.get(field_key, "")).strip()
            if val:
                photo_meta.append((label, val))

        renderer = MarkdownRenderer()
        body_html = renderer.render(body)
        plain = strip_html(body_html)
        if not summary:
            summary = plain[:96] + ("…" if len(plain) > 96 else "")

        cover_svg = ""
        if cover_poster:
            poster_path = (CONTENT_DIR / cover_poster).resolve()
            if not str(poster_path).startswith(str(CONTENT_DIR.resolve())) or not poster_path.is_file():
                raise ValueError(f"无效 cover_poster 路径: {cover_poster!r} ({md_path.name})")
            cover_svg = poster_path.read_text(encoding="utf-8")
        else:
            cover_svg = generate_cover_svg(slug, channel, cover_motif, cover_bg)

        posts.append(
            Post(
                slug=slug,
                title=title,
                date=date_str,
                updated=updated,
                channel=channel,
                summary=summary,
                illustration=illustration,
                tags=tags,
                featured=featured,
                draft=False,
                cover_motif=cover_motif,
                cover_bg=cover_bg,
                cover_image=cover_image,
                cover_poster=cover_poster,
                photo_meta=photo_meta,
                body_md=body,
                title_break=str(meta.get('title_break', '')),
                body_html=body_html,
                plain_text=plain,
                toc=renderer.toc,
                read_min=calc_read_minutes(plain),
                cover_svg=cover_svg,
            )
        )

    posts.sort(key=lambda p: (p.date, p.slug), reverse=True)
    return posts


def render_template(template: str, replacements: Dict[str, str]) -> str:
    def replace_empty_line(m: re.Match[str]) -> str:
        key = m.group(1)
        if key in replacements and replacements[key] == "":
            return ""
        return m.group(0)

    rendered = re.sub(
        r"^[ \t]*\{\{([A-Z0-9_]+)\}\}[ \t]*\r?\n",
        replace_empty_line,
        template,
        flags=re.MULTILINE,
    )
    return re.sub(
        r"\{\{([A-Z0-9_]+)\}\}",
        lambda m: replacements.get(m.group(1), m.group(0)),
        rendered,
    )


def footer_signature() -> str:
    """从首页取回笔迹与字母分段，保证页脚和开场共用同一份字形。"""
    home = (ROOT / "stage/glass.js").read_text(encoding="utf-8")

    def constant(name: str):
        match = re.search(rf"^const {name}\s*=\s*(.+?);", home, re.MULTILINE)
        if not match:
            raise ValueError(f"首页缺少签名数据 {name}")
        return json.loads(match.group(1))

    data = constant("DATA")
    letters = constant("LETTER_OF_PATH")
    if not letters or len(data["paths"]) != len(letters) or letters[0] == letters[-1]:
        raise ValueError("首页的签名路径和字母分段不匹配")
    last_start = letters.index(letters[-1])
    view_box = " ".join(map(str, data["box"]))
    paths = "\n    ".join(f'<path d="{esc(d)}"/>' for d in data["paths"])
    return (
        f'<svg class="footer-signature" role="img" aria-label="hzyyyyy" '
        f'viewBox="{view_box}" data-last-stroke="{last_start}" '
        f'fill="none" stroke="currentColor" stroke-width="54" stroke-linecap="round" '
        f'stroke-linejoin="round">\n    {paths}\n  </svg>'
    )


def build_toc_list(toc: List[Tuple[int, str, str]]) -> str:
    items = [
        f'<li class="toc-item toc-item-h{lvl}"><a href="#{esc(hid)}">{esc(text)}</a></li>'
        for lvl, hid, text in toc
    ]
    return f'<ul class="toc-list">{"".join(items)}</ul>'


def build_cover_markup(post: Post, prefix: str, scope_prefix: str) -> str:
    if post.cover_image:
        cleaned = sanitize_url(post.cover_image)
        src = cleaned if cleaned.startswith(("http://", "https://", "/")) else f"{prefix}{cleaned}"
        return f'<img src="{esc(src)}" alt="{esc(post.title)}" loading="lazy">'
    scoped_svg = scope_svg_ids(post.cover_svg, scope_prefix)
    return f'<div class="poster-host" data-poster-host>{scoped_svg}</div>'


def build_index_page(
    posts: List[Post],
    template: str,
    asset_ver: str,
    poster_vers: Dict[str, str],
) -> str:
    featured_post = next((p for p in posts if p.featured), posts[0] if posts else None)
    featured_html = ""
    if featured_post:
        cover = build_cover_markup(featured_post, "../", "pf-")
        featured_html = (
            '<section class="featured-section reveal reveal-delay-1" data-featured-section aria-label="置顶文章">'
            f'<a class="featured-card" href="./{esc(featured_post.slug)}/">'
            f'<div class="featured-cover">{cover}</div>'
            '<div class="featured-body">'
            '<div class="entry-meta-line">'
            f'<span class="channel-tag">{esc(CHANNELS[featured_post.channel])}</span>'
            '<span class="meta-dot" aria-hidden="true">·</span>'
            f'<time class="meta-date" datetime="{esc(featured_post.date)}">{esc(featured_post.date)}</time>'
            '<span class="meta-dot" aria-hidden="true">·</span>'
            f'<span class="meta-date">约 {featured_post.read_min} 分钟</span>'
            '</div>'
            f'<h2 class="featured-title">{esc(featured_post.title)}</h2>'
            f'<p class="featured-summary">{esc(featured_post.summary)}</p>'
            '</div>'
            '</a>'
            '</section>'
        )

    counts: Dict[str, int] = {k: 0 for k in CHANNELS}
    for p in posts:
        counts[p.channel] = counts.get(p.channel, 0) + 1


    pills: List[str] = [
        f'<button class="filter-pill is-active" type="button" data-filter-channel="all" aria-pressed="true">'
        f'全部 <span class="pill-count">{len(posts)}</span></button>'
    ]
    for key, label in CHANNELS.items():
        if counts.get(key, 0) == 0:
            continue
        pills.append(
            f'<button class="filter-pill" type="button" data-filter-channel="{esc(key)}" aria-pressed="false">'
            f'{esc(label)} <span class="pill-count">{counts[key]}</span></button>'
        )

    entries_html: List[str] = []
    for idx, p in enumerate(posts):
        if p.cover_image:
            cover = build_cover_markup(p, "../", f"pg{idx}-")
        else:
            cover = (
                f'<img class="card-poster-img" src="./posters/{esc(p.slug)}.svg?v={poster_vers[p.slug]}" '
                'width="800" height="500" alt="" aria-hidden="true" loading="lazy" decoding="async">'
            )
        corner = ""
        if p.illustration == "glass-writing":
            glass = (TEMPLATES_DIR / "illustrations/glass-writing.svg").read_text(encoding="utf-8")
            corner = f'<span class="glass-corner">{scope_svg_ids(glass, f"j{idx}-")}</span>'
        elif p.illustration:
            small = (TEMPLATES_DIR / "illustrations" / f"{p.illustration}.svg").read_text(encoding="utf-8")
            corner = small.strip().replace('film-window', f'film-window-{idx}')
        else:
            corner = f'<div class="poster-corner">{cover}</div>'
        pin = ' data-featured-copy' if p is featured_post else ''
        entries_html.append(
            f'<article class="post-item" data-channel="{esc(p.channel)}"{pin}>'
            f'<a class="post-link" href="./{esc(p.slug)}/">'
            f'<div class="card-cover">{cover}</div>'
            '<div class="post-meta-top">'
            f'<time class="post-date" datetime="{esc(p.date)}">{esc(p.date)}</time>'
            f'<span class="post-channel">{esc(CHANNELS[p.channel])}</span>'
            '</div>'
            '<div class="post-content">'
            f'<h2 class="post-title">{esc(p.title)}</h2>'
            f'<p class="post-summary">{esc(p.summary)}</p>'
            '</div>'
            f'{corner}<span class="post-arrow" aria-hidden="true">→</span>'
            '</a>'
            '</article>'
        )

    return render_template(
        template,
        {
            "ASSET_VER": asset_ver,
            "PAGE_TITLE": esc(BLOG_TITLE),
            "PAGE_DESC": esc(BLOG_DESC),
            "TOTAL_COUNT": str(len(posts)),
            "FEATURED_HTML": featured_html,
            "JOURNAL_ICON": (TEMPLATES_DIR / "illustrations/paper.svg").read_text(encoding="utf-8").strip(),
            "FILTER_PILLS_HTML": "\n        ".join(pills),
            "POST_LIST_HTML": "\n      ".join(entries_html),
        },
    )


def build_post_page(post: Post, prev_post: Optional[Post], next_post: Optional[Post], template: str, asset_ver: str) -> str:
    updated_html = ""
    if post.updated and post.updated != post.date:
        updated_html = (
            '<span class="meta-dot" aria-hidden="true">·</span>'
            f'<span class="meta-date">修订于 {esc(post.updated)}</span>'
        )
    lead_html = f'<p class="post-lead">{esc(post.summary)}</p>' if post.summary else ""

    meta_bar_html = ""
    if post.photo_meta:
        items = "".join(
            f'<div class="photo-meta-item"><span class="photo-meta-label">{esc(lbl)}</span>'
            f'<span class="photo-meta-value">{esc(val)}</span></div>'
            for lbl, val in post.photo_meta
        )
        meta_bar_html = f'<div class="photo-meta-bar" aria-label="拍摄与冲洗参数">{items}</div>'

    toc_desktop = ""
    toc_mobile = ""
    if post.toc:
        toc_ul = build_toc_list(post.toc)
        toc_desktop = f'<nav class="toc-nav" aria-label="文章目录"><div class="rail-title">目录</div>{toc_ul}</nav>'
        toc_mobile = (
            '<details class="mobile-toc">'
            '<summary><span>目录</span><span class="toc-toggle-sign" aria-hidden="true"></span></summary>'
            f'<div class="mobile-toc-body">{toc_ul}</div>'
            '</details>'
        )

    illustration_html = ""
    illustration_script = ""
    cover_html = ""
    if post.illustration:
        # 文章题图单独加载。列表卡片继续使用横向封面。
        name = post.illustration
        icon = (TEMPLATES_DIR / "illustrations" / f"{name}.svg").read_text(encoding="utf-8")
        script = BLOG_DIR / f"{name}.js"
        if script.is_file():
            version = hashlib.sha256(script.read_bytes()).hexdigest()[:8]
            illustration_script = f'<script src="../{name}.js?v={version}" defer></script>'
            illustration_html = (
                '<button class="post-illustration" type="button" aria-label="播放题图动画" disabled>'
                f'{icon.strip()}</button>'
            )
        else:
            label = {"film": "走片动画", "winter": "窗边动画"}.get(name, "题图动画")
            illustration_html = (
                f'<button class="post-illustration ink-tile" type="button" data-illustration="{label}" '
                f'aria-label="播放{label}" disabled>{icon.strip()}</button>'
            )
    else:
        cover = build_cover_markup(post, "../../", "ph-")
        cover_html = f'<div class="post-hero-cover reveal reveal-delay-1">{cover}</div>'

    pn_left = '<div class="pn-spacer"></div>'
    if prev_post:
        pn_left = (
            f'<a class="pn-card" href="../{esc(prev_post.slug)}/" aria-label="上一篇：{esc(prev_post.title)}">'
            '<span class="pn-label" aria-hidden="true">←</span>'
            f'<span class="pn-title">{esc(prev_post.title)}</span></a>'
        )
    pn_right = '<div class="pn-spacer"></div>'
    if next_post:
        pn_right = (
            f'<a class="pn-card pn-card-next" href="../{esc(next_post.slug)}/" aria-label="下一篇：{esc(next_post.title)}">'
            '<span class="pn-label" aria-hidden="true">→</span>'
            f'<span class="pn-title">{esc(next_post.title)}</span></a>'
        )
    prev_next_html = f'<nav class="prev-next" aria-label="相邻文章">{pn_left}{pn_right}</nav>' if (prev_post or next_post) else ""

    # 可选的语义断行仅影响视觉标题，索引、检索和分享元数据始终使用原文。
    heading = esc(post.title)
    if post.title_break and post.title_break in post.title:
        left, right = post.title.split(post.title_break, 1)
        heading = f'<span>{esc(left)}</span><wbr><span>{esc(post.title_break + right)}</span>'
    return render_template(
        template,
        {
            "ASSET_VER": asset_ver,
            "PAGE_TITLE": esc(f"{post.title} — hzyyyyy"),
            "PAGE_DESC": esc(post.summary or BLOG_DESC),
            "TITLE": heading,
            "CHANNEL_LABEL": esc(CHANNELS[post.channel]),
            "DATE": esc(post.date),
            "UPDATED_HTML": updated_html,
            "READ_MIN": str(post.read_min),
            "LEAD_HTML": lead_html,
            "HERO_CLASS": " has-illustration" if post.illustration else "",
            "ILLUSTRATION_HTML": illustration_html,
            "ILLUSTRATION_SCRIPT": illustration_script,
            "POST_COVER_HTML": cover_html,
            "META_BAR_HTML": meta_bar_html,
            "TOC_DESKTOP_HTML": toc_desktop,
            "TOC_MOBILE_HTML": toc_mobile,
            "ARTICLE_HTML": post.body_html,
            "PREV_NEXT_HTML": prev_next_html,
        },
    )


def build_search_index(posts: List[Post]) -> str:
    payload = [
        {
            "slug": p.slug,
            "url": f"blog/{p.slug}/",
            "title": p.title,
            "date": p.date,
            "channel": p.channel,
            "channel_label": CHANNELS[p.channel],
            "summary": p.summary,
            "tags": p.tags,
            "excerpt": p.plain_text,
        }
        for p in posts
    ]
    return json.dumps(payload, ensure_ascii=False, indent=2) + "\n"


def find_pyftsubset() -> Optional[str]:
    candidates = [
        "/opt/homebrew/bin/pyftsubset",
        "/usr/local/bin/pyftsubset",
        shutil.which("pyftsubset") or "",
    ]
    seen = set()
    for path in candidates:
        if not path or path in seen or not os.path.isfile(path):
            continue
        seen.add(path)
        try:
            with open(path, "r", encoding="utf-8", errors="ignore") as f:
                shebang = f.readline().strip()
            py_bin = shebang[2:].split()[0] if shebang.startswith("#!") else sys.executable
            check = subprocess.run(
                [py_bin, "-c", "import fontTools, brotli"],
                capture_output=True,
                timeout=10,
            )
            if check.returncode == 0:
                return path
        except Exception:
            continue
    return None


def subset_fonts(html_docs: List[str]) -> None:
    tool = find_pyftsubset()
    if not tool:
        print("错误：未找到支持 brotli 的 pyftsubset，请先安装 fonttools[woff]。", file=sys.stderr)
        sys.exit(1)

    chars = {chr(cp) for cp in range(0x20, 0x7F)}
    chars.update(DYNAMIC_UI_CHARS)
    bold_chars: set[str] = set()
    for doc in html_docs:
        chars.update(strip_html(doc))
        bold_extractor = BoldTextExtractor()
        bold_extractor.feed(doc)
        bold_chars.update(ch for ch in bold_extractor.get_text() if _is_bold_cjk_char(ch))
    charset_text = "".join(sorted(ch for ch in chars if ord(ch) >= 0x20))
    if not bold_chars:
        bold_chars.add("一")
    bold_charset_text = "".join(sorted(bold_chars))

    FONTS_WEB_DIR.mkdir(parents=True, exist_ok=True)
    jobs = [
        ("A-full.ttf", "anthropic-serif-regular.woff2", charset_text),
        ("A-bold.ttf", "anthropic-serif-bold.woff2", bold_charset_text),
    ]

    temp_files: List[str] = []
    try:
        for src_name, out_name, target_charset in jobs:
            src_path = FONTS_SOURCE_DIR / src_name
            out_path = FONTS_WEB_DIR / out_name
            if not src_path.exists():
                print(f"错误：缺少源文件 {src_path}", file=sys.stderr)
                sys.exit(1)
            with tempfile.NamedTemporaryFile("w", encoding="utf-8", suffix=".txt", delete=False) as tf:
                tf.write(target_charset)
                text_file = tf.name
            temp_files.append(text_file)
            cmd = [
                tool,
                str(src_path),
                f"--text-file={text_file}",
                "--flavor=woff2",
                "--layout-features=kern,liga,clig,calt",
                f"--output-file={out_path}",
            ]
            res = subprocess.run(cmd, capture_output=True, text=True)
            if res.returncode != 0:
                print(f"字体子集化失败：{src_name}\n{res.stderr}", file=sys.stderr)
                sys.exit(1)
            kb = out_path.stat().st_size / 1024.0
            print(f"font  {out_name}: {kb:.1f} KB ({len(target_charset)} chars)")
    finally:
        for text_file in temp_files:
            if os.path.exists(text_file):
                os.remove(text_file)


def clean_old_post_dirs(active_slugs: set[str]) -> None:
    if not BLOG_DIR.exists():
        return
    for entry in BLOG_DIR.iterdir():
        if (
            entry.is_dir()
            and not entry.name.startswith(".")
            and entry.name != "posters"
            and entry.name not in active_slugs
        ):
            shutil.rmtree(entry)


def clean_old_posters(active_slugs: set[str]) -> None:
    if not POSTERS_DIR.exists():
        return
    for entry in POSTERS_DIR.iterdir():
        if entry.is_file() and entry.suffix == ".svg" and entry.stem not in active_slugs:
            entry.unlink()


def main() -> None:
    parser = argparse.ArgumentParser(description="构建 hzyyyyy 个人站、博客与字体子集")
    parser.add_argument("--skip-fonts", action="store_true", help="跳过 WOFF2 字体子集化")
    args = parser.parse_args()

    posts = load_posts()
    signature = footer_signature()
    index_tpl = (TEMPLATES_DIR / "blog-index.html").read_text(encoding="utf-8")
    post_tpl = (TEMPLATES_DIR / "blog-post.html").read_text(encoding="utf-8")

    # 直接双击 HTML 时浏览器不允许 fetch(file:)，内嵌同一份只读索引。
    search_data = build_search_index(posts).replace("<", "\\u003c")
    offline = f'<script type="application/json" id="offline-search">{search_data}</script>'
    index_tpl = index_tpl.replace("{{OFFLINE}}", offline)
    post_tpl = post_tpl.replace("{{OFFLINE}}", offline)
    index_tpl = index_tpl.replace("{{FOOTER_SIGNATURE}}", signature)
    post_tpl = post_tpl.replace("{{FOOTER_SIGNATURE}}", signature)

    h = hashlib.sha256()
    for asset_name in ("blog.css", "blog.js"):
        asset_path = BLOG_DIR / asset_name
        if asset_path.is_file():
            h.update(asset_path.read_bytes())
    for directory in ("assets", "stage"):
        for asset in sorted((ROOT / directory).rglob("*")):
            if asset.suffix in {".js", ".css"}:
                h.update(asset.read_bytes())
    asset_ver = h.hexdigest()[:8]

    BLOG_DIR.mkdir(parents=True, exist_ok=True)
    POSTERS_DIR.mkdir(parents=True, exist_ok=True)
    clean_old_post_dirs({p.slug for p in posts})

    poster_vers: Dict[str, str] = {}
    for post in posts:
        if post.cover_image:
            continue
        standalone_svg = prepare_standalone_svg(post.cover_svg)
        poster_bytes = standalone_svg.encode("utf-8")
        (POSTERS_DIR / f"{post.slug}.svg").write_bytes(poster_bytes)
        poster_vers[post.slug] = hashlib.sha256(poster_bytes).hexdigest()[:8]
    clean_old_posters(set(poster_vers))

    generated_docs: List[str] = []
    index_html = build_index_page(posts, index_tpl, asset_ver, poster_vers)
    (BLOG_DIR / "index.html").write_text(index_html, encoding="utf-8")
    generated_docs.append(index_html)

    for idx, post in enumerate(posts):
        # 列表按日期倒序：idx-1 是更新的一篇，idx+1 是更早的一篇
        newer = posts[idx - 1] if idx > 0 else None
        older = posts[idx + 1] if idx + 1 < len(posts) else None
        out_dir = BLOG_DIR / post.slug
        out_dir.mkdir(parents=True, exist_ok=True)
        page_html = build_post_page(post, older, newer, post_tpl, asset_ver)
        (out_dir / "index.html").write_text(page_html, encoding="utf-8")
        generated_docs.append(page_html)

    (ROOT / "search.json").write_text(build_search_index(posts), encoding="utf-8")
    print(f"build {len(posts)} posts -> blog/, search.json")

    if __package__:
        from .portfolio import build_portfolio
    else:
        from portfolio import build_portfolio
    generated_docs.extend(build_portfolio(posts, signature, asset_ver))
    if not args.skip_fonts:
        subset_fonts(generated_docs)


if __name__ == "__main__":
    main()
