import {
  DEFAULT_CHANNELS,
  saveChannels,
  makeColorIcon,
  iconToDataUrl,
  colorFor,
} from "../lib/channels.js";

const now = Math.floor(Date.now() / 1000);
const channels = [];
for (const c of DEFAULT_CHANNELS) {
  const buf = await makeColorIcon(colorFor(c.id));
  channels.push({
    id: c.id,
    name: c.name,
    description: c.description,
    icon: iconToDataUrl(buf),
    createdAt: now,
  });
}
saveChannels(channels);
for (const c of channels) {
  console.log(`${c.id}\t${c.name}\t${c.description}\ticon=${c.icon.length}b64`);
}
