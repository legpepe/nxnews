import fs from "fs";
import path from "path";
import { checkAuth, unauthorized } from "@/lib/auth";
import { getFile, putFile } from "@/lib/github";

export const dynamic = "force-dynamic";

const WEB_DIR = process.cwd();

function validName(s) {
  return /^[A-Za-z0-9_.-]+$/.test(s);
}

export async function POST(req) {
  if (!checkAuth(req)) return unauthorized();

  let body;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "bad json" }, { status: 400 });
  }

  const token =
    (typeof body.token === "string" && body.token.trim()) ||
    process.env.GITHUB_TOKEN ||
    "";
  if (!token) {
    return Response.json({ error: "GitHub token required" }, { status: 400 });
  }

  const owner = String(body.owner || "").trim();
  const repo = String(body.repo || "").trim();
  const branch = String(body.branch || "main").trim() || "main";
  if (!validName(owner) || !validName(repo)) {
    return Response.json({ error: "bad owner/repo" }, { status: 400 });
  }

  const want = [];
  const addFile = (repoPath, localPath, message) => {
    if (fs.existsSync(localPath)) want.push({ repoPath, localPath, message });
  };

  addFile(
    "web/data/articles.json",
    path.join(WEB_DIR, "data", "articles.json"),
    "NXNews: update articles"
  );
  addFile(
    "web/data/channels.json",
    path.join(WEB_DIR, "data", "channels.json"),
    "NXNews: update channels"
  );

  const sourceFiles = [
    "lib/msgpack.js",
    "lib/reader.js",
    "lib/translate.js",
    "app/api/admin/articles/route.js",
    "app/api/admin/github/publish/route.js",
    "app/page.jsx",
    "scripts/export-static.mjs",
  ];
  for (const rel of sourceFiles) {
    addFile(`web/${rel}`, path.join(WEB_DIR, rel), `NXNews: update ${rel}`);
  }

  const feedDir = path.join(WEB_DIR, "public", "feed");
  const dbPath = path.join(WEB_DIR, "data", "articles.json");
  if (fs.existsSync(dbPath)) {
    const db = JSON.parse(fs.readFileSync(dbPath, "utf8"));
    const ids = new Set(
      (db.articles || [])
        .map((a) => String(a.id).replace(/[^0-9]/g, ""))
        .filter(Boolean)
    );
    for (const id of ids) {
      const langs = ["", "ru", "en"];
      for (const lang of langs) {
        const suffix = lang ? `.${lang}` : "";
        addFile(
          `web/public/feed/${id}${suffix}.msgpack`,
          path.join(feedDir, `${id}${suffix}.msgpack`),
          `NXNews: article #${id}${suffix}`
        );
        addFile(
          `web/public/news/${id}${suffix}.html`,
          path.join(WEB_DIR, "public", "news", `${id}${suffix}.html`),
          `NXNews: reader page #${id}${suffix}`
        );
      }
      addFile(
        `web/public/news/${id}.jpg`,
        path.join(WEB_DIR, "public", "news", `${id}.jpg`),
        `NXNews: reader image #${id}`
      );
    }
  }

  const uploaded = [];
  const skipped = [];

  try {
    for (const f of want) {
      const buf = fs.readFileSync(f.localPath);
      const remote = await getFile({
        token,
        owner,
        repo,
        branch,
        path: f.repoPath,
      });

      if (
        remote &&
        remote.encoding !== "none" &&
        Buffer.from(String(remote.content || ""), "base64").equals(buf)
      ) {
        skipped.push(f.repoPath);
        continue;
      }

      await putFile({
        token,
        owner,
        repo,
        branch,
        path: f.repoPath,
        buf,
        message: f.message,
        sha: remote ? remote.sha : undefined,
      });
      uploaded.push(f.repoPath);
    }

    return Response.json({ ok: true, uploaded, skipped });
  } catch (err) {
    return Response.json(
      {
        error: "github publish failed",
        detail: String(err && err.message ? err.message : err),
      },
      { status: 502 }
    );
  }
}
