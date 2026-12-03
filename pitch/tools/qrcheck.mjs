import { readFileSync } from "node:fs";
import jsQR from "jsqr";
import { PNG } from "pngjs";

// Decodes the QR codes on each poster variant and the closing slide; all must open the app.
const poster = [0.45, 0.9, 0.8, 0.995]; // the footer around the QR code
const checks = [
  ["../poster/poster-a.png", poster],
  ["../poster/poster-b.png", poster],
  ["../poster/poster-c.png", poster],
  ["../deck/preview/19-close.png", [0.0, 0.4, 0.25, 0.85]],
];

for (const [file, [x0, y0, x1, y1]] of checks) {
  const png = PNG.sync.read(readFileSync(new URL(file, import.meta.url)));
  const left = Math.round(x0 * png.width), top = Math.round(y0 * png.height);
  const width = Math.round(x1 * png.width) - left, height = Math.round(y1 * png.height) - top;
  const crop = new Uint8ClampedArray(width * height * 4);
  for (let row = 0; row < height; row++) {
    const start = ((top + row) * png.width + left) * 4;
    crop.set(png.data.subarray(start, start + width * 4), row * width * 4);
  }
  const code = jsQR(crop, width, height);
  if (!code) throw new Error(`No QR code found in ${file}`);
  console.log(file, code.data);
}
