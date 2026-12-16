import fs from "fs";
import path from "path";
import crypto from "crypto";
import { load, save, feedDir } from "@/lib/store";
import { makeImages, makePlaceholder } from "@/lib/images";
import { buildArticlePayload } from "@/lib/msgpack";
import { checkAuth, unauthorized } from "@/lib/auth";
import { loadChannels, iconBufferFromDataUrl } from "@/lib/channels";
import { saveReaderPage } from "@/lib/reader";
import { LANGS, langKey, otherLang, translateText } from "@/lib/translate";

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

  const sourceLang = langKey(body.language);
  const autoTranslate = body.autoTranslate !== false;
  const publisher = str(body.publisher, "NXNews");
  const footer = str(body.footer, publisher);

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

    const variants = {
      [sourceLang]: {
        title,
        body: bodyText,
        footer,
        topicName,
        topicDescription,
      },
    };

    let translationError = null;
    const targetLang = otherLang(sourceLang);
    if (autoTranslate) {
      try {
        const tr = async (s) =>
          (await translateText(s, sourceLang, targetLang)) || s;
        variants[targetLang] = {
          title: await tr(title),
          body: await tr(bodyText),
          footer: await tr(footer),
          topicName: await tr(topicName),
          topicDescription: await tr(topicDescription),
        };
      } catch (err) {
        translationError = String(err && err.message ? err.message : err);
      }
    }

    const langs = Object.keys(variants);
    const supportedLanguages = langs.map((l) => LANGS[l]);
    const translations = {};
    let defaultBuf = null;

    for (const lang of langs) {
      const v = variants[lang];
      let articleMore = more;
      if (more && more.type === "browser" && !str(body.linkUrl)) {
        articleMore = {
          ...more,
          url: `https://legpepe.github.io/nxnews/news/${id}.${lang}.html`,
        };
      }
      const payload = buildArticlePayload({
        newsId: id,
        publishedAt: now,
        expireAt: now + lifetimeDays * 86400,
        language: LANGS[lang],
        supportedLanguages,
        title: v.title,
        body: v.body,
        footer: v.footer,
        topicId,
        topicName: v.topicName,
        publisher,
        description: v.topicDescription,
        icon: topicIcon || icon,
        card,
        hero,
        more: articleMore,
      });

      const buf = Buffer.from(payload);
      const fileName = `${id}.${lang}.msgpack`;
      fs.writeFileSync(path.join(feedDir(), fileName), buf);
      if (lang === sourceLang) {
        defaultBuf = buf;
        fs.writeFileSync(path.join(feedDir(), `${id}.msgpack`), buf);
        saveReaderPage({
          dir: process.cwd(),
          id,
          title: v.title,
          publisher,
          body: v.body,
          footer: v.footer,
          hero,
          publishedAt: now,
          lang,
          fileName: `${id}.html`,
        });
      }
      saveReaderPage({
        dir: process.cwd(),
        id,
        title: v.title,
        publisher,
        body: v.body,
        footer: v.footer,
        hero,
        publishedAt: now,
        lang,
        fileName: `${id}.${lang}.html`,
      });

      translations[lang] = {
        title: v.title,
        body: v.body,
        footer: v.footer,
        topicName: v.topicName,
        description: v.topicDescription,
        file: fileName,
        page: `${id}.${lang}.html`,
        size: buf.length,
        sha256: crypto.createHash("sha256").update(buf).digest("hex"),
      };
    }

    const record = {
      id,
      title,
      body: bodyText,
      footer,
      language: LANGS[sourceLang],
      supportedLanguages,
      sourceLanguage: sourceLang,
      autoTranslate,
      translationError,
      translations,
      channelId: channel ? channel.id : null,
      topicId,
      topicName,
      publisher,
      description: topicDescription,
      more: more || null,
      publishedAt: now,
      expireAt: now + lifetimeDays * 86400,
      size: defaultBuf.length,
      sha256: crypto.createHash("sha256").update(defaultBuf).digest("hex"),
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
