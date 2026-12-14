import { load } from "@/lib/store";

export const dynamic = "force-dynamic";

// Plain-text feed. Line 1 is the magic header. Each following line is:
//   <news_id>\t<size_bytes>\t<sha256_hex>
// The Switch side does NOT parse JSON; it only reads these lines and
// downloads /feed/<news_id>.msgpack for entries it does not have yet.
export async function GET() {
  const db = load();
  const now = Math.floor(Date.now() / 1000);
  const lines = ["NXNEWS1"];
  for (const a of db.articles) {
    if (a.status !== "published") continue;
    if (a.expireAt && a.expireAt < now) continue;
    const channel = a.channelId ? `\t${a.channelId}` : "";
    lines.push(`${a.id}\t${a.size}\t${a.sha256}${channel}`);
  }
  return new Response(lines.join("\n") + "\n", {
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}
