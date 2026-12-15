import fs from "fs";
import path from "path";
import crypto from "crypto";
import { load, save, feedDir } from "@/lib/store";
import { makeImages, makePlaceholder } from "@/lib/images";
import { buildArticlePayload } from "@/lib/msgpack";
import { checkAuth, unauthorized } from "@/lib/auth";
import { loadChannels, iconBufferFromDataUrl } from "@/lib/channels";
import { saveReaderPage } from "@/lib/reader";

export const dynamic = "force-dynamic";

function clampInt(v, min, max, def) {
  const n = Math.floor(Number(v));
  if (!Number.isFinite(n)) return def;
  return Math.min(max, Math.max(min, n));
}

function str(v, def = "") {
  return typeof v === "string" && v.trim().length > 0 ? v.trim() : def;
}

function titleIds(v) {
  if (!v) return [];
  const list = Array.isArray(v) ? v : String(v).split(/[\s,;]+/);
  return list
    .map((x) => String(x).trim().toLowerCase())
    .filter((x) => /^[0-9a-f]{16}$/.test(x));
}

function buildMore(body, id) {
  const type = str(body.linkType);
  if (!type || type === "none") return null;

  if (type === "browser") {
    const url =
      str(body.linkUrl) || `https://legpepe.github.io/nxnews/news/${id}.html`;
    if (!/^https:\/\//i.test(url)) {
      throw new Error("browser link must start with https://");
    }
    if (Buffer.byteLength(url) > 256) {
      throw new Error("browser link must be <= 256 bytes");
    }
    return { type: "browser", url };
  }

  if (type === "shop") {
    const query = str(body.linkQuery);
    const ids = titleIds(body.linkTitleIds);
    if (!query && ids.length === 0) {
      throw new Error("shop link needs query or title ids");
    }
    const more = { type: "shop" };
    if (query) more.query = query;
    if (ids.length > 0) more.application_ids = ids;
    return more;
  }

  if (type === "game") {
    const ids = titleIds(body.linkTitleIds);
    if (ids.length < 1 || ids.length > 5) {
      throw new Error("game link needs 1-5 title ids (16 hex chars)");
    }
    return { type: "game", application_ids: ids };
  }

  throw new Error("unknown link type");
}

export async function GET(req) {
  if (!checkAuth(req)) return unauthorized();
  const db = load();
  const articles = [...db.articles].sort(
    (a, b) => b.publishedAt - a.publishedAt
  );
  return Response.json({ articles });
}

export async function POST(req) {
  if (!checkAuth(req)) return unauthorized();

  let body;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "bad json" }, { status: 400 });
  }

  const title = str(body.title);
  const bodyText = str(body.body);
  if (!title || !bodyText) {
    return Response.json({ error: "title and body required" }, { status: 400 });
  }

  const db = load();
  const id = clampInt(db.nextId, 1, 0xffffffff - 1, 1);

  let more;
  try {
    more = buildMore(body, id);
  } catch (err) {
    return Response.json(
      { error: "bad link", detail: String(err.message || err) },
      { status: 400 }
    );
  }

  db.nextId = id + 1;

  const now = Math.floor(Date.now() / 1000);
  const lifetimeDays = clampInt(body.lifetimeDays, 1, 3650, 7);

  const language = str(body.language, "en-US");
  const supportedLanguages = Array.isArray(body.supportedLanguages)
    ? body.supportedLanguages.map((x) => String(x)).filter(Boolean)
    : [language];

  const channels = loadChannels();
  const channel =
    channels.find((c) => c.id === str(body.channelId)) ||
    channels.find((c) => c.id === str(body.topicId)) ||
    null;

  const topicId = channel ? channel.id : str(body.topicId, "nx_news");
  const topicName = channel ? channel.name : str(body.topicName, "NX News");
  const topicDescription = channel
    ? channel.description || title
    : str(body.description, title);
  const topicIcon = channel ? iconBufferFromDataUrl(channel.icon) : null;

  let input;
  try {
    if (typeof body.imageBase64 === "string" && body.imageBase64.length > 0) {
      const b64 = body.imageBase64.includes(",")
        ? body.imageBase64.split(",")[1]
        : body.imageBase64;
      input = Buffer.from(b64, "base64");
      if (input.length === 0) throw new Error("empty image");
    } else {
      input = await makePlaceholder();
    }
    const { icon, card, hero } = await makeImages(input);

    saveReaderPage({
      dir: process.cwd(),
      id,
      title,
      publisher: str(body.publisher, "NXNews"),
      body: bodyText,
      footer: str(body.footer, str(body.publisher, "NXNews")),
      hero,
      publishedAt: now,
    });

    const payload = buildArticlePayload({
      newsId: id,
      publishedAt: now,
      expireAt: now + lifetimeDays * 86400,
      language,
      supportedLanguages,
      title,
      body: bodyText,
      footer: str(body.footer, str(body.publisher, "NXNews")),
      topicId,
      topicName,
      publisher: str(body.publisher, "NXNews"),
      description: topicDescription,
      icon: topicIcon || icon,
      card,
      hero,
      more,
    });

    const buf = Buffer.from(payload);
    const file = path.join(feedDir(), `${id}.msgpack`);
    fs.writeFileSync(file, buf);

    const record = {
      id,
      title,
      body: bodyText,
      footer: str(body.footer, str(body.publisher, "NXNews")),
      language,
      supportedLanguages,
      channelId: channel ? channel.id : null,
      topicId,
      topicName,
      publisher: str(body.publisher, "NXNews"),
      description: topicDescription,
      more: more || null,
      publishedAt: now,
      expireAt: now + lifetimeDays * 86400,
      size: buf.length,
      sha256: crypto.createHash("sha256").update(buf).digest("hex"),
      status: "published",
    };

    db.articles.push(record);
    save(db);
    return Response.json(record);
  } catch (err) {
    return Response.json(
      {
        error: "encode failed",
        detail: String(err && err.message ? err.message : err),
      },
      { status: 500 }
    );
  }
}
