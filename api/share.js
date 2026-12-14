const UA = "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36";

const clean = t => t
  .replace(/\ue200[^\ue201]*\ue201/g, "")
  .replace(/[\ue000-\uf8ff]/g, "")
  .replace(/\n{3,}/g, "\n\n")
  .trim();

function textOf(msg) {
  const c = msg.content;
  if (!c || !["text", "multimodal_text"].includes(c.content_type)) return "";
  if (!Array.isArray(c.parts)) return "";
  return clean(c.parts.map(p => (typeof p === "string" ? p : "")).join("\n"));
}

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const url = (req.query && req.query.url) || "";
  const m = url.match(/(?:chatgpt\.com|chat\.openai\.com)\/share\/(?:e\/)?([0-9a-f-]{36})/i);
  if (!m) return res.status(400).json({ error: "Not a valid ChatGPT share link." });
  try {
    const r = await fetch(`https://chatgpt.com/backend-api/share/${m[1]}`, {
      headers: { "user-agent": UA, accept: "application/json", referer: `https://chatgpt.com/share/${m[1]}` },
    });
    if (!r.ok) return res.status(502).json({ error: `ChatGPT replied with ${r.status}. The link may be private/deleted, or blocked.` });
    const data = await r.json();
    const map = data.mapping || {};
    const chain = [];
    for (let id = data.current_node; id; id = map[id] && map[id].parent) chain.push(map[id]);
    const messages = chain.reverse().map(n => n && n.message).filter(Boolean)
      .filter(msg => {
        const role = msg.author && msg.author.role;
        if (!["user", "assistant"].includes(role)) return false;
        if (msg.metadata && msg.metadata.is_visually_hidden_from_conversation) return false;
        if (role === "assistant" && msg.recipient && msg.recipient !== "all") return false;
        return true;
      })
      .map(msg => ({ role: msg.author.role, text: textOf(msg) }))
      .filter(x => x.text);
    res.status(200).json({ title: data.title || "ChatGPT Notes", messages });
  } catch (e) {
    res.status(500).json({ error: "Could not fetch the chat: " + e.message });
  }
};
