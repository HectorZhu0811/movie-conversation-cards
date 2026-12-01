"""Build the offline game with personal poster art or original graphic covers."""

import argparse
import base64
import json
import os
import re
import shutil
import subprocess
import tempfile
from concurrent.futures import ThreadPoolExecutor
from html import escape
from pathlib import Path
from urllib.parse import urlsplit


SOURCE = Path(__file__).resolve().parent
PROJECT = SOURCE.parent
ORIGINALS = PROJECT.parent / "问题卡片（奇数为正，偶数为反面）"
# Source numbers identify the original poster files and graphic-cover designs.
TITLES = {
    1: "爱乐之城", 2: "1984", 3: "心灵奇旅", 4: "芭比", 5: "哈利·波特", 6: "请以你的名字呼唤我",
    7: "小王子", 8: "了不起的盖茨比", 9: "死亡诗社", 10: "阿拉丁", 11: "彗星来的那一夜", 12: "看不见的客人",
    13: "黑洞频率", 14: "五十度灰", 15: "性爱自修室", 16: "星际穿越", 17: "蝴蝶效应", 18: "楚门的世界",
    19: "你的名字。", 20: "花束般的恋爱", 21: "教父", 22: "本杰明·巴顿奇事", 23: "纸牌屋", 24: "弥留之国的爱丽丝",
    25: "芝加哥", 26: "赛博朋克2077", 27: "老友记", 28: "迷失", 29: "宇宙探索编辑部", 30: "泰坦尼克号",
    31: "老爸老妈的浪漫史", 33: "春光乍泄", 34: "小时代", 35: "人工智能", 36: "湮灭", 37: "你好，李焕英",
    39: "怦然心动", 40: "马戏之王", 41: "小美人鱼", 42: "流浪地球2", 43: "旺达幻视", 44: "一个明星的诞生",
    45: "寻梦环游记", 46: "困在时间里的父亲", 47: "时间规划局", 48: "十二猴子", 49: "超感猎杀", 50: "饥饿站台",
    51: "罗马假日", 52: "傲慢与偏见", 53: "坠落的审判", 54: "头脑特工队2",
}


def encode_webp(path, *options):
    data = subprocess.check_output(["cwebp", "-quiet", "-m", "5", *options, str(path), "-o", "-"])
    return "data:image/webp;base64," + base64.b64encode(data).decode("ascii")


def encode_face(path):
    return encode_webp(path, "-q", "86", "-sharp_yuv")


def encode_thumbnail(path):
    return encode_webp(path, "-resize", "360", "0", "-q", "78", "-sharp_yuv")


def graphic_cover(source_id, number, title):
    """Draw a signed series of abstract cinema prints, independently of film artwork."""
    palettes = (
        ("#172c34", "#fff0ce", "#dc825f"), ("#eddbb9", "#312534", "#b34542"),
        ("#263653", "#f6e6bc", "#95bfad"), ("#56382e", "#fff0de", "#e6a85e"),
        ("#d7e1d2", "#283e3a", "#688b70"), ("#402941", "#ffe3ce", "#cc8497"),
        ("#193d48", "#e2f0db", "#78ada8"), ("#f0d99f", "#392c3b", "#bc6843"),
        ("#8c3336", "#fff0d4", "#f4aa77"),
    )
    background, ink, accent = palettes[(source_id - 1) % len(palettes)]
    # Each image occupies the same square printing area. The six motifs draw
    # on light beams, film reels, an iris, film frames, a screen, and a lens.
    motifs = (
        '<path d="M35 91 277 169 35 151z M35 161 277 169 35 222z M35 232 277 169 35 296z"/>'
        '<circle cx="281" cy="169" r="19"/>',
        '<g stroke="currentColor" stroke-width="16" fill="none"><circle cx="135" cy="173" r="72"/>'
        '<circle cx="241" cy="225" r="64"/></g>'
        '<g fill="currentColor"><circle cx="135" cy="173" r="17"/><circle cx="241" cy="225" r="14"/></g>',
        '<g transform="translate(180 196)">'
        + ''.join(f'<path transform="rotate({angle})" d="M-10-103 84-52 36-34-40-70z"/>' for angle in range(0, 360, 60))
        + '</g>',
        '<g fill="none" stroke="currentColor" stroke-width="9" transform="rotate(-12 180 197)">'
        '<path d="M59 111h197v119H59z M84 140h197v119H84z M109 169h197v119H109z"/></g>',
        '<path d="M57 102h246v14H57z M62 133h236l-42 83H105z M102 235h156l29 28H73z M61 277h238l32 28H29z"/>',
        '<g fill="none" stroke="currentColor" stroke-width="10">'
        '<circle cx="178" cy="197" r="99"/><circle cx="195" cy="186" r="73"/>'
        '<circle cx="211" cy="173" r="48"/></g><circle cx="225" cy="160" r="24"/>',
    )
    # Shift motifs between palette cycles so every cover has a distinct pairing.
    index = source_id - 1
    motif = motifs[(index % len(palettes) + index // len(palettes)) % len(motifs)]
    title_size = min(49, 298 // len(title))
    svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="750" height="1051" viewBox="0 0 360 505">
<rect width="360" height="505" fill="{background}"/>
<g fill="{ink}" font-family="sans-serif"><text x="26" y="41" font-size="14" letter-spacing="2">聊天计划</text>
<text x="334" y="41" text-anchor="end" font-size="13">{number:02d} / {len(TITLES)}</text></g>
<path d="M26 56h308 M26 348h308" stroke="{ink}" opacity=".57"/>
<g fill="{accent}" color="{accent}">{motif}</g>
<text x="25" y="426" fill="{ink}" font-family="serif" font-size="{title_size}" font-weight="700">{escape(title)}</text>
<text x="26" y="471" fill="{ink}" font-family="sans-serif" font-size="13" letter-spacing="1">电影之夜 · 原创封面</text>
</svg>'''
    return "data:image/svg+xml;base64," + base64.b64encode(svg.encode("utf-8")).decode("ascii")


def load_deck(public=False):
    questions = json.loads((SOURCE / "questions.json").read_text(encoding="utf-8"))
    if not isinstance(questions, list) or len(questions) != len(TITLES) or not all(
        isinstance(question, str) and question.strip() for question in questions
    ):
        raise SystemExit(f"Expected {len(TITLES)} question strings in questions.json")
    entries = {source_id: (title, question) for (source_id, title), question in zip(TITLES.items(), questions)}
    personal = SOURCE / "personal-cards.json"
    if not public and personal.is_file():
        for entry in json.loads(personal.read_text(encoding="utf-8")):
            source_id = entry["source_id"]
            if source_id in entries:
                raise SystemExit(f"Duplicate personal poster number {source_id}")
            entries[source_id] = (entry["label"], entry["text"])
    source_ids = sorted(entries)
    cards = [{"id": number, "label": entries[key][0], "text": entries[key][1]}
             for number, key in enumerate(source_ids, start=1)]
    if public:
        for key, card in zip(source_ids, cards):
            card["poster"] = graphic_cover(key, card["id"], card["label"])
        return {"cards": cards}

    if not shutil.which("cwebp"):
        raise SystemExit("Install libwebp for the personal edition, or build the graphic edition with --public.")
    poster_paths = [ORIGINALS / f"{2 * key}.png" for key in source_ids]
    missing = [p.name for p in poster_paths if not p.is_file()]
    if missing:
        raise SystemExit(f"Missing original posters in {ORIGINALS}: {', '.join(missing)}. "
                         "Use --public to build with original graphic covers.")
    with ThreadPoolExecutor(max_workers=min(os.cpu_count() or 1, 4)) as pool:
        posters = pool.map(encode_face, poster_paths)
        thumbnails = pool.map(encode_thumbnail, poster_paths)
        for card, poster, thumbnail in zip(cards, posters, thumbnails):
            card.update(poster=poster, thumb=thumbnail)
    return {"cards": cards}


def funding_link(path):
    if not path.is_file():
        return ""
    fields = {}
    for line in path.read_text(encoding="utf-8-sig").splitlines():
        key, _, value = line.partition(":")
        value = value.strip()
        if value and not value.startswith("#") and value not in ("null", "~", "[]"):
            fields[key] = value

    url = ""
    if "custom" in fields:
        try:
            urls, end = json.JSONDecoder().raw_decode(fields["custom"])
            tail = fields["custom"][end:].strip()
            if tail and not tail.startswith("#"):
                raise ValueError
            if not isinstance(urls, list) or len(urls) != 1 or not isinstance(urls[0], str):
                raise ValueError
            url = urls[0]
            target = urlsplit(url)
            if target.scheme != "https" or not target.hostname or any(ch.isspace() for ch in url):
                raise ValueError
        except ValueError:
            raise SystemExit(f'Expected one HTTPS link in {path}, e.g. custom: ["https://example.org/support"]')
    else:
        for field, site in (("buy_me_a_coffee", "www.buymeacoffee.com"), ("ko_fi", "ko-fi.com")):
            if field in fields:
                account = re.fullmatch(r"([A-Za-z0-9_-]+)(?:\s+#.*)?", fields[field])
                if not account:
                    raise SystemExit(f"Expected a username for {field} in {path}")
                url = f"https://{site}/{account.group(1)}"
                break
    if not url:
        return ""
    return (f'<a class="support-link" href="{escape(url, quote=True)}" target="_blank" '
            'rel="noopener noreferrer" lang="en">Buy me a drink</a>')


def build(public, output):
    template = SOURCE / "game.html.tmpl"
    deck = load_deck(public)
    count = len(deck["cards"])
    page = template.read_text(encoding="utf-8").replace("__CARD_COUNT__", str(count))
    replacements = {
        "__GAME_STYLES__": (SOURCE / "game.css").read_text(encoding="utf-8"),
        "__GAME_SCRIPT__": (SOURCE / "game.js").read_text(encoding="utf-8"),
        "__SUPPORT_LINK__": funding_link(PROJECT / ".github" / "FUNDING.yml"),
        "__CARD_DATA__": "",
    }
    for marker in replacements:
        if page.count(marker) != 1:
            raise SystemExit(f"Expected exactly one {marker} in {template.name}")
    card_data = json.dumps(deck, separators=(",", ":"), ensure_ascii=False)
    replacements["__CARD_DATA__"] = card_data.replace("<", "\\u003c")
    page = re.sub("|".join(replacements), lambda match: replacements[match[0]], page)

    output.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=output.parent) as staging:
        pending = Path(staging) / output.name
        pending.write_text(page, encoding="utf-8")
        pending.replace(output)
    print(f"{output} ({output.stat().st_size / 1_000_000:.1f} MB, {count} cards)")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--public", action="store_true", help="Use original graphic covers; only Python is required.")
    parser.add_argument("--output", type=Path, help="Write the complete HTML to this path.")
    args = parser.parse_args()
    filename = "movie-conversation-cards-public.html" if args.public else "movie-conversation-cards.html"
    build(args.public, args.output or PROJECT / "open-here" / filename)
