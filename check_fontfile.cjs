const fs = require("fs");
const path = "D:/WWW/ppt_pro/src/app/projects/[id]/editor/ui.tsx";
let content = fs.readFileSync(path, "utf8");

// Check what's actually in the file for fontFamily
const matches = [];
const lines = content.split("\n");
for (let i = 0; i < lines.length; i++) {
  if (lines[i].includes("fontFamily")) {
    matches.push({ line: i+1, text: lines[i].trim() });
    // also show surrounding lines
    for (let j = Math.max(0, i-1); j <= Math.min(lines.length-1, i+3); j++) {
      if (j !== i) matches.push({ line: j+1, text: "  " + lines[j].trim() });
    }
    matches.push({ line: 0, text: "---" });
  }
}

// Deduplicate
const seen = new Set();
for (const m of matches) {
  const key = m.line + ":" + m.text;
  if (!seen.has(key)) {
    seen.add(key);
    console.log((m.line === 0 ? "" : m.line + ": ") + m.text);
  }
}
