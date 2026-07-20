const fs = require("fs");
const path = "D:/WWW/ppt_pro/src/app/projects/[id]/editor/ui.tsx";
let content = fs.readFileSync(path, "utf8");

// Fix the duplicated ternary: remove the second copy
content = content.replace(
  /(fontFamily: element\.fontFamily\n\s+\? element\.fontFamily \+ ', "Noto Sans SC", "Noto Sans CJK SC", sans-serif'\n\s+: '"Noto Sans SC", "Noto Sans CJK SC", sans-serif')\n\s+\? element\.fontFamily \+ ', "Noto Sans SC", "Noto Sans CJK SC", sans-serif'\n\s+: '"Noto Sans SC", "Noto Sans CJK SC", sans-serif'/,
  "$1"
);

fs.writeFileSync(path, content, "utf8");

// Verify
const lines = fs.readFileSync(path, "utf8").split("\n");
for (let i = 990; i < 1005; i++) console.log((i+1) + ": " + (lines[i] || ""));
