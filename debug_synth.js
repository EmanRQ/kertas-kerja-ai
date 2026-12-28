require("dotenv").config();
const fs = require("fs");
const path = require("path");
const key = process.env.OPENCODE_API_KEY;

const gen = fs.readFileSync(path.join(__dirname, "gen_synthetic.js"), "utf-8");
const SYS_RUNTIME = gen.match(/const SYS_RUNTIME = `([\s\S]*?)`;/)[1];

const inp = {
  namaProgram: "BENGKEL KEMAHIRAN KOMUNIKASI TEST 2026", kelab: "Kelab/Persatuan HAC UiTM Cawangan Pahang",
  kampus: "Raub", tarikh: "10-11 Mac 2026", tarikhMasa: "8:00 pagi - 5:00 petang", tempat: "Dewan Titiwangsa",
  bilanganPeserta: "150", tujuan: "Bengkel Kemahiran", sasaran: "Pelajar UiTM Cawangan Pahang",
  pengarahProgram: "", penasihatProgram: "", bajet: "yuran RM10 x 150, makan RM8 x 150",
  nota: "Program 2 hari. Bengkel Kemahiran.", hari: 2, peserta: 150, yuran: 10,
};
const user = `MAKLUMAT PROGRAM (daripada pelajar):\n${JSON.stringify(inp, null, 2)}\n\nHasilkan JSON kertas kerja penuh. KETAATI struktur templat DEM 2026 — semua medan wajib, tiada medan luar skema.`;

const variants = [
  ["mt8000 temp0.6", { model: "glm-5.3-flash", max_tokens: 8000, temperature: 0.6 }],
  ["mt4000 temp0.6", { model: "glm-5.3-flash", max_tokens: 4000, temperature: 0.6 }],
  ["tiada temp", { model: "glm-5.3-flash", max_tokens: 8000 }],
  ["mt16000 temp0.6", { model: "glm-5.3-flash", max_tokens: 16000, temperature: 0.6 }],
  ["qwen mt8000", { model: "qwen3.8-flash", max_tokens: 8000, temperature: 0.6 }],
];

(async () => {
  const sid = "kk-actigen-debug-01";
  for (const [nama, v] of variants) {
    const body = JSON.stringify({
      model: v.model,
      messages: [
        { role: "system", content: SYS_RUNTIME },
        { role: "user", content: user },
      ],
      max_tokens: v.max_tokens,
      ...(v.temperature !== undefined ? { temperature: v.temperature } : {}),
    });
    try {
      const r = await fetch("https://opencode.ai/zen/go/v1/chat/completions", {
        method: "POST",
        headers: { Authorization: "Bearer " + key, "Content-Type": "application/json", "x-opencode-session": sid },
        body,
      });
      const j = await r.json();
      const m = (j.choices && j.choices[0] && j.choices[0].message) || {};
      const clen = (m.content || "").length;
      console.log(`[${nama}] status: ${r.status} | content: ${clen} | finish: ${j.choices?.[0]?.finish_reason} | usage: ${JSON.stringify(j.usage || {}).slice(0, 120)}`);
      if (!clen) console.log("  BODY:", JSON.stringify(j).slice(0, 300));
      else console.log("  mula:", JSON.stringify(m.content.slice(0, 70)));
    } catch (e) {
      console.log(`[${nama}] ERR:`, e.message);
    }
  }
})();
