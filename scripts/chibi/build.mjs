/**
 * Generator karakter chibi (nurse/patient) -> public/models3d/*.glb
 * Bentuk dibuat dari kode (lib.js + chibi.js) di Chrome headless, lalu diekspor dengan GLTFExporter.
 * Pakai (dari root medical-hmi):  npm i -D puppeteer-core   lalu   node scripts/chibi/build.mjs [nurse|patient]
 * Chrome: set CHROME_PATH bila bukan lokasi bawaan macOS.
 */
import puppeteer from "puppeteer-core"; import http from "http"; import fs from "fs"; import path from "path";
const root = process.cwd();
const which = process.argv[2] ? [process.argv[2]] : ["nurse", "patient"];
const chrome = process.env.CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const types = { ".html": "text/html", ".js": "text/javascript" };
const srv = http.createServer((req, res) => {
  const p = path.join(root, decodeURIComponent(req.url.split("?")[0]));
  fs.readFile(p, (e, d) => { if (e) { res.writeHead(404); res.end(); return; } res.writeHead(200, { "Content-Type": types[path.extname(p)] || "application/octet-stream" }); res.end(d); });
}).listen(8799);
const br = await puppeteer.launch({ executablePath: chrome, headless: true });
for (const what of which) {
  const pg = await br.newPage();
  pg.on("pageerror", (e) => console.error("err:", e.message));
  await pg.setViewport({ width: 1560, height: 640 });
  await pg.goto(`http://localhost:8799/scripts/chibi/page.html?a=${what}&v=0,90,180`);
  await pg.waitForFunction("window.__done", { timeout: 120000 });
  const err = await pg.evaluate("window.__err"); if (err) { console.error(err); process.exitCode = 1; continue; }
  const b64 = await pg.evaluate("window.__glb");
  fs.writeFileSync(path.join(root, "public/models3d", `${what}.glb`), Buffer.from(b64, "base64"));
  await pg.screenshot({ path: path.join(root, "scripts/chibi", `${what}.preview.png`) });
  const ms = await pg.evaluate("window.__meshes");
  if (process.env.DEBUG) console.log((await pg.evaluate("window.__dbg")).join("\n"));
  console.log(`${what}.glb ditulis (${Math.round(b64.length * 0.75 / 1024)} KB), mesh ${ms.before} → ${ms.after}`);
  await pg.close();
}
await br.close(); srv.close();
