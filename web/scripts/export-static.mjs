import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const webDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dataPath = path.join(webDir, "data", "articles.json");
const srcFeedDir = path.join(webDir, "public", "feed");
const outDir = path.join(webDir, "out-static");
const outFeedDir = path.join(outDir, "feed");

function sha256(buf) {
  return crypto.createHash("sha256").update(buf).digest("hex");
}

fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outFeedDir, { recursive: true });

let db = { articles: [] };
if (fs.existsSync(dataPath)) {
  db = JSON.parse(fs.readFileSync(dataPath, "utf8"));
} else {
  console.warn(`[export-static] ${dataPath} not found, publishing empty feed`);
}

const now = Math.floor(Date.now() / 1000);
const lines = ["NXNEWS1"];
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
  const channel = a.channelId ? `\t${a.channelId}` : "";
  lines.push(`${id}\t${buf.length}\t${sha256(buf)}${channel}`);
  exported++;
}

fs.writeFileSync(path.join(outDir, "feed.txt"), lines.join("\n") + "\n");
fs.writeFileSync(path.join(outDir, ".nojekyll"), "");
fs.writeFileSync(
  path.join(outDir, "index.html"),
  `<!doctype html>
<meta charset="utf-8">
<title>NXNews feed</title>
<h1>NXNews feed</h1>
<p>Articles exported: ${exported}</p>
<p><a href="./feed.txt">feed.txt</a></p>
`
);

console.log(`[export-static] wrote ${exported} article(s) to ${outDir}`);
console.log(`[export-static] feed url path: /feed.txt, blobs: /feed/<id>.msgpack`);
if (exported === 0) {
  console.log("[export-static] feed.txt contains only the NXNEWS1 header (no articles)");
}
