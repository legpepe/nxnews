"use client";

import { useEffect, useState } from "react";

const field = {
  width: "100%",
  padding: "8px 10px",
  borderRadius: 8,
  border: "1px solid #2b3a55",
  background: "#0f1a2e",
  color: "#e6edf7",
  marginTop: 4,
  boxSizing: "border-box",
};
const label = { display: "block", marginTop: 12, fontSize: 13, color: "#9fb3d1" };
const btn = {
  marginTop: 16,
  padding: "10px 16px",
  borderRadius: 8,
  border: 0,
  background: "#2f6bff",
  color: "#fff",
  fontWeight: 600,
  cursor: "pointer",
};
const btnGhost = {
  marginTop: 16,
  marginLeft: 8,
  padding: "10px 16px",
  borderRadius: 8,
  border: "1px solid #2b3a55",
  background: "transparent",
  color: "#e6edf7",
  cursor: "pointer",
};
const btnSmall = {
  padding: "6px 10px",
  borderRadius: 8,
  border: "1px solid #2b3a55",
  background: "#0f1a2e",
  color: "#e6edf7",
  cursor: "pointer",
  fontSize: 12,
};
const panel = {
  background: "#101b30",
  border: "1px solid #22314b",
  borderRadius: 12,
  padding: 16,
  marginTop: 20,
};

export default function Home() {
  const [pw, setPw] = useState("");
  const [articles, setArticles] = useState([]);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [origin, setOrigin] = useState("");

  const [channels, setChannels] = useState([]);
  const [channelId, setChannelId] = useState("");
  const [chForm, setChForm] = useState({ id: "", name: "", description: "" });
  const [chIcon, setChIcon] = useState("");
  const [chEditId, setChEditId] = useState(null);
  const [chMsg, setChMsg] = useState("");

  const [gh, setGh] = useState({
    token: "",
    owner: "legpepe",
    repo: "nxnews",
    branch: "main",
  });
  const [ghMsg, setGhMsg] = useState("");
  const [autoPush, setAutoPush] = useState(false);

  const [form, setForm] = useState({
    title: "",
    body: "",
    footer: "",
    publisher: "NXNews",
    language: "ru-RU",
    autoTranslate: true,
    lifetimeDays: 7,
    linkType: "none",
    linkUrl: "",
    linkQuery: "",
    linkTitleIds: "",
  });
  const [imageData, setImageData] = useState("");

  useEffect(() => {
    setOrigin(window.location.origin);
    const saved = localStorage.getItem("nxnews_pw") || "";
    if (saved) {
      setPw(saved);
      refresh(saved);
      loadChannels(saved);
    }
    try {
      const g = localStorage.getItem("nxnews_github");
      if (g) {
        const parsed = JSON.parse(g);
        setGh((prev) => ({ ...prev, ...parsed }));
      }
    } catch {
      // ignore
    }
    setAutoPush(localStorage.getItem("nxnews_autopush") === "1");
  }, []);

  useEffect(() => {
    if (channels.length === 0) return;
    if (!channels.some((c) => c.id === channelId)) {
      setChannelId(channels[0].id);
    }
  }, [channels, channelId]);

  function set(k, v) {
    setForm((f) => ({ ...f, [k]: v }));
  }

  async function refresh(password = pw) {
    try {
      const r = await fetch("/api/admin/articles", {
        headers: { authorization: `Bearer ${password}` },
        cache: "no-store",
      });
      if (r.status === 401) {
        setMsg("Wrong password");
        return;
      }
      const j = await r.json();
      setArticles(j.articles || []);
    } catch {
      setMsg("Failed to load list");
    }
  }

  async function loadChannels(password = pw) {
    try {
      const r = await fetch("/api/admin/channels", {
        headers: { authorization: `Bearer ${password}` },
        cache: "no-store",
      });
      if (!r.ok) return;
      const j = await r.json();
      setChannels(j.channels || []);
    } catch {
      // ignore
    }
  }

  function onFile(e) {
    const file = e.target.files?.[0];
    if (!file) {
      setImageData("");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setImageData(String(reader.result));
    reader.readAsDataURL(file);
  }

  function onChannelFile(e) {
    const file = e.target.files?.[0];
    if (!file) {
      setChIcon("");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setChIcon(String(reader.result));
    reader.readAsDataURL(file);
  }

  async function publish() {
    if (!channelId) {
      setMsg("Сначала выбери канал");
      return;
    }
    setBusy(true);
    setMsg("Encoding...");
    localStorage.setItem("nxnews_pw", pw);
    try {
      const r = await fetch("/api/admin/articles", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${pw}`,
        },
        body: JSON.stringify({ ...form, channelId, imageBase64: imageData }),
      });
      const j = await r.json();
      if (!r.ok) {
        setMsg(`Error: ${j.error || r.status} ${j.detail || ""}`);
      } else {
        const langs = Object.keys(j.translations || {}).join("/");
        const warn = j.translationError
          ? ` · перевод не удался: ${j.translationError}`
          : "";
        setMsg(
          `Published #${j.id} (${j.size} bytes) → ${j.topicName || ""}${
            langs ? ` [${langs}]` : ""
          }${warn}`
        );
        setForm((f) => ({
          ...f,
          title: "",
          body: "",
          linkType: "none",
          linkUrl: "",
          linkQuery: "",
          linkTitleIds: "",
        }));
        setImageData("");
        await refresh();
        if (autoPush && gh.token.trim()) await pushGithub(true);
      }
    } catch (e) {
      setMsg("Publish failed: " + e);
    }
    setBusy(false);
  }

  async function remove(id) {
    setBusy(true);
    try {
      await fetch(`/api/admin/articles/${id}`, {
        method: "DELETE",
        headers: { authorization: `Bearer ${pw}` },
      });
      await refresh();
    } catch {
      // ignore
    }
    setBusy(false);
  }

  async function saveChannel() {
    const name = chForm.name.trim();
    if (!name) {
      setChMsg("Укажи название канала");
      return;
    }
    setBusy(true);
    setChMsg("Сохранение...");
    localStorage.setItem("nxnews_pw", pw);
    try {
      const isEdit = !!chEditId;
      const url = isEdit
        ? `/api/admin/channels/${encodeURIComponent(chEditId)}`
        : "/api/admin/channels";
      const r = await fetch(url, {
        method: isEdit ? "PATCH" : "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${pw}`,
        },
        body: JSON.stringify({
          name,
          id: chForm.id,
          description: chForm.description,
          iconBase64: chIcon,
        }),
      });
      const j = await r.json();
      if (!r.ok) {
        setChMsg(`Error: ${j.error || r.status}`);
      } else {
        setChMsg(
          isEdit ? `Канал «${j.channel.name}» обновлён` : `Канал «${j.channel.name}» создан`
        );
        setChForm({ id: "", name: "", description: "" });
        setChIcon("");
        setChEditId(null);
        await loadChannels();
        if (autoPush && gh.token.trim()) await pushGithub(true);
      }
    } catch (e) {
      setChMsg("Ошибка: " + e);
    }
    setBusy(false);
  }

  function editChannel(ch) {
    setChEditId(ch.id);
    setChForm({ id: ch.id, name: ch.name, description: ch.description || "" });
    setChIcon("");
    setChMsg("");
  }

  function cancelChannelEdit() {
    setChEditId(null);
    setChForm({ id: "", name: "", description: "" });
    setChIcon("");
    setChMsg("");
  }

  async function deleteChannel(id) {
    if (!window.confirm(`Удалить канал «${id}»? Статьи останутся в ленте.`)) return;
    setBusy(true);
    try {
      await fetch(`/api/admin/channels/${encodeURIComponent(id)}`, {
        method: "DELETE",
        headers: { authorization: `Bearer ${pw}` },
      });
      await loadChannels();
      setChMsg("Канал удалён");
      if (autoPush && gh.token.trim()) await pushGithub(true);
    } catch {
      // ignore
    }
    setBusy(false);
  }

  function saveGh() {
    localStorage.setItem("nxnews_github", JSON.stringify(gh));
    setGhMsg("Настройки GitHub сохранены в браузере");
  }

  function setAuto(v) {
    setAutoPush(v);
    localStorage.setItem("nxnews_autopush", v ? "1" : "0");
  }

  async function pushGithub(silent = false) {
    if (!gh.token.trim()) {
      setGhMsg("Вставь GitHub token");
      return false;
    }
    setBusy(true);
    if (!silent) setGhMsg("Отправка на GitHub...");
    localStorage.setItem("nxnews_github", JSON.stringify(gh));
    try {
      const r = await fetch("/api/admin/github/publish", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${pw}`,
        },
        body: JSON.stringify(gh),
      });
      const j = await r.json();
      if (!r.ok) {
        setGhMsg(`Ошибка: ${j.error || r.status} ${j.detail || ""}`);
        return false;
      }
      const n = (j.uploaded || []).length;
      setGhMsg(
        n
          ? `Отправлено файлов: ${n}. Actions обновит Pages через ~1 мин.`
          : "Нечего обновлять — всё уже в репо."
      );
      return true;
    } catch (e) {
      setGhMsg("Ошибка: " + e);
      return false;
    } finally {
      setBusy(false);
    }
  }

  const channelName = (id) => {
    const c = channels.find((x) => x.id === id);
    return c ? c.name : id;
  };

  return (
    <main style={{ maxWidth: 820, margin: "0 auto", padding: "24px 16px 64px" }}>
      <h1 style={{ marginBottom: 0 }}>NXNews Admin</h1>
      <p style={{ color: "#8aa0c0", marginTop: 6 }}>
        Publish local news to a modded Nintendo Switch (News applet).
      </p>

      <div style={panel}>
        <label style={{ ...label, marginTop: 0 }}>Admin password</label>
        <input
          style={field}
          type="password"
          value={pw}
          onChange={(e) => setPw(e.target.value)}
          placeholder="NXNEWS_PASSWORD"
        />
        <button
          style={btn}
          onClick={() => {
            localStorage.setItem("nxnews_pw", pw);
            refresh();
            loadChannels();
          }}
          disabled={busy}
        >
          Load / refresh
        </button>

        {origin && (
          <div style={{ marginTop: 14, fontSize: 13, color: "#8aa0c0" }}>
            Console config server URL: <code>{origin}</code>
            <br />
            Feed: <code>{origin}/api/feed</code>
          </div>
        )}
        {msg && (
          <div style={{ marginTop: 12, color: "#9ad0a0", fontSize: 14 }}>{msg}</div>
        )}
      </div>

      <div style={panel}>
        <h2 style={{ marginTop: 0 }}>GitHub / Pages</h2>
        <p style={{ color: "#8aa0c0", fontSize: 13, marginTop: 0 }}>
          Отправляет articles.json, channels.json и блобы прямо в репозиторий
          (GitHub API, git не нужен). Нужен fine-grained token с правом
          Contents: Read and write на этот репозиторий. Токен хранится только в
          этом браузере.
        </p>
        <label style={label}>GitHub token</label>
        <input
          style={field}
          type="password"
          value={gh.token}
          onChange={(e) => setGh({ ...gh, token: e.target.value })}
          placeholder="github_pat_..."
        />
        <div style={{ display: "flex", gap: 12 }}>
          <div style={{ flex: 1 }}>
            <label style={label}>Owner</label>
            <input
              style={field}
              value={gh.owner}
              onChange={(e) => setGh({ ...gh, owner: e.target.value })}
            />
          </div>
          <div style={{ flex: 1 }}>
            <label style={label}>Repo</label>
            <input
              style={field}
              value={gh.repo}
              onChange={(e) => setGh({ ...gh, repo: e.target.value })}
            />
          </div>
          <div style={{ flex: 1 }}>
            <label style={label}>Branch</label>
            <input
              style={field}
              value={gh.branch}
              onChange={(e) => setGh({ ...gh, branch: e.target.value })}
            />
          </div>
        </div>
        <label
          style={{
            ...label,
            display: "flex",
            alignItems: "center",
            gap: 8,
            cursor: "pointer",
          }}
        >
          <input
            type="checkbox"
            checked={autoPush}
            onChange={(e) => setAuto(e.target.checked)}
          />
          Автоматически отправлять после Publish / изменения каналов
        </label>
        <button
          style={btn}
          onClick={() => {
            saveGh();
            pushGithub();
          }}
          disabled={busy}
        >
          Сохранить и отправить
        </button>
        <button style={btnGhost} onClick={saveGh} disabled={busy}>
          Только сохранить
        </button>
        {ghMsg && (
          <div style={{ marginTop: 12, color: "#9ad0a0", fontSize: 14 }}>
            {ghMsg}
          </div>
        )}
      </div>

      <div style={panel}>
        <h2 style={{ marginTop: 0 }}>Channels / Каналы ({channels.length})</h2>
        <p style={{ color: "#8aa0c0", fontSize: 13, marginTop: 0 }}>
          Канал = топик в штатном приложении «Новости». У него свои имя, описание и иконка 70×70.
        </p>

        {channels.map((c) => (
          <div
            key={c.id}
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: 12,
              padding: "10px 0",
              borderTop: "1px solid #1d2a42",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              {c.icon && (
                <img
                  src={c.icon}
                  alt=""
                  width={40}
                  height={40}
                  style={{ borderRadius: 8, objectFit: "cover" }}
                />
              )}
              <div>
                <div style={{ fontWeight: 600 }}>{c.name}</div>
                <div style={{ fontSize: 12, color: "#8aa0c0" }}>
                  id: <code>{c.id}</code>
                  {c.description ? ` · ${c.description}` : ""}
                </div>
              </div>
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <button style={btnSmall} onClick={() => editChannel(c)} disabled={busy}>
                Edit
              </button>
              <button
                onClick={() => deleteChannel(c.id)}
                disabled={busy}
                style={{
                  ...btnSmall,
                  border: "1px solid #5a2b2b",
                  background: "#2a1414",
                  color: "#ff9a9a",
                }}
              >
                Delete
              </button>
            </div>
          </div>
        ))}

        <h3 style={{ marginBottom: 0 }}>
          {chEditId ? `Редактировать «${chEditId}»` : "Новый канал"}
        </h3>
        <label style={label}>Название (видно в «Новостях»)</label>
        <input
          style={field}
          value={chForm.name}
          onChange={(e) => setChForm((f) => ({ ...f, name: e.target.value }))}
        />
        <label style={label}>ID канала (латиница/цифры; пусто = из названия)</label>
        <input
          style={field}
          value={chForm.id}
          disabled={!!chEditId}
          onChange={(e) => setChForm((f) => ({ ...f, id: e.target.value }))}
        />
        <label style={label}>Описание</label>
        <input
          style={field}
          value={chForm.description}
          onChange={(e) =>
            setChForm((f) => ({ ...f, description: e.target.value }))
          }
        />
        <label style={label}>Иконка канала (необязательно; квадратная)</label>
        <input style={field} type="file" accept="image/*" onChange={onChannelFile} />
        <button style={btn} onClick={saveChannel} disabled={busy}>
          {chEditId ? "Сохранить канал" : "Создать канал"}
        </button>
        {chEditId && (
          <button style={btnGhost} onClick={cancelChannelEdit} disabled={busy}>
            Отмена
          </button>
        )}
        {chMsg && (
          <div style={{ marginTop: 12, color: "#9ad0a0", fontSize: 14 }}>{chMsg}</div>
        )}
      </div>

      <div style={panel}>
        <h2 style={{ marginTop: 0 }}>New article</h2>

        <label style={label}>Канал</label>
        <select
          style={field}
          value={channelId}
          onChange={(e) => setChannelId(e.target.value)}
        >
          {channels.length === 0 && <option value="">— нет каналов —</option>}
          {channels.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} ({c.id})
            </option>
          ))}
        </select>

        <label style={label}>Title / subject</label>
        <input
          style={field}
          value={form.title}
          onChange={(e) => set("title", e.target.value)}
        />

        <label style={label}>Body text</label>
        <textarea
          style={{ ...field, height: 120 }}
          value={form.body}
          onChange={(e) => set("body", e.target.value)}
        />

        <div style={{ display: "flex", gap: 12 }}>
          <div style={{ flex: 1 }}>
            <label style={label}>Publisher</label>
            <input
              style={field}
              value={form.publisher}
              onChange={(e) => set("publisher", e.target.value)}
            />
          </div>
          <div style={{ flex: 1 }}>
            <label style={label}>Footer</label>
            <input
              style={field}
              value={form.footer}
              onChange={(e) => set("footer", e.target.value)}
            />
          </div>
        </div>

        <div style={{ display: "flex", gap: 12 }}>
          <div style={{ flex: 1 }}>
            <label style={label}>Language (source)</label>
            <select
              style={field}
              value={form.language}
              onChange={(e) => set("language", e.target.value)}
            >
              <option value="ru-RU">Русский (ru-RU)</option>
              <option value="en-US">English (en-US)</option>
            </select>
            <label
              style={{
                display: "flex",
                gap: 8,
                alignItems: "center",
                marginTop: 8,
                fontSize: 14,
              }}
            >
              <input
                type="checkbox"
                checked={form.autoTranslate !== false}
                onChange={(e) => set("autoTranslate", e.target.checked)}
              />
              Автоперевод RU↔EN (консоль возьмёт свой язык)
            </label>
          </div>
          <div style={{ flex: 1 }}>
            <label style={label}>Lifetime (days)</label>
            <input
              style={field}
              type="number"
              min={1}
              value={form.lifetimeDays}
              onChange={(e) => set("lifetimeDays", e.target.value)}
            />
          </div>
        </div>

        <label style={label}>Кнопка «Ещё» в статье</label>
        <select
          style={field}
          value={form.linkType}
          onChange={(e) => set("linkType", e.target.value)}
        >
          <option value="none">Нет</option>
          <option value="browser">Открыть сайт (браузер)</option>
          <option value="shop">Открыть страницу в eShop</option>
          <option value="game">Запустить игру</option>
        </select>

        {form.linkType === "browser" && (
          <>
            <label style={label}>URL (пусто = страница на GitHub Pages)</label>
            <input
              style={field}
              placeholder="https://legpepe.github.io/nxnews/news/…"
              value={form.linkUrl}
              onChange={(e) => set("linkUrl", e.target.value)}
            />
          </>
        )}

        {form.linkType === "shop" && (
          <>
            <label style={label}>eShop query (например dst_nsuid=…)</label>
            <input
              style={field}
              value={form.linkQuery}
              onChange={(e) => set("linkQuery", e.target.value)}
            />
            <label style={label}>Title IDs (необязательно, через запятую)</label>
            <input
              style={field}
              value={form.linkTitleIds}
              onChange={(e) => set("linkTitleIds", e.target.value)}
            />
          </>
        )}

        {form.linkType === "game" && (
          <>
            <label style={label}>Title IDs (1–5, по 16 hex, через запятую)</label>
            <input
              style={field}
              value={form.linkTitleIds}
              onChange={(e) => set("linkTitleIds", e.target.value)}
            />
          </>
        )}

        <label style={label}>Image (optional, square works best)</label>
        <input style={field} type="file" accept="image/*" onChange={onFile} />

        <button style={btn} onClick={publish} disabled={busy}>
          {busy ? "Working..." : "Publish"}
        </button>
      </div>

      <div style={panel}>
        <h2 style={{ marginTop: 0 }}>Articles ({articles.length})</h2>
        {articles.length === 0 && (
          <p style={{ color: "#8aa0c0" }}>No articles yet.</p>
        )}
        {articles.map((a) => (
          <div
            key={a.id}
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: 12,
              padding: "10px 0",
              borderTop: "1px solid #1d2a42",
            }}
          >
            <div>
              <div style={{ fontWeight: 600 }}>
                #{a.id} {a.title}
              </div>
              <div style={{ fontSize: 12, color: "#8aa0c0" }}>
                {a.channelId ? `${channelName(a.channelId)} · ` : ""}
                {a.size} bytes · expires{" "}
                {new Date(a.expireAt * 1000).toLocaleString()}
              </div>
            </div>
            <button
              onClick={() => remove(a.id)}
              disabled={busy}
              style={{
                padding: "6px 12px",
                borderRadius: 8,
                border: "1px solid #5a2b2b",
                background: "#2a1414",
                color: "#ff9a9a",
                cursor: "pointer",
              }}
            >
              Remove
            </button>
          </div>
        ))}
      </div>
    </main>
  );
}
