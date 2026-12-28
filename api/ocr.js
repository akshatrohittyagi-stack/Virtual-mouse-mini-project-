// api/ocr.js : photo/page image -> text
// Env variables: ANTHROPIC_API_KEY, OCR_PASSCODE
const PROMPT = `Transcribe all text in this image exactly as written, including handwriting.
Keep the same language, spelling, numbering and line breaks. Do not correct, translate, summarise or add anything.
Use Markdown headings, lists and tables only where the page clearly has them. Do not wrap the answer in code fences.
Write [unclear] for a word you cannot read. If there is no text, reply with nothing.`;

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST' });
  const { ANTHROPIC_API_KEY, OCR_PASSCODE } = process.env;
  if (!ANTHROPIC_API_KEY || !OCR_PASSCODE) return res.status(500).json({ error: 'Server keys are not set' });
  if (req.headers['x-pass'] !== OCR_PASSCODE) return res.status(401).json({ error: 'Wrong passcode' });
  const image = req.body && req.body.image;
  if (typeof image !== 'string' || !image) return res.status(400).json({ error: 'No image' });

  try {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01'
      },
      body: JSON.stringify({
        model: 'claude-sonnet-5-6',
        max_tokens: 8000,
        messages: [{
          role: 'user',
          content: [
            { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: image } },
            { type: 'text', text: PROMPT }
          ]
        }]
      })
    });
    const d = await r.json();
    if (!r.ok) return res.status(502).json({ error: (d.error && d.error.message) || 'AI request failed' });
    const text = d.content.filter(c => c.type === 'text').map(c => c.text).join('\n');
    return res.status(200).json({ text });
  } catch (e) {
    return res.status(500).json({ error: 'Could not reach the AI service' });
  }
};

module.exports.config = { maxDuration: 60 };
