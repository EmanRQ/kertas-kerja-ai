// Jana extended abstract mengikut struktur RASMI IGI (6 seksyen + References APA)
require("dotenv").config();
const fs = require("fs");
const { chat } = require("./src/ai-client");

const draft = JSON.parse(fs.readFileSync(process.env.TEMP + "\\kk_en_out.json", "utf-8")).draft;

const SYSTEM = `You write extended abstracts for the International Grand Invention, Innovation and Design Expo (IGIIDeation) - a formal academic competition by IIUM.

STRICT STRUCTURE with numbered main headings exactly:
1) Introduction
2) Materials and Resources
3) Methods
4) Finding AND Analysis
   4.1) Subtitle (one or two sub-subsections allowed)
5) Discussions AND Recommendations
6) Conclusion
Acknowledgement
References

RULES:
- Formal academic English, Times New Roman style prose (plain text).
- Total length 1400-1800 words (the organiser requires at least 3 pages).
- Every claim about impact MUST carry a number (percent, minutes, counts).
- Under each heading write 2-3 dense paragraphs separated by a blank line.
- Acknowledgement: thank UiTM Cawangan Pahang, the HEP office and the supervising lecturer (generic, since no grant).
- References: EXACTLY 6 APA-style references, ONLY real and verifiable sources relevant to this project (official tool documentation and UN frameworks). Format: Author/Org. (Year). Title. Source. Include DOIs/URLs where natural. Alphabetical order.
- Output PLAIN TEXT only. Headings on their own line exactly as written above. No markdown, no bullets in headings.`;

const USER = `PROJECT INFO:
${JSON.stringify({
  namaProjek: "Kertas Kerja AI - Template-Faithful AI Document Generator for Official University Student Activity Papers",
  masalah: "Official student activity papers take 2-4 hours each; PI HEP 2026 & SDG mappings frequently wrong; generic AI chatbot output ignores official templates and is distrusted.",
  penyelesaian: "Web app generating complete papers inside the university's official DEM 2026 template with 100% format preservation; AI content pipeline; auto PI/SDG mapping; full editing; transparent prompts; 23 official form types; live deployment used by real clubs.",
  teknologi: "Node.js Express, OpenAI-compatible AI gateway (GLM-5.3 Flash), python-docx XML-level template filling, headless LibreOffice DOCX/PDF conversion, vanilla JS SPA",
  impak: "Preparation time cut from 2-4 hours to under 15 minutes (85-90% reduction); formatting and PI/SDG mapping errors eliminated; live use by RAUBOTICS Innovation Club",
}, null, 2)}

ABSTRACT (already written, keep consistent with this):
${draft.abstract}

Write the extended abstract now, following the IGI structure.`;

(async () => {
  const out = await chat(SYSTEM, USER, process.env.OPENCODE_API_KEY, "glm-5.3-flash", 6000);
  fs.writeFileSync(process.env.TEMP + "\\igi_ext.txt", out, "utf-8");
  const words = out.split(/\s+/).length;
  console.log("OK words:", words);
  console.log(out.slice(0, 400));
})().catch(e => { console.error("ERR", e.message); process.exit(1); });
