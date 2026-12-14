import { checkAuth, unauthorized } from "@/lib/auth";
import {
  loadChannels,
  saveChannels,
  makeChannelIcon,
  iconToDataUrl,
  iconBufferFromDataUrl,
} from "@/lib/channels";

export const dynamic = "force-dynamic";

export async function PATCH(req, { params }) {
  if (!checkAuth(req)) return unauthorized();

  let body;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "bad json" }, { status: 400 });
  }

  const channels = loadChannels();
  const ch = channels.find((c) => c.id === params.id);
  if (!ch) return Response.json({ error: "not found" }, { status: 404 });

  if (typeof body.name === "string" && body.name.trim()) {
    ch.name = body.name.trim().slice(0, 64);
  }
  if (typeof body.description === "string") {
    ch.description = body.description.trim().slice(0, 200);
  }
  const provided = iconBufferFromDataUrl(body.iconBase64);
  if (provided) {
    ch.icon = iconToDataUrl(await makeChannelIcon(provided));
  }

  saveChannels(channels);
  return Response.json({ channel: ch });
}

export async function DELETE(req, { params }) {
  if (!checkAuth(req)) return unauthorized();

  const channels = loadChannels();
  const before = channels.length;
  const next = channels.filter((c) => c.id !== params.id);
  if (next.length !== before) saveChannels(next);
  return Response.json({ removed: before - next.length });
}
