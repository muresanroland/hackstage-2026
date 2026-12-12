// Renders the festival map (hackstage-2026-ek3.6) from drawSite() in prototypes/dashboards.html at 4x (3720 x 2960)
// into assets/festival-map.png and web/public/festival-map.png, with the installed Google Chrome, headless.
// Never overwrites: if either image exists it stops; rename or remove the old one first.
// Run from web/: node scripts/render-festival-map.mjs   (CHROME=/path/to/chrome to use another Chrome)
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

const root = join(import.meta.dirname, "../..");
const outs = [join(root, "assets/festival-map.png"), join(root, "web/public/festival-map.png")];
const chrome = process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

for (const out of outs) if (existsSync(out)) throw new Error(`${out} exists; rename or remove it first`);

// ponytail: cuts the site code out of the prototype by text markers; if the prototype is rewritten, update the markers.
const html = readFileSync(join(root, "prototypes/dashboards.html"), "utf8");
const from = html.indexOf("const W=930,H=740;");
const to = html.indexOf("const SITE_IMG=drawSite();");
const at3 = "cv.width=W*3;cv.height=H*3;const g=cv.getContext('2d');g.scale(3,3);";
const site = html.slice(from, to);
if (from < 0 || to < from || !site.includes(at3)) throw new Error("drawSite() not found in prototypes/dashboards.html");

const page = join(mkdtempSync(join(tmpdir(), "festival-map-")), "map.html");
writeFileSync(
  page,
  `<body><script>${site.replace(at3, at3.replaceAll("3", "4"))}document.body.textContent=drawSite()</script></body>`,
);
const dom = execFileSync(chrome, ["--headless", "--disable-gpu", "--dump-dom", `file://${page}`], {
  encoding: "utf8",
  maxBuffer: 1 << 28,
});
const png = Buffer.from(dom.match(/data:image\/png;base64,([A-Za-z0-9+/=]+)/)[1], "base64");

for (const out of outs) {
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, png, { flag: "wx" });
  console.log(`wrote ${out}`);
}
