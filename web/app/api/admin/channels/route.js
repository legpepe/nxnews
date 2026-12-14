import { checkAuth, unauthorized } from "@/lib/auth";
import {
  loadChannels,
  saveChannels,
  slugify,
  makeChannelIcon,
  iconToDataUrl,
  iconBufferFromDataUrl,
  defaultIconFor,
} from "@/lib/channels";

export const dynamic = "force-dynamic";

export async function GET(req) {
  if (!checkAuth(req)) return unauthorized();
  return Response.json({ channels: loadChannels() });
}

export async function POST(req) {
  if (!checkAuth(req)) return unauthorized();

  let body;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "bad json" }, { status: 400 });
  }

  const name = typeof body.name === "string" ? body.name.trim() : "";
  if (!name) return Response.json({ error: "name required" }, { status: 400 });

  const channels = loadChannels();
  if (channels.length >= 64) {
    return Response.json({ error: "too many channels" }, { status: 400 });
  }

  let id =
    typeof body.id === "string" && body.id.trim()
      ? slugify(body.id)
      : slugify(name);
  if (channels.some((c) => c.id === id)) {
    let n = 2;
    while (channels.some((c) => c.id === `${id}_${n}`)) n++;
    id = `${id}_${n}`;
  }

  const provided = iconBufferFromDataUrl(body.iconBase64);
  const iconBuf = provided ? await makeChannelIcon(provided) : await defaultIconFor(id);

  const channel = {
    id,
    name: name.slice(0, 64),
    description:
      typeof body.description === "string"
        ? body.description.trim().slice(0, 200)
        : "",
    icon: iconToDataUrl(iconBuf),
    createdAt: Math.floor(Date.now() / 1000),
  };

  channels.push(channel);
  saveChannels(channels);
  return Response.json({ channel });
}
