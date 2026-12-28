require("dotenv").config();
const crypto = require("crypto");
const key = process.env.OPENCODE_API_KEY;
const uuid = crypto.randomUUID();
const tests = [
  ["lama (kk-xxx)", "kk-abc123-xyz"],
  ["uuid v4", uuid],
  ["uuid v4 (stabil sama)", uuid],
];
const model = "glm-5.3-flash";
(async () => {
  for (const [nama, sid] of tests) {
    const body = JSON.stringify({ model, messages: [{ role: "user", content: 'Balas JSON: {"a":1}' }], max_tokens: 8000, temperature: 0.6 });
    try {
      const r = await fetch("https://opencode.ai/zen/go/v1/chat/completions", {
        method: "POST",
        headers: { Authorization: "Bearer " + key, "Content-Type": "application/json", "x-opencode-session": sid },
        body,
      });
      const j = await r.json();
      const m = (j.choices && j.choices[0] && j.choices[0].message) || {};
      console.log(`[${nama}] status: ${r.status} | content len: ${(m.content || "").length}`);
      if (!m.content) console.log("  BODY:", JSON.stringify(j).slice(0, 250));
      else console.log("  content:", JSON.stringify(m.content.slice(0, 60)));
    } catch (e) {
      console.log(nama, "ERR:", e.message);
    }
  }
})();
