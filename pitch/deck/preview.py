"""Writes one standalone HTML page per slide to preview/, in deck order, with the /_blob/ images resolved through blobs.json."""
import json
import re
from pathlib import Path

DECK = Path(__file__).resolve().parent
FONT = (DECK / "../../public/fonts/dm-sans-latin.woff2").resolve().as_uri()
blobs = json.loads((DECK / "blobs.json").read_text())
css = (DECK / "project/deck.css").read_text()
order = json.loads((DECK / "project/deck.json").read_text())["order"]
out = DECK / "preview"
out.mkdir(exist_ok=True)

for index, slide in enumerate(order):
    html = (DECK / f"project/slides/{slide}.html").read_text()
    html = re.sub(r"/_blob/([0-9a-f]{32})", lambda m: (DECK / blobs[m.group(1)]).as_uri(), html)
    html = re.sub(r"<aside>.*?</aside>", "", html, flags=re.S)
    style = (
        f'@font-face{{font-family:"DM Sans";src:url("{FONT}") format("woff2");font-weight:100 1000}}'
        f" html,body{{margin:0}} {css}"
        f" section{{box-sizing:border-box;width:1920px;height:1080px;position:relative;overflow:hidden;counter-reset:page {index};}}"
        " .in{animation:none!important} h1,h2,h3,p{margin:0} table{border-collapse:collapse}"
        " th,td{text-align:left;padding:.35em .6em;border-bottom:1px solid #deded8;vertical-align:top} th{color:#292929}"
    )
    page = f'<!doctype html><html><head><meta charset="utf-8"><style>{style}</style></head><body>{html}</body></html>'
    (out / f"{index + 1:02d}-{slide}.html").write_text(page)
