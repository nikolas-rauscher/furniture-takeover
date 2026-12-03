import json,re
src=open('poster.src.html').read()
icons=json.load(open('icons-poster.json'))
def svg(name):
    s=open({'pako-wave':'../assets/pako-wave.svg','pako-cheer':'../assets/pako-cheer.svg','qr':'../assets/qr-app-poster.svg'}[name]).read()
    s=re.sub(r'<svg ','<svg style="width:100%;height:100%;display:block" ',s,count=1)
    s=re.sub(r' width="200" height="200"','',s,count=1)
    return s
src=re.sub(r'\{\{svg:([a-z-]+)\}\}',lambda m:svg(m.group(1)),src)
src=re.sub(r'\{\{icon:([A-Za-z]+)\}\}',lambda m:icons[m.group(1)],src)
assert '{{' not in src
open('poster.html','w').write(src)
