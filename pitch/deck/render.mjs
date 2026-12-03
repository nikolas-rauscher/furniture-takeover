import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { launch } from "../tools/cdp.mjs";

// Screenshots every page from preview.py and lists elements that run past the slide edge.
const dir = new URL("preview/", import.meta.url);
const p = await launch(9351);
await p.size(1920, 1080, 1, false);
for (const file of readdirSync(dir).filter((f) => f.endsWith(".html")).sort()) {
  await p.goto(new URL(file, dir).href, 900);
  const over = await p.eval(`(()=>{const s=document.querySelector('section');const r=s.getBoundingClientRect();const bad=[];for(const e of s.querySelectorAll('*')){const b=e.getBoundingClientRect();if(b.width&&(b.bottom>r.bottom-1||b.right>r.right-1))bad.push(e.tagName+'.'+e.className+' '+Math.round(b.right)+'x'+Math.round(b.bottom));}const flow=[...s.children].filter(c=>getComputedStyle(c).position!=='absolute').map(c=>Math.round(c.getBoundingClientRect().bottom));return {bad:bad.slice(0,4),flowBottom:Math.max(0,...flow)}})()`);
  console.log(file, JSON.stringify(over));
  await p.shot(fileURLToPath(new URL(file.replace(".html", ".png"), dir)));
}
await p.close();
