import fs from "fs";
import path from "path";
import crypto from "crypto";
import { load, save, feedDir } from "@/lib/store";
import { makeImages, makePlaceholder } from "@/lib/images";
import { buildArticlePayload } from "@/lib/msgpack";
import { checkAuth, unauthorized } from "@/lib/auth";
import { loadChannels, iconBufferFromDataUrl } from "@/lib/channels";

export const dynamic = "force-dynamic";

function clampInt(v, min, max, def) {
  const n = Math.floor(Number(v));
  if (!Number.isFinite(n)) return def;
  return Math.min(max, Math.max(min, n));
}

function str(v, def = "") {
  return typeof v === "string" && v.trim().length > 0 ? v.trim() : def;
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
