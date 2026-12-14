// Vercel serverless function: fetches a public ChatGPT share link and returns clean messages.
const UA = "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36";

function partsToText(content) {
  if (!content) return "";
  if (content.content_type === "code") return "```" + (content.language && content.language !== "unknown" ? content.language : "") + "\n" + (content.text || "") + "\n```";
  if (Array.isArray(content.parts)) return content.parts.map(p => (typeof p === "string" ? p : "")).join("\n").trim();
  return typeof content.text === "string" ? content.text.trim() : "";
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
    if (!r.ok) return res.status(502).json({ error: `ChatGPT replied with ${r.status}. The link may be private/deleted, or the request was blocked.` });
    const data = await r.json();
    const map = data.mapping || {};
    const chain = [];
    for (let id = data.current_node; id; id = map[id] && map[id].parent) chain.push(map[id]);
    const messages = chain.reverse().map(n => n && n.message).filter(Boolean)
      .filter(msg => ["user", "assistant"].includes(msg.author && msg.author.role) && !(msg.metadata && msg.metadata.is_visually_hidden_from_conversation))
      .map(msg => ({ role: msg.author.role, text: partsToText(msg.content) }))
      .filter(x => x.text);
    res.status(200).json({ title: data.title || "ChatGPT Notes", messages });
  } catch (e) {
    res.status(500).json({ error: "Could not fetch the chat: " + e.message });
  }
};
