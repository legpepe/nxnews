import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import sharp from "sharp";

const WEB_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DATA_DIR = path.join(WEB_DIR, "data");
const CHANNELS_PATH = path.join(DATA_DIR, "channels.json");

export const DEFAULT_CHANNELS = [
  { id: "photorezistor", name: "photorezistor", description: "Новости photorezistor" },
  { id: "nxnews", name: "NXNews", description: "Новости NXNews" },
  { id: "homebrew_ports", name: "Homebrew порты", description: "Порты домашних проектов" },
  { id: "new_games", name: "Новые игры", description: "Анонсы и релизы новых игр" },
];

const PALETTE = [
  "#2f6bff",
  "#10b981",
  "#f59e0b",
  "#ef4444",
  "#8b5cf6",
  "#06b6d4",
  "#ec4899",
  "#84cc16",
];

export function slugify(s) {
  const base = String(s || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 48);
  return base || "channel";
}

export function loadChannels() {
  try {
    const raw = fs.readFileSync(CHANNELS_PATH, "utf8");
    const arr = JSON.parse(raw);
    if (Array.isArray(arr)) return arr;
  } catch {
    // ignore
  }
  return [];
}

export function saveChannels(channels) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = CHANNELS_PATH + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(channels, null, 2), "utf8");
  fs.renameSync(tmp, CHANNELS_PATH);
}

export function iconBufferFromDataUrl(dataUrl) {
  if (typeof dataUrl !== "string") return null;
  const m = /^data:image\/[a-z0-9.+-]+;base64,(.*)$/i.exec(dataUrl.trim());
  if (!m) return null;
  try {
    const buf = Buffer.from(m[1], "base64");
    return buf.length ? buf : null;
  } catch {
    return null;
  }
}

export function iconToDataUrl(buf) {
  return "data:image/jpeg;base64," + Buffer.from(buf).toString("base64");
}

export function colorFor(id) {
  let h = 0;
  for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return PALETTE[h % PALETTE.length];
}

async function toIconJpeg(input) {
  return sharp(input)
    .resize(70, 70, { fit: "cover", position: "centre", kernel: "lanczos3" })
    .toColourspace("srgb")
    .jpeg({
      quality: 85,
      chromaSubsampling: "4:4:4",
      mozjpeg: false,
      progressive: false,
    })
    .toBuffer();
}

export async function makeChannelIcon(input) {
  return toIconJpeg(input);
}

export async function makeColorIcon(hex) {
  const buf = await sharp({
    create: { width: 70, height: 70, channels: 3, background: hex },
  })
    .jpeg({ quality: 85, chromaSubsampling: "4:4:4" })
    .toBuffer();
  return buf;
}

export async function defaultIconFor(id) {
  return makeColorIcon(colorFor(id));
}
