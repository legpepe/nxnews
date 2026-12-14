import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { decode } from "@msgpack/msgpack";
import { buildArticlePayload } from "../lib/msgpack.js";
import { loadChannels, iconBufferFromDataUrl } from "../lib/channels.js";

const webDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dataPath = path.join(webDir, "data", "articles.json");
const feedDir = path.join(webDir, "public", "feed");

const channels = loadChannels();
if (channels.length === 0) throw new Error("no channels; run seed-channels.mjs first");

const db = JSON.parse(fs.readFileSync(dataPath, "utf8"));

const legacy = db.articles.find((a) => Number(a.id) === 5);
if (!legacy) throw new Error("legacy article 5 not found");
const legacyBlobPath = path.join(feedDir, "5.msgpack");
const dec = decode(fs.readFileSync(legacyBlobPath));

const created = [];
for (const channel of channels) {
  const id = db.nextId;
  const now = Math.floor(Date.now() / 1000);
  const body =
    `Это тестовый пост канала «${channel.name}». ` +
    "Каналы создаются и редактируются в админке NXNews; каждый канал — отдельный топик " +
    "в штатном приложении «Новости».";
  const payload = buildArticlePayload({
    newsId: id,
    publishedAt: now,
    expireAt: now + 365 * 86400,
    language: "ru-RU",
    supportedLanguages: ["ru-RU"],
    title: channel.name,
    body,
    footer: "NXNews",
    topicId: channel.id,
    topicName: channel.name,
    publisher: "NXNews",
    description: channel.description || channel.name,
    icon: iconBufferFromDataUrl(channel.icon) || dec.topic_image,
    card: dec.list_image,
    hero: dec.body.main_image,
  });
  const buf = Buffer.from(payload);
  fs.writeFileSync(path.join(feedDir, `${id}.msgpack`), buf);
  const record = {
    id,
    title: channel.name,
    body,
    footer: "NXNews",
    language: "ru-RU",
    supportedLanguages: ["ru-RU"],
    channelId: channel.id,
    topicId: channel.id,
    topicName: channel.name,
    publisher: "NXNews",
    description: channel.description || channel.name,
    publishedAt: now,
    expireAt: now + 365 * 86400,
    size: buf.length,
    sha256: crypto.createHash("sha256").update(buf).digest("hex"),
    status: "published",
  };
  db.articles.push(record);
  db.nextId = id + 1;
  created.push(record);
  console.log(
    `created #${id} channel=${channel.id} size=${buf.length} topic_name=${JSON.stringify(
      decode(buf).topic_name
    )}`
  );
}

db.articles = db.articles.filter((a) => Number(a.id) !== 5);
fs.writeFileSync(dataPath, JSON.stringify(db, null, 2), "utf8");
fs.rmSync(legacyBlobPath, { force: true });
fs.rmSync(path.join(feedDir, "4.msgpack"), { force: true });
console.log(`removed legacy #5; nextId=${db.nextId}; articles=${db.articles.length}`);
