// Machine translation for article variants (RU <-> EN).
// Uses the public Google "gtx" endpoint (no API key). If it fails the caller
// can still save the source language only; the console falls back to it.

const ENDPOINT = "https://translate.googleapis.com/translate_a/single";

export const LANGS = { ru: "ru-RU", en: "en-US" };

export function langKey(value) {
  const s = String(value || "").toLowerCase();
  return s.startsWith("ru") ? "ru" : "en";
}

export function otherLang(key) {
  return key === "ru" ? "en" : "ru";
}

function splitByLength(text, max) {
  const out = [];
  let rest = String(text);
  while (rest.length > max) {
    let cut = rest.lastIndexOf(" ", max);
    if (cut < max / 2) cut = max;
    out.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest.length > 0) out.push(rest);
  return out;
}

async function translateChunk(chunk, from, to) {
  const url =
    `${ENDPOINT}?client=gtx&sl=${encodeURIComponent(from)}` +
    `&tl=${encodeURIComponent(to)}&dt=t&q=${encodeURIComponent(chunk)}`;

  let lastError;
  for (let attempt = 0; attempt < 2; attempt++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 20000);
    try {
      const res = await fetch(url, {
        signal: ctrl.signal,
        headers: { "user-agent": "Mozilla/5.0 (NXNews)" },
      });
      if (!res.ok) throw new Error(`translate http ${res.status}`);
      const data = await res.json();
      const segments = Array.isArray(data && data[0]) ? data[0] : [];
      const text = segments
        .map((seg) => (Array.isArray(seg) ? seg[0] || "" : ""))
        .join("");
      if (!text) throw new Error("translate empty response");
      return text;
    } catch (err) {
      lastError = err;
      if (attempt === 0) await new Promise((r) => setTimeout(r, 800));
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastError || new Error("translate failed");
}

export async function translateText(text, from, to) {
  const src = String(text || "");
  if (!src.trim()) return src;

  const paragraphs = src.split(/\r?\n\s*\r?\n/);
  const result = [];
  for (const paragraph of paragraphs) {
    if (!paragraph.trim()) {
      result.push("");
      continue;
    }
    const pieces = splitByLength(paragraph.replace(/\r?\n/g, " "), 1500);
    const translated = [];
    for (const piece of pieces) {
      translated.push(await translateChunk(piece, from, to));
    }
    result.push(translated.join(" "));
  }
  return result.join("\n\n");
}
