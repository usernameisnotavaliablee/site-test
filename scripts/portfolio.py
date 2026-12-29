"""个人站静态页面。作品、放映顺序和摄影图说集中在这里。"""
from __future__ import annotations

import json
import re
from html import escape
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TEMPLATES = ROOT / "templates"
PROFILE = "https://github.com/usernameisnotavaliablee"
ARROW = '<svg aria-hidden="true" class="direction" viewBox="0 0 24 24"><path d="M3 12h17m-6-6 6 6-6 6"/></svg>'
BACK = ARROW.replace('class="direction"', 'class="direction back"')
OUT = '<svg class="direction out" aria-hidden="true" viewBox="0 0 16 16"><path d="M3 13 13 3M4 3h9v9"/></svg>'

EDITIONS = [
    ("tide", "潮汐", "守望", "海鸥掠过纸船，涌浪在礁石旁碎开。"),
    ("bloom", "花序", "风中秋英", "风把花茎压弯，一片花瓣先落了下来。"),
    ("umbra", "日蚀", "落日之后", "指间的黑月合拢，太阳落进八重山脊。"),
    ("flux", "极光", "夜行", "电线上的小鸟扇了两下翅膀，列车穿过灯火。"),
]

WORKS = [
    ("spacemap", "SpaceMap", "files", "开发", "C++ · macOS / Windows",
     "在终端里顺着色条找出最占地方的文件。",
     "macOS 源码", PROFILE + "/SpaceMap/tree/feat/macos"),
    ("library", "HENU Kit 资料库", "books", "设计", "动态排版 · 16 秒",
     "书架摊开，变成一页真题。给资料库做的竖屏短片。",
     "短片与海报", PROFILE + "/henukit-library-promo"),
    ("rooms", "空教室", "door", "协作开发", "HENU Assistant · Python",
     "同一层还有哪间教室空着？把五个时段排进一张图。",
     "合并记录", "https://github.com/jry21223/HENU_Assistant/pull/98"),
    ("editions", "一个名字，四种开场", "dusk", "交互设计", "WebGL2 · Canvas · C++",
     "同一行签名，穿过终端、纸页和四段程序生成的影像。",
     "玻璃书写笔记", "../../blog/webgl-glass-sdf/"),
]

# 只使用导出后的照片。数字是网站中大图的实际像素尺寸。
SERIES = [
    ("garden", "园子里的十二月", "2026.12", [
        ("sill", "窗台", "一只蹲在白墙窗台上的猫，身后是红灯笼和回廊", 2400, 1029),
        ("maple", "树隙", "枝杈横过池塘，右岸的枫叶迎着光", 2000, 1125),
        ("garden", "对岸", "红枫和倒影在暗绿色的水面上相接", 2000, 1125),
        ("canopy", "抬头", "仰望树冠，暖色的叶间透着日光", 2000, 1333),
        ("swan", "水边", "石岸边俯身的天鹅，远处的树倒映在水里", 2000, 3000),
        ("shore", "两岸", "窄路从树荫下伸向一排金色的高树", 2000, 1333),
    ]),
    ("october", "十月的湖边", "2026.10", [
        ("willow", "柳枝", "湖边垂下的柳枝与水面上细碎的亮光", 2000, 857),
        ("flare", "树梢", "光从树梢的空隙里照向步道", 2000, 1125),
        ("library", "楼影", "从两棵树间望过去，对岸楼房映在水中", 2000, 1125),
        ("walk", "归途", "相机带和鞋尖下是散落在路面的叶子", 2000, 1333),
    ]),
]


def template(name):
    return (TEMPLATES / name).read_text(encoding="utf-8").strip()


def fill(source, **values):
    return re.sub(r"\{\{([A-Z0-9_]+)\}\}", lambda m: values[m[1]], source)


def art(name):
    return template(f"illustrations/{name}.svg")


def mark():
    script = (ROOT / "stage/glass.js").read_text(encoding="utf-8")
    data = json.loads(re.search(r"^const DATA = (.+);", script, re.M)[1])
    paths = " ".join(p.replace("M", "L", 1) if i else p for i, p in enumerate(data["paths"]))
    box = " ".join(str(v) for v in data["box"])
    return (f'<svg id="signature" viewBox="{box}" fill="none" stroke="currentColor" '
            'stroke-width="148" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
            f'<path d="{paths}" pathLength="1" stroke-dasharray="1 1"/></svg>')


def photo(base, entry, first=False):
    key, _, alt, w, h = entry
    path = base + "assets/photos/" + key
    sizes = [640, 1280, w] if key == "sill" else [800, w]
    srcset = ", ".join(f"{path}-{x}.webp {x}w" for x in sizes)
    load = 'fetchpriority="high"' if first else 'loading="lazy"'
    return (f'<img alt="{escape(alt)}" src="{path}-{sizes[0]}.webp" srcset="{srcset}" '
            f'sizes="(max-width: 820px) 100vw, (max-width: 1440px) 61vw, 960px" '
            f'width="{w}" height="{h}" {load} decoding="async">')


def home(posts):
    cards = []
    for slug, title, sketch, role, _, desc, *_ in WORKS:
        cards.append(f'<a class="work-card" href="./work/{slug}/">'
                     f'<span class="card-kind">{role}</span><h3>{title}</h3>'
                     f'<p>{desc}</p>{art(sketch)}</a>')
    options = [
        f'<a href="./index.html?edition={key}&amp;play=1" data-edition-link="{key}" '
        f'aria-label="重播{name}版开场"><img src="./stage/{key}/small.webp" '
        f'alt="" width="340" height="191"><span>{name}</span></a>'
        for key, name, *_ in EDITIONS
    ]
    recent = [
        f'<a class="recent" href="./blog/{p.slug}/"><time datetime="{p.date}">{p.date.replace("-", ".")}</time>'
        f'<h3>{escape(p.title)}</h3>{ARROW}</a>' for p in posts[:4]
    ]
    return fill(template("home.html"), FEATURE=photo("./", SERIES[0][-1][0], True),
                SILL=art("sill"), PROJECTS="\n".join(cards), RECENT="\n".join(recent),
                EDITIONS="\n".join(options), ARROW=ARROW, OUT=OUT)


def gallery():
    series = []
    for section, name, date, pictures in SERIES:
        items = []
        for key, title, alt, width, height in pictures:
            full = f"../assets/photos/{key}-{width}.webp"
            image = photo("../", (key, title, alt, width, height), key == "sill")
            items.append(f'<a href="{full}" class="photo photo-{key}" id="photo-{key}" '
                         f'data-caption="{title}" aria-label="放大照片，{title}">{image}</a>')
        series.append(f'<section id="{section}" class="album"><div class="album-label">'
                      f'<h2>{name}</h2><span>{date} · {len(items)} 张</span></div>'
                      f'<div class="frames">{"".join(items)}</div></section>')
    return fill(template("photos.html"), SERIES="\n".join(series), BACK=BACK, ARROW=ARROW)


def study(i):
    slug, title, icon, role, medium, lead, label, url = WORKS[i]
    next_slug, next_title, *_ = WORKS[(i + 1) % len(WORKS)]
    stories = []
    if slug == "editions":
        for key, name, film, desc in EDITIONS:
            stories.append(f'<a class="edition-study" href="../../index.html?edition={key}&amp;stage=3">'
                           f'<div><img src="../../stage/{key}/print.webp" alt="{name}版排版插画" width="1672" height="941">'
                           f'<img src="../../stage/{key}/film.webp" alt="{film}影片首帧" width="1920" height="1080"></div>'
                           f'<h2>{name} {ARROW}</h2><p>{desc}</p></a>')
    periods = "".join(
        f'<button type="button" data-period="{i}" aria-pressed="{"true" if i == 0 else "false"}">'
        f'第{n}节</button>' for i, n in enumerate("一二三四五")
    )
    floors = []
    for floor, rooms in enumerate([[101, 104, 108], [203, 206], [301, 302, 303, 305]], 1):
        listing = "".join(f"<span>{r}</span>" for r in rooms)
        floors.append(f'<div><b>{floor}F</b><div>{listing}</div></div>')
    body = fill(template(f"work/{slug}.html"), PERIODS=periods, FLOORS="".join(floors),
                STORIES="\n".join(stories), OUT=OUT, ARROW=ARROW)
    return fill(template("work.html"), NAME=title, ART=art(icon), ROLE=role, MEDIUM=medium,
                LEAD=lead, LINKS=f'<a href="{url}">{label} {OUT if url.startswith("https:") else ARROW}</a>',
                STUDY=body, NEXT_SLUG=next_slug, NEXT_NAME=next_title, BACK=BACK, ARROW=ARROW)


def build_portfolio(posts, footer, version):
    documents = []
    wrapper = template("folio.html")
    signature = mark()

    def write(path, title, desc, body, kind):
        first = not path
        base = "../" * len(Path(path).parts) if path else "./"
        page = fill(wrapper, BASE=base, VERSION=version, MARK=signature, TYPE=kind, BODY=body,
                    TITLE=escape(title), DESCRIPTION=escape(desc), FOOTER=footer,
                    INTRO=template("intro.html") if first else "",
                    VISIT="<script>\n" + template("visit.js") + "\n  </script>" if first else "",
                    STAGE_STYLES="\n  ".join(
                        f'<link rel="stylesheet" href="./stage/{s}.css?v={version}">'
                        for s in ("scenes", "intro")) if first else "",
                    STAGE_SCRIPT=f'<script src="./stage/journey.js?v={version}"></script>' if first else "")
        if not first:
            active = {"photos": "photos/", "about": "about/", "project": "#projects"}[kind]
            page = page.replace(f'href="{base}{active}"', f'aria-current="page" href="{base}{active}"', 1)
        page = re.sub(r"(?m)^[ \t]+$", "", page)
        out = ROOT / path
        out.mkdir(parents=True, exist_ok=True)
        (out / "index.html").write_text(page + "\n", encoding="utf-8")
        documents.append(page)

    write("", "hzyyyyy", "hzyyyyy 的个人站。程序、设计、摄影和随笔。", home(posts), "home")
    write("photos", "摄影 — hzyyyyy", "园子里的十二月，十月的湖边。", gallery(), "photos")
    write("about", "关于 — hzyyyyy", "关于名字、开场和这座个人站。",
          fill(template("about.html"), SILL=art("sill"), OUT=OUT, ABOUT_PHOTO=photo("../", SERIES[-1][-1][-1], True)), "about")
    for i, (slug, name, _, _, _, desc, *__) in enumerate(WORKS):
        write("work/" + slug, name + " — hzyyyyy", desc, study(i), "project")
    print(f"build {len(documents)} pages -> index.html, photos/, work/, about/")
    return documents
