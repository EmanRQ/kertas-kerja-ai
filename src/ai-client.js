// Panggilan ke OpenCode Go gateway (OpenAI-compatible).
// [DIKONGSI] digunakan oleh modul HEP dan KRISA.
const { SYSTEM_PROMPT, buildUserPrompt } = require("./hep/prompt");

const BASE_URL = process.env.OPENCODE_BASE_URL || "https://opencode.ai/zen/go/v1";
const DEFAULT_MODEL = process.env.OPENCODE_MODEL || "glm-5.3-flash";
const SESSION_ID = `kk-${Math.random().toString(36).slice(2)}-${Date.now().toString(36)}`;

async function chat(system, user, apiKey, model, maxTokens, timeoutMs) {
  const res = await fetch(`${BASE_URL}/chat/completions`, {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "x-opencode-session": SESSION_ID,
    },
    signal: timeoutMs ? AbortSignal.timeout(timeoutMs) : undefined,
    body: JSON.stringify({
      model: model || DEFAULT_MODEL,
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
      max_tokens: maxTokens || 16000, // model reasoning habiskan budget rendah — 16k selamat
      temperature: 0.6,
      stream: true, // streaming: header sampai segera — elak undici headersTimeout 5 minit
    }),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`AI API error ${res.status}: ${text.slice(0, 300)}`);
  }

  // kumpul balasan SSE (OpenAI-compatible + Ollama /v1)
  let content = "";
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    const lines = buf.split("\n");
    buf = lines.pop();
    for (const line of lines) {
      const s = line.trim();
      if (!s.startsWith("data:")) continue;
      const payload = s.slice(5).trim();
      if (payload === "[DONE]") continue;
      try {
        const j = JSON.parse(payload);
        content += j.choices?.[0]?.delta?.content || "";
      } catch {}
    }
  }
  if (!content) throw new Error("AI tiada balasan");
  return content;
}

async function callAI(form, apiKey, saranan, modelOverride) {
  const model = modelOverride || form.model || DEFAULT_MODEL;
  const content = await chat(SYSTEM_PROMPT, buildUserPrompt(form, saranan), apiKey, model);
  return { content, model };
}

// Ekstrak objek JSON daripada balasan model (tahan code fence / teks luar).
function parseKertasKerja(text) {
  let t = text.trim();
  t = t.replace(/```json/gi, "```").replace(/```/g, "").trim();
  const first = t.indexOf("{");
  const last = t.lastIndexOf("}");
  if (first === -1 || last === -1 || last <= first) throw new Error("Balasan AI bukan JSON");
  return JSON.parse(t.slice(first, last + 1));
}

module.exports = { callAI, chat, parseKertasKerja, DEFAULT_MODEL };
