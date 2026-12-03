"""Fills poster.src.html for one variant and writes poster-<variant>.html.

  a  half phones: every phone rises from the bottom edge of its card
  b  whole phones in sections 2 and 3
  c  half phones in section 2, a whole phone in section 3
"""
import json
import re
import sys

VARIANTS = {"a": "", "b": "whole-idea whole-pako", "c": "whole-pako"}
SVGS = {"pako-wave": "../assets/pako-wave.svg", "pako-cheer": "../assets/pako-cheer.svg", "qr": "../assets/qr-app-poster.svg"}

variant = sys.argv[1]
if variant not in VARIANTS:
    sys.exit(f"Usage: python3 build.py {'|'.join(VARIANTS)}")


def svg(name):
    s = open(SVGS[name]).read()
    s = re.sub(r"<svg ", '<svg style="width:100%;height:100%;display:block" ', s, count=1)
    return re.sub(r' width="200" height="200"', "", s, count=1)


icons = json.load(open("icons-poster.json"))
src = open("poster.src.html").read().replace("{{variant}}", VARIANTS[variant])
src = re.sub(r"\{\{svg:([a-z-]+)\}\}", lambda m: svg(m.group(1)), src)
src = re.sub(r"\{\{icon:([A-Za-z]+)\}\}", lambda m: icons[m.group(1)], src)
assert "{{" not in src
open(f"poster-{variant}.html", "w").write(src)
