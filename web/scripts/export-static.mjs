import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const webDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dataPath = path.join(webDir, "data", "articles.json");
const srcFeedDir = path.join(webDir, "public", "feed");
const srcNewsDir = path.join(webDir, "public", "news");
const outDir = path.join(webDir, "out-static");
const outFeedDir = path.join(outDir, "feed");
const outNewsDir = path.join(outDir, "news");

function sha256(buf) {
  return crypto.createHash("sha256").update(buf).digest("hex");
}

function esc(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outFeedDir, { recursive: true });
fs.mkdirSync(outNewsDir, { recursive: true });

let db = { articles: [] };
if (fs.existsSync(dataPath)) {
  db = JSON.parse(fs.readFileSync(dataPath, "utf8"));
} else {
  console.warn(`[export-static] ${dataPath} not found, publishing empty feed`);
}

const now = Math.floor(Date.now() / 1000);
const lines = ["NXNEWS1"];
const pages = [];
let exported = 0;

for (const a of db.articles || []) {
  if (a.status !== "published") continue;
  if (a.expireAt && a.expireAt < now) {
    console.log(`[export-static] skip #${a.id} (expired)`);
    continue;
  }

  const id = String(a.id).replace(/[^0-9]/g, "");
  const blobPath = path.join(srcFeedDir, `${id}.msgpack`);
  if (!fs.existsSync(blobPath)) {
    console.warn(`[export-static] skip #${id}: missing ${blobPath}`);
    continue;
  }

  const buf = fs.readFileSync(blobPath);
  fs.writeFileSync(path.join(outFeedDir, `${id}.msgpack`), buf);
  for (const lang of ["ru", "en"]) {
    const langBlob = path.join(srcFeedDir, `${id}.${lang}.msgpack`);
    if (fs.existsSync(langBlob)) {
      fs.copyFileSync(langBlob, path.join(outFeedDir, `${id}.${lang}.msgpack`));
    }
  }
  const channel = a.channelId ? `\t${a.channelId}` : "";
  lines.push(`${id}\t${buf.length}\t${sha256(buf)}${channel}`);

  for (const name of [`${id}.html`, `${id}.jpg`, `${id}.ru.html`, `${id}.en.html`]) {
    const src = path.join(srcNewsDir, name);
    if (fs.existsSync(src)) {
      fs.copyFileSync(src, path.join(outNewsDir, name));
    }
  }
  pages.push({ id, title: a.title || `Новость #${id}` });

  exported++;
}

fs.writeFileSync(path.join(outDir, "feed.txt"), lines.join("\n") + "\n");
fs.writeFileSync(path.join(outDir, ".nojekyll"), "");
fs.writeFileSync(
  path.join(outDir, "index.html"),
  `<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>NXNews feed</title>
<style>
body{margin:0;background:#0f1a2e;color:#e6edf7;font:16px/1.5 -apple-system,"Segoe UI",Roboto,sans-serif}
main{max-width:720px;margin:0 auto;padding:20px}
a{color:#7fb2ff}
li{margin:0 0 8px}
</style>
</head>
<body>
<main>
<h1>NXNews feed</h1>
<p>Articles exported: ${exported}</p>
<p><a href="./feed.txt">feed.txt</a></p>
<ul>
${pages.map((p) => `<li><a href="./news/${p.id}.html">${esc(p.title)}</a></li>`).join("\n")}
</ul>
</main>
</body>
</html>
`
);

console.log(`[export-static] wrote ${exported} article(s) to ${outDir}`);
console.log(`[export-static] feed url path: /feed.txt, blobs: /feed/<id>.msgpack`);
console.log(`[export-static] reader pages: /news/<id>.html`);
if (exported === 0) {
  console.log("[export-static] feed.txt contains only the NXNEWS1 header (no articles)");
}
