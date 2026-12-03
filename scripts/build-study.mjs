import { writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { build } from "vite";

const edgeUrl = new URL(process.env.VITE_STUDY_EDGE_URL);
const takeoverUrl = new URL(process.env.VITE_TAKEOVER_APP_URL);
if (edgeUrl.protocol !== "https:" || takeoverUrl.protocol !== "https:") {
  throw new Error("The survey API and main app must both have HTTPS URLs.");
}
if (!process.env.VITE_STUDY_PUBLISHABLE_KEY?.startsWith("sb_publishable_")) {
  throw new Error("Set VITE_STUDY_PUBLISHABLE_KEY to the public Supabase key.");
}
process.env.VITE_STUDY_EDGE_URL = edgeUrl.href.replace(/\/$/, "");

const output = resolve("dist-study");
await build({
  build: {
    outDir: output,
    rollupOptions: { input: resolve("tour.html") },
  },
});
await writeFile(resolve(output, "_redirects"), "/ /tour?s=survey 302\n");
await writeFile(
  resolve(output, "_headers"),
  [
    "/*",
    "  X-Content-Type-Options: nosniff",
    "  Referrer-Policy: no-referrer",
    `  Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob: https:; connect-src 'self' ${edgeUrl.origin}; object-src 'none'; base-uri 'none'; frame-ancestors 'self'; form-action 'self'`,
    "",
  ].join("\n"),
);
