const UA = "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36";

const clean = t => String(t)
  .replace(/\ue200[^\ue201]*\ue201/g, "")
  .replace(/[\ue000-\uf8ff]/g, "")
  .replace(/\r\n/g, "\n")
  .replace(/\n{4,}/g, "\n\n\n")
  .trim();

const lang = m => (m && m.language && m.language !== "unknown" ? m.language : "");

function textOf(msg) {
  const c = msg.content;
  if (!c) return "";
  const type = c.content_type;
  if (type === "text" || type === "multimodal_text") {
    if (!Array.isArray(c.parts)) return typeof c.text === "string" ? clean(c.text) : "";
    return clean(
      c.parts
        .map(p => {
          if (typeof p === "string") return p;
          if (p && typeof p.text === "string") return p.text;
          return "";
        })
        .filter(Boolean)
        .join("\n")
    );
  }
  if (type === "code" && typeof c.text === "string" && msg.author?.role === "assistant" && (msg.recipient === "all" || !msg.recipient)) {
    return "```" + lang(c) + "\n" + c.text.replace(/\n+$/, "") + "\n```";
  }
  return "";
}

function walk(data) {
  const map = data.mapping || {};
  let nodes = [];
  if (data.current_node && map[data.current_node]) {
    const seen = new Set();
    for (let id = data.current_node; id && map[id] && !seen.has(id); id = map[id].parent) {
      seen.add(id);
      nodes.push(map[id]);
    }
    nodes.reverse();
  }
  const all = Object.values(map).filter(n => n && n.message);
  if (nodes.filter(n => n.message).length < 2 && all.length) {
    nodes = all.sort((a, b) => (a.message.create_time || 0) - (b.message.create_time || 0));
  }
  const out = [];
  for (const n of nodes) {
    const msg = n && n.message;
    if (!msg) continue;
    const role = msg.author && msg.author.role;
    if (!["user", "assistant"].includes(role)) continue;
    if (msg.metadata && msg.metadata.is_visually_hidden_from_conversation) continue;
    if (role === "assistant" && msg.recipient && msg.recipient !== "all") continue;
    const text = textOf(msg);
    if (!text) continue;
    const last = out[out.length - 1];
    if (last && last.role === role && role === "assistant") last.text += "\n\n" + text;
    else out.push({ role, text });
  }
  return out;
}

async function getJson(id) {
  const hosts = ["https://chatgpt.com", "https://chat.openai.com"];
  let lastStatus = 0;
  for (const host of hosts) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const r = await fetch(`${host}/backend-api/share/${id}`, {
          headers: {
            "user-agent": UA,
            accept: "application/json",
            "accept-language": "en-US,en;q=0.9",
            referer: `${host}/share/${id}`,
          },
        });
        lastStatus = r.status;
        if (r.ok) return { data: await r.json() };
        if (r.status === 404) return { status: 404 };
      } catch (e) {
        lastStatus = 0;
      }
      await new Promise(res => setTimeout(res, 400));
    }
  }
  return { status: lastStatus };
}

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const url = (req.query && req.query.url) || "";
  const m = url.match(/(?:chatgpt\.com|chat\.openai\.com)\/share\/(?:e\/)?([0-9a-f-]{36})/i);
  if (!m) return res.status(400).json({ error: "Not a valid ChatGPT share link." });
  try {
    const { data, status } = await getJson(m[1]);
    if (!data) {
      const why = status === 404 ? "The link is deleted or private." :
        status === 403 || status === 429 ? "ChatGPT blocked the request (try again in a minute)." :
        `ChatGPT replied with ${status || "no response"}.`;
      return res.status(502).json({ error: why });
    }
    const messages = walk(data);
    if (!messages.length) return res.status(422).json({ error: "Chat opened, but no readable messages were found." });
    res.status(200).json({ title: data.title || "ChatGPT Notes", messages, count: messages.length });
  } catch (e) {
    res.status(500).json({ error: "Could not fetch the chat: " + e.message });
  }
};
