import { fileURLToPath } from "node:url";
import { launch } from "../tools/cdp.mjs";

// Renders poster.html (from build.py) to a preview PNG and the A0 PDF, and lists anything that runs into the margins.
const here = (name) => fileURLToPath(new URL(name, import.meta.url));
const p = await launch(9361);
await p.size(3179, 4494, 1, false);
await p.goto(new URL("poster.html", import.meta.url).href, 2500);
const r = await p.eval(`(()=>{const pg=document.querySelector('.page');const R=pg.getBoundingClientRect();const kids=[...pg.children].map(c=>{const b=c.getBoundingClientRect();return [Math.round(b.top),Math.round(b.bottom)]});const over=[];for(const e of pg.querySelectorAll('*')){const b=e.getBoundingClientRect(); if(b.width && (b.right>R.right-130+2 || b.bottom>R.bottom-120+2)) over.push(e.tagName+'.'+e.className+':'+Math.round(b.right)+'x'+Math.round(b.bottom));}const text=[...pg.querySelectorAll('*')].filter(e=>e.childNodes.length&&[...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim())).map(e=>parseFloat(getComputedStyle(e).fontSize));return {kids, over:over.slice(0,8), minFont:Math.min(...text), fonts:[...document.fonts].filter(f=>f.status==='loaded').map(f=>f.family+' '+f.weight)} })()`);
console.log(JSON.stringify(r));
await p.shot(here("poster-preview.png"));
await p.pdf(here("CS500_Group01_Poster.pdf"), { paperWidth: 841/25.4, paperHeight: 1189/25.4, marginTop: 0, marginBottom: 0, marginLeft: 0, marginRight: 0, printBackground: true, preferCSSPageSize: true });
p.close();
