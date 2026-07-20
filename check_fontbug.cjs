const fs = require("fs");
const content = fs.readFileSync("D:/WWW/ppt_pro/src/app/projects/[id]/editor/ui.tsx", "utf8");
const lines = content.split("\n");
for (let i = 990; i < 1010; i++) console.log((i+1) + ": " + (lines[i] || ""));
