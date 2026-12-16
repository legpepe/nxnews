import fs from "fs";
import path from "path";

function esc(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function bodyHtml(text) {
  return String(text || "")
    .split(/\r?\n\s*\r?\n/)
    .map((p) => `<p>${esc(p).replace(/\r?\n/g, "<br>")}</p>`)
    .join("\n");
}

export function renderNewsPage({
  title,
  publisher,
  body,
  footer,
  hero,
  publishedAt,
  lang = "ru",
}) {
  const date = publishedAt
    ? new Date(publishedAt * 1000).toISOString().slice(0, 10)
    : "";
  return `<!doctype html>
<html lang="${esc(lang)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<style>
body{margin:0;background:#0f1a2e;color:#e6edf7;font:16px/1.5 -apple-system,"Segoe UI",Roboto,sans-serif}
main{max-width:720px;margin:0 auto;padding:20px}
h1{font-size:24px;line-height:1.25;margin:0 0 8px}
.meta{color:#8aa0c0;font-size:13px;margin-bottom:16px}
img{width:100%;height:auto;border-radius:8px;margin:0 0 16px}
p{margin:0 0 12px}
footer{margin-top:24px;color:#8aa0c0;font-size:13px;border-top:1px solid #22314b;padding-top:12px}
</style>
</head>
<body>
<main>
<h1>${esc(title)}</h1>
<div class="meta">${esc(publisher)}${date ? " · " + esc(date) : ""}</div>
${hero ? `<img src="./${hero}" alt="">` : ""}
${bodyHtml(body)}
<footer>${esc(footer)}</footer>
</main>
</body>
</html>
`;
}

export function saveReaderPage({
  dir,
  id,
  title,
  publisher,
  body,
  footer,
  hero,
  publishedAt,
  lang = "ru",
  fileName = "",
}) {
  const newsDir = path.join(dir, "public", "news");
  fs.mkdirSync(newsDir, { recursive: true });

  let heroName = "";
  if (hero && hero.length > 0) {
    heroName = `${id}.jpg`;
    fs.writeFileSync(path.join(newsDir, heroName), hero);
  }

  fs.writeFileSync(
    path.join(newsDir, fileName || `${id}.html`),
    renderNewsPage({
      title,
      publisher,
      body,
      footer,
      hero: heroName,
      publishedAt,
      lang,
    })
  );
}
